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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * Race tests of the template edit and delete APIs against answer writes (spec 0010, AC-22). Another transaction
 * stands in for the other side and holds a row lock for a while, so the outcome does not depend on thread timing.
 * Unlike most tests these commit, because locks only matter across real transactions. They run on a localhost
 * database only and remove their rows.
 */
@SpringBootTest
@AutoConfigureMockMvc
class FormTemplateEditRaceIntegrationTest {

    private static final String BASE = "/api/v1/templates";
    private static final long HOLD_MS = 800;

    @Autowired MockMvc mockMvc;
    @Autowired JwtTokenProvider jwtTokenProvider;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactionManager;
    @Value("${spring.datasource.url}") String datasourceUrl;

    private final List<Long> persons = new ArrayList<>();
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private long branch;
    private long patientId;
    private String adminToken;
    private String doctorToken;
    private String tid;
    private long section;
    private String question;

    @BeforeEach
    void setUp() {
        Assumptions.assumeTrue(datasourceUrl.contains("localhost") || datasourceUrl.contains("127.0.0.1"),
                "committing tests run on a local database only");
        String s = String.valueOf(System.nanoTime() % 100_000_000L) + "000000";
        branch = jdbc.queryForObject("INSERT INTO chinhanh (ten_chi_nhanh, dia_chi) VALUES ('Edit race', 'Hà Nội') "
                + "RETURNING ma_chi_nhanh", Long.class);
        patientId = person("0960" + s.substring(0, 6), "benh_nhan", true, false, null);
        String[] tokens = new String[1];
        person("0961" + s.substring(1, 7), "bac_si", false, true, tokens);
        doctorToken = tokens[0];
        person("0962" + s.substring(2, 8), "admin", false, false, tokens);
        adminToken = tokens[0];

        String u = UUID.randomUUID().toString().substring(0, 8);
        tid = "EDITRACE_" + u;
        jdbc.update("INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES (?, 'Edit race')", tid);
        section = jdbc.queryForObject("INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de) VALUES (?, 'S') "
                + "RETURNING ma_phan", Long.class, tid);
        question = question(section, "q_" + u, "text", null);
    }

    private String question(long sectionId, String id, String type, String parent) {
        jdbc.update("INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, ma_cau_hoi_cha) "
                + "VALUES (?, ?, 'H', ?, ?)", id, sectionId, type, parent);
        return id;
    }

    private long person(String phone, String role, boolean patient, boolean employee, String[] tokenOut) {
        long personId = jdbc.queryForObject("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Edit Race User', ?) "
                + "RETURNING ma_nguoi", Long.class, phone);
        persons.add(personId);
        if (patient) {
            jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", personId);
        }
        if (employee) {
            jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", personId, branch);
        }
        String username = "editrace-" + personId;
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
        pool.shutdownNow();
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

    /**
     * Opens a transaction in another thread that runs {@code lockSql}, then {@code work}, and keeps the transaction
     * open for {@code holdMs} before it commits. Returns once the lock is held.
     */
    private Future<?> holding(String lockSql, Runnable work, long holdMs, Object... args) throws Exception {
        CountDownLatch locked = new CountDownLatch(1);
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        Future<?> future = pool.submit(() -> tx.executeWithoutResult(status -> {
            jdbc.queryForList(lockSql, args);
            work.run();
            locked.countDown();
            try {
                Thread.sleep(holdMs);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
            }
        }));
        assertTrue(locked.await(10, TimeUnit.SECONDS), "the other transaction never took its lock");
        return future;
    }

    private record Result(int status, String body, long elapsedMs) {
    }

    private Result call(MockHttpServletRequestBuilder request, String token, String body) throws Exception {
        request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        long start = System.nanoTime();
        MvcResult result = mockMvc.perform(request).andReturn();
        return new Result(result.getResponse().getStatus(), result.getResponse().getContentAsString(),
                (System.nanoTime() - start) / 1_000_000);
    }

    private long createRecord() throws Exception {
        Result created = call(post("/api/v1/medical_records"), doctorToken,
                "{\"template_id\":\"" + tid + "\",\"loai_benh_an\":\"CAP\",\"patient_id\":" + patientId + "}");
        assertEquals(201, created.status(), created.body());
        return jdbc.queryForObject("SELECT ma_ho_so FROM hosobenhan WHERE ma_benh_nhan = ?", Long.class, patientId);
    }

    private Result writeAnswer(long record, String questionId) throws Exception {
        return call(put("/api/v1/medical_records/" + record + "/answers"), doctorToken,
                "{\"answers\":[{\"question_id\":\"" + questionId + "\",\"answer_text\":\"x\"}]}");
    }

    private static final String LOCK_QUESTION_SHARE = "SELECT 1 FROM cauhoimauphieu WHERE ma_cau_hoi = ? FOR SHARE";
    private static final String LOCK_QUESTION_UPDATE = "SELECT 1 FROM cauhoimauphieu WHERE ma_cau_hoi = ? FOR UPDATE";

    @Test
    @DisplayName("[Exception Path] Xóa câu hỏi chờ lượt lưu câu trả lời đang chạy, rồi bị từ chối 409 vì câu trả lời vừa được lưu")
    void deleteWaitsForAnswerSave() throws Exception {
        long record = createRecord();
        Future<?> saving = holding(LOCK_QUESTION_SHARE, () -> jdbc.update(
                "INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, noi_dung_tra_loi) VALUES (?, ?, 'x')", record, question),
                HOLD_MS, question);

        Result result = call(delete(BASE + "/questions/" + question), adminToken, null);
        saving.get();

        assertEquals(409, result.status(), result.body());
        assertTrue(result.body().contains("Câu hỏi đã có câu trả lời"), result.body());
        assertTrue(result.elapsedMs() >= HOLD_MS / 2, "the delete should have waited, took " + result.elapsedMs());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM cauhoimauphieu WHERE ma_cau_hoi = ?", Integer.class, question));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM cautraloi WHERE ma_cau_hoi = ?", Integer.class, question));
    }

    @Test
    @DisplayName("[Exception Path] Sửa câu hỏi xóa lựa chọn chờ lượt lưu câu trả lời, rồi bị từ chối 409 vì lựa chọn vừa được dùng")
    void removingChoiceWaitsForAnswerSave() throws Exception {
        String radio = question(section, "r_" + UUID.randomUUID().toString().substring(0, 8), "radio", null);
        long a = jdbc.queryForObject("INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu) "
                + "VALUES (?, 'A', 'A', 1) RETURNING ma_lua_chon", Long.class, radio);
        long b = jdbc.queryForObject("INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu) "
                + "VALUES (?, 'B', 'B', 2) RETURNING ma_lua_chon", Long.class, radio);
        long record = createRecord();
        Future<?> saving = holding(LOCK_QUESTION_SHARE, () -> jdbc.update(
                "INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, ma_lua_chon, gia_tri_tra_loi) "
                        + "VALUES (?, ?, ?, to_jsonb('B'::text))", record, radio, b), HOLD_MS, radio);

        Result result = call(put(BASE + "/questions/" + radio), adminToken,
                "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1},"
                        + "{\"option_text\":\"C\",\"option_value\":\"C\",\"order\":2}]}");
        saving.get();

        assertEquals(409, result.status(), result.body());
        assertTrue(result.body().contains("Lựa chọn B đã được dùng"), result.body());
        assertTrue(result.elapsedMs() >= HOLD_MS / 2, "the edit should have waited, took " + result.elapsedMs());
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM luachoncauhoi WHERE ma_cau_hoi = ?", Integer.class, radio));
    }

    @Test
    @DisplayName("[Exception Path] Lưu câu trả lời chờ lượt xóa câu hỏi, rồi báo câu hỏi không còn trong mẫu phiếu thay vì lỗi 500")
    void answerSaveWaitsForDelete() throws Exception {
        long record = createRecord();
        Future<?> deleting = holding(LOCK_QUESTION_UPDATE,
                () -> jdbc.update("DELETE FROM cauhoimauphieu WHERE ma_cau_hoi = ?", question), HOLD_MS, question);

        Result result = writeAnswer(record, question);
        deleting.get();

        assertEquals(400, result.status(), result.body());
        assertTrue(result.elapsedMs() >= HOLD_MS / 2, "the save should have waited, took " + result.elapsedMs());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM cautraloi WHERE ma_ho_so = ?", Integer.class, record));
    }

    @Test
    @DisplayName("[Exception Path] Lưu câu trả lời chờ lượt sửa câu hỏi đang chạy rồi thành công, hai bên không đan xen")
    void answerSaveWaitsForEdit() throws Exception {
        long record = createRecord();
        Future<?> editing = holding(LOCK_QUESTION_UPDATE,
                () -> jdbc.update("UPDATE cauhoimauphieu SET noi_dung = 'Đã sửa' WHERE ma_cau_hoi = ?", question),
                HOLD_MS, question);

        Result result = writeAnswer(record, question);
        editing.get();

        assertEquals(200, result.status(), result.body());
        assertTrue(result.elapsedMs() >= HOLD_MS / 2, "the save should have waited, took " + result.elapsedMs());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM cautraloi WHERE ma_ho_so = ?", Integer.class, record));
    }

    @Test
    @DisplayName("[Exception Path] Thêm câu hỏi chờ lượt xóa phần đang chạy, rồi báo 404 không tìm thấy phần")
    void createQuestionWaitsForSectionDelete() throws Exception {
        Future<?> deleting = holding("SELECT 1 FROM phanmauphieu WHERE ma_phan = ? FOR UPDATE",
                () -> jdbc.update("DELETE FROM phanmauphieu WHERE ma_phan = ?", section), HOLD_MS, section);

        Result result = call(post(BASE + "/sections/" + section + "/questions"), adminToken,
                "{\"question_id\":\"NEW_" + UUID.randomUUID().toString().substring(0, 8)
                        + "\",\"question_text\":\"H\",\"type_question\":\"text\",\"order\":1}");
        deleting.get();

        assertEquals(404, result.status(), result.body());
        assertTrue(result.elapsedMs() >= HOLD_MS / 2, "the create should have waited, took " + result.elapsedMs());
    }

    @Test
    @DisplayName("[Exception Path] Chờ khóa quá 5 giây trả 409 TEMPLATE_BUSY chứ không phải 500")
    void lockTimeoutBecomesBusy() throws Exception {
        Future<?> holder = holding(LOCK_QUESTION_UPDATE, () -> { }, 7_000, question);

        Result result = call(delete(BASE + "/questions/" + question), adminToken, null);
        holder.get();

        assertEquals(409, result.status(), result.body());
        assertTrue(result.body().contains("Mẫu phiếu đang được cập nhật"), result.body());
        assertTrue(result.elapsedMs() >= 4_500 && result.elapsedMs() < 7_000,
                "should give up after about 5 seconds, took " + result.elapsedMs());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM cauhoimauphieu WHERE ma_cau_hoi = ?", Integer.class, question));
    }

    @Test
    @DisplayName("[Exception Path] Hai lần đổi cha chéo nhau cùng lúc chỉ một lần thành công, lần kia bị chặn vòng lặp")
    void crossingParentChangesNeverLoop() throws Exception {
        String other = question(section, "p_" + UUID.randomUUID().toString().substring(0, 8), "text", null);
        CountDownLatch go = new CountDownLatch(1);
        Callable<Integer> first = () -> {
            go.await();
            return call(put(BASE + "/questions/" + question), adminToken, "{\"parent_question_id\":\"" + other + "\"}").status();
        };
        Callable<Integer> second = () -> {
            go.await();
            return call(put(BASE + "/questions/" + other), adminToken, "{\"parent_question_id\":\"" + question + "\"}").status();
        };
        Future<Integer> f1 = pool.submit(first);
        Future<Integer> f2 = pool.submit(second);
        go.countDown();

        assertEquals(List.of(200, 400), List.of(f1.get(), f2.get()).stream().sorted().toList());
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM cauhoimauphieu WHERE ma_cau_hoi IN (?, ?) AND ma_cau_hoi_cha IS NOT NULL",
                Integer.class, question, other));
    }
}
