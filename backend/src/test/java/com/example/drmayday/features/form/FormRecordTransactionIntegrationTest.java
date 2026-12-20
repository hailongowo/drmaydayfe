package com.example.drmayday.features.form;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * Race tests of the form record APIs (spec 0009, AC-5 and AC-14). Unlike the other tests these commit, because
 * the locks only matter across real transactions. They run on a localhost database only and remove their rows.
 */
@SpringBootTest
@AutoConfigureMockMvc
class FormRecordTransactionIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired JwtTokenProvider jwtTokenProvider;
    @Autowired JdbcTemplate jdbc;
    @Value("${spring.datasource.url}") String datasourceUrl;

    private long branch;
    private final List<Long> persons = new ArrayList<>();
    private String tid;
    private String question;
    private long patientId;
    private String doctorToken;

    @BeforeEach
    void setUp() {
        Assumptions.assumeTrue(datasourceUrl.contains("localhost") || datasourceUrl.contains("127.0.0.1"),
                "committing tests run on a local database only");
        String s = String.valueOf(System.nanoTime() % 100_000_000L) + "000000";
        branch = jdbc.queryForObject("INSERT INTO chinhanh (ten_chi_nhanh, dia_chi) VALUES ('Race', 'Hà Nội') "
                + "RETURNING ma_chi_nhanh", Long.class);
        patientId = person("0990" + s.substring(0, 6), "benh_nhan", true, false, null);
        String[] doctor = new String[1];
        person("0991" + s.substring(1, 7), "bac_si", false, true, doctor);
        doctorToken = doctor[0];

        String u = UUID.randomUUID().toString().substring(0, 8);
        tid = "RACE_" + u;
        question = "q_" + u;
        jdbc.update("INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES (?, 'Race')", tid);
        long section = jdbc.queryForObject("INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de) VALUES (?, 'S') "
                + "RETURNING ma_phan", Long.class, tid);
        jdbc.update("INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi) VALUES (?, ?, 'H', 'text')",
                question, section);
    }

    private long person(String phone, String role, boolean patient, boolean employee, String[] tokenOut) {
        long personId = jdbc.queryForObject("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Race User', ?) "
                + "RETURNING ma_nguoi", Long.class, phone);
        persons.add(personId);
        if (patient) {
            jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", personId);
        }
        if (employee) {
            jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", personId, branch);
        }
        String username = "race-" + personId;
        long accountId = jdbc.queryForObject("INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'x') RETURNING ma_tai_khoan",
                Long.class, personId, role, username);
        if (tokenOut != null) {
            tokenOut[0] = jwtTokenProvider.generateToken(accountId, personId, username, phone, role);
        }
        return personId;
    }

    @AfterEach
    void cleanUp() {
        if (persons.isEmpty()) {
            return;
        }
        for (long id : persons) {
            // Record and subtype reference each other (checked at commit), so both go in one statement.
            jdbc.update("WITH h AS (DELETE FROM hosobenhan WHERE ma_benh_nhan = ? RETURNING ma_ho_so), "
                    + "a AS (DELETE FROM benhanmaydaycap WHERE ma_ho_so IN (SELECT ma_ho_so FROM h)) "
                    + "DELETE FROM benhanmaydayman WHERE ma_ho_so IN (SELECT ma_ho_so FROM h)", id);
        }
        jdbc.update("DELETE FROM mauphieukham WHERE ma_mau_phieu = ?", tid);
        for (long id : persons) {
            jdbc.update("DELETE FROM taikhoan WHERE ma_nguoi = ?", id);
            jdbc.update("DELETE FROM nhanvien WHERE ma_nhan_vien = ?", id);
            jdbc.update("DELETE FROM benhnhan WHERE ma_benh_nhan = ?", id);
            jdbc.update("DELETE FROM nguoi WHERE ma_nguoi = ?", id);
        }
        jdbc.update("DELETE FROM chinhanh WHERE ma_chi_nhanh = ?", branch);
    }

    /** Runs the calls at the same moment and returns their HTTP statuses. */
    private List<Integer> runTogether(List<Callable<Integer>> calls) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(calls.size());
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();
        for (Callable<Integer> call : calls) {
            futures.add(pool.submit(() -> {
                go.await();
                return call.call();
            }));
        }
        go.countDown();
        List<Integer> statuses = new ArrayList<>();
        for (Future<Integer> f : futures) {
            statuses.add(f.get());
        }
        pool.shutdown();
        return statuses;
    }

    private int createCall() throws Exception {
        return mockMvc.perform(post("/api/v1/medical_records")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"template_id\":\"" + tid + "\",\"loai_benh_an\":\"CAP\",\"patient_id\":" + patientId + "}"))
                .andReturn().getResponse().getStatus();
    }

    @Test
    @DisplayName("[Exception Path] Hai lần tạo hồ sơ cùng lúc cho một bệnh nhân chỉ ra đúng một hồ sơ mới (201 và 409)")
    void twoCreatesOneWins() throws Exception {
        List<Integer> statuses = runTogether(List.of(this::createCall, this::createCall));
        assertEquals(List.of(201, 409), statuses.stream().sorted().toList());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM hosobenhan WHERE ma_benh_nhan = ?", Integer.class, patientId));
    }

    @Test
    @DisplayName("[Exception Path] Hai lần ghi cùng một câu hỏi mới vào một hồ sơ cùng lúc chỉ ra một dòng và hai mã 200")
    void twoFirstWritesOneRow() throws Exception {
        assertEquals(201, createCall());
        long record = jdbc.queryForObject("SELECT ma_ho_so FROM hosobenhan WHERE ma_benh_nhan = ?", Long.class, patientId);

        Callable<Integer> write = () -> mockMvc.perform(put("/api/v1/medical_records/" + record + "/answers")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\":[{\"question_id\":\"" + question + "\",\"answer_text\":\"x\"}]}"))
                .andReturn().getResponse().getStatus();
        List<Integer> statuses = runTogether(List.of(write, write));

        assertEquals(List.of(200, 200), statuses);
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM cautraloi WHERE ma_ho_so = ?", Integer.class, record));
    }
}
