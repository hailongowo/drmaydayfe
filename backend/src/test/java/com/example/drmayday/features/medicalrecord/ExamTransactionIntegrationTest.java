package com.example.drmayday.features.medicalrecord;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Creates exams through the real API and PostgreSQL schema. These tests commit on purpose: the foreign keys from
 * phienkham to its CAP or MAN row are deferred, so a rolled back test never checks them. They run on a localhost
 * database only and remove their rows.
 */
@SpringBootTest
@AutoConfigureMockMvc
class ExamTransactionIntegrationTest {

    private static final String EXAMS = "/api/v1/exams";

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtTokenProvider jwtTokenProvider;
    @Autowired private JdbcTemplate jdbc;
    @Value("${spring.datasource.url}") private String datasourceUrl;

    private final List<Long> persons = new ArrayList<>();
    private Long branchId;
    private long patientId;
    private String doctorToken;

    @BeforeEach
    void setUp() {
        Assumptions.assumeTrue(datasourceUrl.contains("localhost") || datasourceUrl.contains("127.0.0.1"),
                "committing tests run on a local database only");
        branchId = jdbc.queryForObject("INSERT INTO chinhanh (ten_chi_nhanh, dia_chi) VALUES ('Exam Test', 'Hà Nội') "
                + "RETURNING ma_chi_nhanh", Long.class);
        patientId = givenPerson();
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", patientId);

        long doctorId = givenPerson();
        jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", doctorId, branchId);
        String username = "exam-test-" + UUID.randomUUID().toString().substring(0, 8);
        long accountId = jdbc.queryForObject("INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = 'bac_si'), ?, 'x') "
                + "RETURNING ma_tai_khoan", Long.class, doctorId, username);
        String phone = jdbc.queryForObject("SELECT so_dien_thoai FROM nguoi WHERE ma_nguoi = ?", String.class, doctorId);
        doctorToken = jwtTokenProvider.generateToken(accountId, doctorId, username, phone, "bac_si");
    }

    @AfterEach
    void cleanUp() {
        if (branchId == null) {
            return;
        }
        // Parent and subtype reference each other (checked at commit), so both go in one statement.
        jdbc.update("WITH p AS (DELETE FROM phienkham WHERE ma_ho_so IN "
                + "(SELECT ma_ho_so FROM hosobenhan WHERE ma_benh_nhan = ?) RETURNING ma_phien_kham), "
                + "c AS (DELETE FROM phienkhamcap WHERE ma_phien_kham IN (SELECT ma_phien_kham FROM p)) "
                + "DELETE FROM phienkhamman WHERE ma_phien_kham IN (SELECT ma_phien_kham FROM p)", patientId);
        jdbc.update("WITH h AS (DELETE FROM hosobenhan WHERE ma_benh_nhan = ? RETURNING ma_ho_so), "
                + "c AS (DELETE FROM benhanmaydaycap WHERE ma_ho_so IN (SELECT ma_ho_so FROM h)) "
                + "DELETE FROM benhanmaydayman WHERE ma_ho_so IN (SELECT ma_ho_so FROM h)", patientId);
        for (long id : persons) {
            jdbc.update("DELETE FROM taikhoan WHERE ma_nguoi = ?", id);
            jdbc.update("DELETE FROM nhanvien WHERE ma_nhan_vien = ?", id);
            jdbc.update("DELETE FROM benhnhan WHERE ma_benh_nhan = ?", id);
            jdbc.update("DELETE FROM nguoi WHERE ma_nguoi = ?", id);
        }
        jdbc.update("DELETE FROM chinhanh WHERE ma_chi_nhanh = ?", branchId);
    }

    private long givenPerson() {
        String phone = "09" + String.format("%08d", Math.floorMod(UUID.randomUUID().hashCode(), 100_000_000));
        long id = jdbc.queryForObject("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Exam Test User', ?) "
                + "RETURNING ma_nguoi", Long.class, phone);
        persons.add(id);
        return id;
    }

    private long givenRecord(String type) {
        String subtypeTable = "CAP".equals(type) ? "benhanmaydaycap" : "benhanmaydayman";
        return jdbc.queryForObject("WITH h AS (INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an) VALUES (?, ?) "
                + "RETURNING ma_ho_so), s AS (INSERT INTO " + subtypeTable + " (ma_ho_so) SELECT ma_ho_so FROM h) "
                + "SELECT ma_ho_so FROM h", Long.class, patientId, type);
    }

    private ResultActions createExam(long recordId) throws Exception {
        return mockMvc.perform(post(EXAMS)
                .header("Authorization", "Bearer " + doctorToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"record_id\":" + recordId + ",\"visit_summary\":\"Khám lần đầu\"}"));
    }

    private long examIdOf(long recordId) {
        return jdbc.queryForObject("SELECT ma_phien_kham FROM phienkham WHERE ma_ho_so = ?", Long.class, recordId);
    }

    private int count(String table, long examId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE ma_phien_kham = ?", Integer.class, examId);
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_CREATE_EXAM")
    class CreateExamIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Tạo phiên khám cho hồ sơ CAP lưu cả phienkham và một dòng phienkhamcap rỗng")
        void createExam_acuteRecord_commitsExamAndAcuteRow() throws Exception {
            long recordId = givenRecord("CAP");

            createExam(recordId).andExpect(status().isCreated());

            long examId = examIdOf(recordId);
            assertEquals(1, count("phienkhamcap", examId));
            assertEquals(0, count("phienkhamman", examId));
            mockMvc.perform(get(EXAMS + "/" + examId).header("Authorization", "Bearer " + doctorToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.clinical_findings").isNotEmpty());
        }

        @Test
        @DisplayName("[Happy Path] Tạo phiên khám cho hồ sơ MAN lưu cả phienkham và một dòng phienkhamman rỗng")
        void createExam_chronicRecord_commitsExamAndChronicRow() throws Exception {
            long recordId = givenRecord("MAN");

            createExam(recordId).andExpect(status().isCreated());

            long examId = examIdOf(recordId);
            assertEquals(0, count("phienkhamcap", examId));
            assertEquals(1, count("phienkhamman", examId));
            mockMvc.perform(get(EXAMS + "/" + examId).header("Authorization", "Bearer " + doctorToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value("draft"))
                    .andExpect(jsonPath("$.data.clinical_findings").isNotEmpty());
        }

        @Test
        @DisplayName("[Happy Path] Tạo phiên khám mặc định draft, cập nhật sang completed và lọc đúng qua API")
        void createAndCompleteExam_persistsStatusAndFiltersCorrectly() throws Exception {
            long recordId = givenRecord("MAN");

            createExam(recordId)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.status").value("draft"));
            long examId = examIdOf(recordId);

            mockMvc.perform(put(EXAMS + "/" + examId)
                            .header("Authorization", "Bearer " + doctorToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"status\":\"completed\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value("completed"));

            mockMvc.perform(get(EXAMS + "/" + examId)
                            .header("Authorization", "Bearer " + doctorToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value("completed"));

            mockMvc.perform(get(EXAMS)
                            .param("record_id", String.valueOf(recordId))
                            .param("status", "completed")
                            .header("Authorization", "Bearer " + doctorToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[0].exam_id").value(examId))
                    .andExpect(jsonPath("$.data[0].status").value("completed"));

            mockMvc.perform(get(EXAMS)
                            .param("record_id", String.valueOf(recordId))
                            .param("status", "draft")
                            .header("Authorization", "Bearer " + doctorToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data").isEmpty());

            mockMvc.perform(get("/api/v1/patients/" + patientId + "/medical-records/history")
                            .header("Authorization", "Bearer " + doctorToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[0].exam_id").value(examId))
                    .andExpect(jsonPath("$.data[0].status").value("completed"));

            mockMvc.perform(put(EXAMS + "/" + examId)
                            .header("Authorization", "Bearer " + doctorToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"status\":\"invalid\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_UPSERT_CHRONIC_EXAM_FINDINGS")
    class UpsertChronicFindingsIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Cập nhật phiên khám MAN vừa tạo ghi được hai cột ENUM thời gian phù mạch")
        void upsertChronicFindings_afterCreate_writesEnumColumns() throws Exception {
            long recordId = givenRecord("MAN");
            createExam(recordId).andExpect(status().isCreated());
            long examId = examIdOf(recordId);

            mockMvc.perform(put("/api/v1/chronic-exam-findings")
                            .header("Authorization", "Bearer " + doctorToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"exam_id":"%d","angioedema_duration_with_medication":"6-12",
                                     "thoi_gian_ton_tai_phu_mach":"khong ro"}
                                    """.formatted(examId)))
                    .andExpect(status().is2xxSuccessful());

            assertEquals(1, count("phienkhamman", examId));
            assertEquals("6-12|khong ro", jdbc.queryForObject("SELECT thoi_gian_ton_tai_phu_mach_co_dung_thuoc::text "
                    + "|| '|' || thoi_gian_ton_tai_phu_mach_khong_dung_thuoc::text FROM phienkhamman "
                    + "WHERE ma_phien_kham = ?", String.class, examId));
        }
    }
}
