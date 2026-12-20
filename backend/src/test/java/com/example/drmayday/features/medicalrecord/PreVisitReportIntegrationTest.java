package com.example.drmayday.features.medicalrecord;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * V6 (baocaotruoctaikham + /exams/{exam_id}/pre-visit-report) and V7 (seeded CAP_TU_KHAI template)
 * against PostgreSQL.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PreVisitReportIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private long doctorId;
    private long patientId;
    private long recordId;
    private long examId;
    private long acuteExamId;
    private String patientBearer;
    private String otherPatientBearer;
    private String doctorBearer;

    private static final String BODY = """
            {
              "medication_adherence": "dung_khong_deu",
              "non_adherence_reasons": ["quen_uong", "khac"],
              "non_adherence_other_reason": "Đi công tác",
              "has_side_effects": true,
              "side_effects_description": "Buồn ngủ",
              "treatment_response": "do_nhieu",
              "question_for_doctor": "Có cần giảm liều không?"
            }
            """;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        long branchId = jdbc.queryForObject(
                "INSERT INTO chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai) "
                        + "VALUES (?, 'Hà Nội', ?, TRUE) RETURNING ma_chi_nhanh",
                Long.class, "Chi Nhánh B9 " + suffix, randomUnusedPhone());

        String doctorPhone = randomUnusedPhone();
        doctorId = jdbc.queryForObject("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES (?, ?) RETURNING ma_nguoi",
                Long.class, "BS. B9 " + suffix, doctorPhone);
        jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", doctorId, branchId);
        long doctorAccount = insertAccount(doctorId, "doc_b9_" + suffix, "bac_si");
        doctorBearer = "Bearer " + jwtTokenProvider.generateToken(
                doctorAccount, doctorId, "doc_b9_" + suffix, doctorPhone, "bac_si");

        String patientPhone = randomUnusedPhone();
        patientId = jdbc.queryForObject("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES (?, ?) RETURNING ma_nguoi",
                Long.class, "BN. B9 " + suffix, patientPhone);
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", patientId);
        long patientAccount = insertAccount(patientId, "pat_b9_" + suffix, "benh_nhan");
        patientBearer = "Bearer " + jwtTokenProvider.generateToken(
                patientAccount, patientId, "pat_b9_" + suffix, patientPhone, "benh_nhan");

        String otherPhone = randomUnusedPhone();
        long otherId = jdbc.queryForObject("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES (?, ?) RETURNING ma_nguoi",
                Long.class, "BN. Khác B9 " + suffix, otherPhone);
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", otherId);
        long otherAccount = insertAccount(otherId, "oth_b9_" + suffix, "benh_nhan");
        otherPatientBearer = "Bearer " + jwtTokenProvider.generateToken(
                otherAccount, otherId, "oth_b9_" + suffix, otherPhone, "benh_nhan");

        long acuteRecordId = jdbc.queryForObject(
                "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, thoi_diem_kham_lan_dau) "
                        + "VALUES (?, 'CAP', 'completed', ?) RETURNING ma_ho_so",
                Long.class, patientId, OffsetDateTime.parse("2026-10-01T08:00:00Z"));
        jdbc.update("INSERT INTO benhanmaydaycap (ma_ho_so) VALUES (?)", acuteRecordId);
        acuteExamId = jdbc.queryForObject(
                "INSERT INTO phienkham (ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu, trang_thai, "
                        + "ngay_hen_tai_kham) VALUES (?, ?, 'CAP', ?, 1, 'completed', ?) RETURNING ma_phien_kham",
                Long.class, acuteRecordId, doctorId, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 15));
        jdbc.update("INSERT INTO phienkhamcap (ma_phien_kham) VALUES (?)", acuteExamId);

        recordId = jdbc.queryForObject(
                "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, thoi_diem_kham_lan_dau) "
                        + "VALUES (?, 'MAN', 'in_progress', ?) RETURNING ma_ho_so",
                Long.class, patientId, OffsetDateTime.parse("2026-12-01T08:30:00Z"));
        jdbc.update("INSERT INTO benhanmaydayman (ma_ho_so) VALUES (?)", recordId);
        examId = insertChronicExam(1, "completed", LocalDate.of(2027, 1, 15));
    }

    private long insertChronicExam(int visitNumber, String status, LocalDate followUp) {
        long id = jdbc.queryForObject(
                "INSERT INTO phienkham (ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu, trang_thai, "
                        + "ngay_hen_tai_kham) VALUES (?, ?, 'MAN', ?, ?, ?, ?) RETURNING ma_phien_kham",
                Long.class, recordId, doctorId, LocalDate.of(2026, 12, 15).plusDays(visitNumber * 30L),
                visitNumber, status, followUp);
        jdbc.update("INSERT INTO phienkhamman (ma_phien_kham) VALUES (?)", id);
        return id;
    }

    private long insertAccount(long personId, String username, String roleName) {
        return jdbc.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'hash') "
                        + "RETURNING ma_tai_khoan",
                Long.class, personId, roleName, username);
    }

    private String randomUnusedPhone() {
        for (int attempt = 0; attempt < 30; attempt++) {
            String candidate = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
            Integer used = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM nguoi WHERE so_dien_thoai = ?", Integer.class, candidate);
            if (used != null && used == 0) {
                return candidate;
            }
        }
        throw new IllegalStateException("No unused phone number found");
    }

    /** Runs a statement the database must refuse, inside a savepoint so the test transaction stays usable. */
    private void refused(String sql, Object... args) {
        jdbc.execute("SAVEPOINT refused_check");
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update(sql, args));
        jdbc.execute("ROLLBACK TO SAVEPOINT refused_check");
    }

    private String url(long id) {
        return "/api/v1/exams/" + id + "/pre-visit-report";
    }

    @Nested
    @DisplayName("PRE_VISIT_REPORT_FLOW")
    class FlowTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân gửi, sửa; bác sĩ đọc; mở phiên tái khám thì báo cáo bị khoá")
        void patientWritesDoctorReadsThenLocks() throws Exception {
            mockMvc.perform(get(url(examId)).header("Authorization", patientBearer))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));

            mockMvc.perform(put(url(examId)).header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.exam_id").value(examId))
                    .andExpect(jsonPath("$.data.record_id").value(recordId))
                    .andExpect(jsonPath("$.data.follow_up_date").value("2027-01-15"))
                    .andExpect(jsonPath("$.data.non_adherence_reasons[1]").value("khac"))
                    .andExpect(jsonPath("$.data.locked").value(false));

            mockMvc.perform(put(url(examId)).header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"medication_adherence\":\"dung_deu\",\"has_side_effects\":false,"
                                    + "\"treatment_response\":\"het_trieu_chung\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.non_adherence_reasons").value(nullValue()))
                    .andExpect(jsonPath("$.data.side_effects_description").value(nullValue()));
            assertEquals(1, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM baocaotruoctaikham WHERE ma_phien_kham = ?", Integer.class, examId));

            mockMvc.perform(get(url(examId)).header("Authorization", doctorBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.medication_adherence").value("dung_deu"))
                    .andExpect(jsonPath("$.data.treatment_response").value("het_trieu_chung"));

            insertChronicExam(2, "draft", null);

            mockMvc.perform(get(url(examId)).header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.locked").value(true));
            mockMvc.perform(put(url(examId)).header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên CẤP, phiên chưa hẹn, bệnh nhân khác, bác sĩ ghi và body sai đều bị chặn")
        void rejectedRequests() throws Exception {
            mockMvc.perform(put(url(acuteExamId)).header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            // validated before the draft exam below locks exam 1 of the same record
            mockMvc.perform(put(url(examId)).header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"medication_adherence\":\"tu_dung_thuoc\",\"has_side_effects\":false,"
                                    + "\"treatment_response\":\"khong_do\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            long draftExam = insertChronicExam(2, "draft", null);
            mockMvc.perform(put(url(draftExam)).header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));

            mockMvc.perform(put(url(examId)).header("Authorization", otherPatientBearer)
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            mockMvc.perform(put(url(examId)).header("Authorization", doctorBearer)
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            mockMvc.perform(put(url(999_999_999L)).header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Edge Case] CHECK của DB chặn dữ liệu sai điều kiện khi ghi thẳng bằng SQL")
        void databaseChecksMirrorServiceRules() {
            long account = jdbc.queryForObject("SELECT ma_tai_khoan FROM taikhoan WHERE ma_nguoi = ?", Long.class, patientId);
            String insert = "INSERT INTO baocaotruoctaikham (ma_phien_kham, tinh_trang_dung_thuoc, ly_do_khong_tuan_thu, "
                    + "ly_do_khong_tuan_thu_khac, co_tac_dung_phu, tac_dung_phu_ghi_ro, muc_do_dap_ung, ma_tai_khoan_cap_nhat) "
                    + "VALUES (?, ?, ?::jsonb, ?, ?, ?, ?, ?)";

            refused(insert, examId, "dung_deu", "[\"quen_uong\"]", null, false, null, "do_nhieu", account);
            refused(insert, examId, "tu_dung_thuoc", "[\"khac\"]", null, false, null, "do_nhieu", account);
            refused(insert, examId, "dung_deu", null, null, true, null, "do_nhieu", account);
            refused(insert, acuteExamId, "dung_deu", null, null, false, null, "do_nhieu", account);

            assertEquals(1, jdbc.update(insert,
                    examId, "tu_dung_thuoc", "[\"khac\"]", "Hết thuốc", true, "Khô miệng", "do_mot_phan", account));
        }
    }

    @Nested
    @DisplayName("CAP_TU_KHAI_TEMPLATE_SEED")
    class TemplateSeedTests {

        @Test
        @DisplayName("[Happy Path] Mẫu CAP_TU_KHAI có 10 phần A.0-A.9, 26 câu hỏi, câu phụ A.7 gắn với câu cha")
        void seededTemplateStructure() throws Exception {
            assertEquals(10, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM phanmauphieu WHERE ma_mau_phieu = 'CAP_TU_KHAI' AND nguoi_dien = 'patient'",
                    Integer.class));
            assertEquals(26, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM cauhoimauphieu q JOIN phanmauphieu p ON p.ma_phan = q.ma_phan "
                            + "WHERE p.ma_mau_phieu = 'CAP_TU_KHAI'", Integer.class));
            assertEquals("co", jdbc.queryForObject(
                    "SELECT dieu_kien_hien_thi ->> 'value' FROM cauhoimauphieu "
                            + "WHERE ma_cau_hoi = 'CAP_A7_CHI_TIET' AND ma_cau_hoi_cha = 'CAP_A7_DA_DIEU_TRI'",
                    String.class));

            mockMvc.perform(get("/api/v1/templates/CAP_TU_KHAI").header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));
        }

        @Test
        @DisplayName("[Happy Path] Bệnh nhân tạo hồ sơ theo mẫu CAP_TU_KHAI và trả lời câu chọn nhiều có nhập thêm")
        void patientCreatesRecordFromSeededTemplate() throws Exception {
            jdbc.update("UPDATE hosobenhan SET trang_thai = 'completed' WHERE ma_ho_so = ?", recordId);
            long nonOption = jdbc.queryForObject("SELECT ma_lua_chon FROM luachoncauhoi "
                    + "WHERE ma_cau_hoi = 'CAP_A9_TIEN_SU_GIA_DINH' AND gia_tri_lua_chon = 'co'", Long.class);

            mockMvc.perform(post("/api/v1/medical_records").header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "loai_benh_an": "CAP",
                                      "template_id": "CAP_TU_KHAI",
                                      "answers": [
                                        {"question_id": "CAP_A1_THOI_GIAN", "answer_text": "2 ngày trước"},
                                        {"question_id": "CAP_A5_TRIEU_CHUNG", "answer_value": ["non"], "answer_text": "3 lần"},
                                        {"question_id": "CAP_A9_TIEN_SU_GIA_DINH", "question_option_id": %d, "answer_text": "Mẹ - mày đay mạn"}
                                      ]
                                    }
                                    """.formatted(nonOption)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"));
        }
    }
}
