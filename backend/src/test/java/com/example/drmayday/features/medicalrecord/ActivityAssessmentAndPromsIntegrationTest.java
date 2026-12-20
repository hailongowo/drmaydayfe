package com.example.drmayday.features.medicalrecord;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.Path;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end integration tests for /api/v1/activity-assessments, /api/v1/proms,
 * and enhanced doctor patient detail responses against PostgreSQL.
 */
@SpringBootTest(properties = {
        "app.storage.provider=local",
        "app.storage.local.public-base-url=http://api.test",
        "app.storage.local.signed-url-expiry-minutes=15"
})
@AutoConfigureMockMvc
@Transactional
class ActivityAssessmentAndPromsIntegrationTest {

    @TempDir
    static Path uploadDir;

    @DynamicPropertySource
    static void storageDirectory(DynamicPropertyRegistry registry) {
        registry.add("app.storage.upload-dir", () -> uploadDir.toString());
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private long patientId;
    private long chronicRecordId;
    private long chronicExamId;
    private long acuteExamId;
    private String patientBearer;
    private String otherPatientBearer;
    private String doctorBearer;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        long branchId = jdbcTemplate.queryForObject(
                "INSERT INTO chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai) "
                        + "VALUES (?, 'Hà Nội', ?, TRUE) RETURNING ma_chi_nhanh",
                Long.class, "Chi Nhánh Clinical " + suffix, randomUnusedPhone());

        String doctorPhone = randomUnusedPhone();
        long doctorId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES (?, ?) RETURNING ma_nguoi",
                Long.class, "BS. Lâm Sàng " + suffix, doctorPhone);
        jdbcTemplate.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", doctorId, branchId);
        long doctorAccountId = insertAccount(doctorId, "doc_clin_" + suffix, doctorPhone, "bac_si");
        doctorBearer = "Bearer " + jwtTokenProvider.generateToken(
                doctorAccountId, doctorId, "doc_clin_" + suffix, doctorPhone, "bac_si");

        String patientPhone = randomUnusedPhone();
        patientId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, ngay_sinh, gioi_tinh, so_dien_thoai, duong_dan_anh_dai_dien) "
                        + "VALUES (?, ?, 'Nu', ?, ?) RETURNING ma_nguoi",
                Long.class, "BN. Mạn Tính " + suffix, LocalDate.of(1994, 8, 22),
                patientPhone, "avatars/pat-" + suffix + ".png");
        jdbcTemplate.update(
                "INSERT INTO benhnhan (ma_benh_nhan, ma_his, nghe_nghiep, dan_toc, bhyt_so_the) "
                        + "VALUES (?, ?, 'Khac', 'Kinh', 'BHYT-MAN-01')",
                patientId, "HIS-" + suffix);
        long patientAccountId = insertAccount(patientId, "pat_clin_" + suffix, patientPhone, "benh_nhan");
        patientBearer = "Bearer " + jwtTokenProvider.generateToken(
                patientAccountId, patientId, "pat_clin_" + suffix, patientPhone, "benh_nhan");

        String otherPhone = randomUnusedPhone();
        long otherPatientId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES (?, ?) RETURNING ma_nguoi",
                Long.class, "BN. Khác " + suffix, otherPhone);
        jdbcTemplate.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", otherPatientId);
        long otherAccountId = insertAccount(otherPatientId, "other_clin_" + suffix, otherPhone, "benh_nhan");
        otherPatientBearer = "Bearer " + jwtTokenProvider.generateToken(
                otherAccountId, otherPatientId, "other_clin_" + suffix, otherPhone, "benh_nhan");

        long acuteRecordId = jdbcTemplate.queryForObject(
                "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, thoi_diem_kham_lan_dau) "
                        + "VALUES (?, 'CAP', 'completed', ?) RETURNING ma_ho_so",
                Long.class, patientId, OffsetDateTime.parse("2026-11-01T08:00:00Z"));
        jdbcTemplate.update("INSERT INTO benhanmaydaycap (ma_ho_so) VALUES (?)", acuteRecordId);
        acuteExamId = jdbcTemplate.queryForObject(
                "INSERT INTO phienkham (ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu) "
                        + "VALUES (?, ?, 'CAP', ?, 1) RETURNING ma_phien_kham",
                Long.class, acuteRecordId, doctorId, LocalDate.of(2026, 11, 1));
        jdbcTemplate.update("INSERT INTO phienkhamcap (ma_phien_kham) VALUES (?)", acuteExamId);

        chronicRecordId = jdbcTemplate.queryForObject(
                "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, thoi_diem_kham_lan_dau, "
                        + "ngay_bat_dau_dieu_tri_ngoai_tru, chan_doan_ban_dau_phong_kham) "
                        + "VALUES (?, 'MAN', 'in_progress', ?, ?, ?) RETURNING ma_ho_so",
                Long.class, patientId, OffsetDateTime.parse("2026-12-01T08:30:00Z"),
                LocalDate.of(2026, 12, 1), "Mày đay mạn tính tự phát");
        jdbcTemplate.update(
                "INSERT INTO benhanmaydayman (ma_ho_so, chan_doan_chinh, phan_nhom_csu) VALUES (?, 'CSU', 'CSU Type I')",
                chronicRecordId);

        chronicExamId = jdbcTemplate.queryForObject(
                "INSERT INTO phienkham (ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu) "
                        + "VALUES (?, ?, 'MAN', ?, 1) RETURNING ma_phien_kham",
                Long.class, chronicRecordId, doctorId, LocalDate.of(2026, 12, 15));
        jdbcTemplate.update(
                "INSERT INTO phienkhamman (ma_phien_kham, chan_doan_tai_kham, diem_aas7) VALUES (?, 'Đáp ứng tốt', 18)",
                chronicExamId);
    }

    private long insertAccount(long personId, String username, String phone, String roleName) {
        return jdbcTemplate.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'hash') "
                        + "RETURNING ma_tai_khoan",
                Long.class, personId, roleName, username);
    }

    private String randomUnusedPhone() {
        for (int attempt = 0; attempt < 30; attempt++) {
            String candidate = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
            Integer used = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM nguoi WHERE so_dien_thoai = ?", Integer.class, candidate);
            if (used != null && used == 0) {
                return candidate;
            }
        }
        throw new IllegalStateException("No unused phone number found");
    }

    @Nested
    @DisplayName("ACTIVITY_ASSESSMENT_AND_PROMS_FLOW")
    class ClinicalFlowTests {

        @Test
        @DisplayName("[Happy Path] Ghi nhận mức độ hoạt động, PROMs và phản ánh vào GET /doctor/patients/{id}")
        void upsertActivityAndProms_reflectsInDoctorPatientDetail() throws Exception {
            mockMvc.perform(put("/api/v1/activity-assessments")
                            .header("Authorization", doctorBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "exam_id": %d,
                                      "has_seven_days_data": true,
                                      "hss7_wheal_with_regular_medication": 6,
                                      "iss7_itch_with_regular_medication": 5,
                                      "uas7_total_without_medication": 24,
                                      "notes": "Giảm ngứa rõ"
                                    }
                                    """.formatted(chronicExamId)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.exam_id").value(chronicExamId))
                    .andExpect(jsonPath("$.data.uas7_total_with_regular_medication").value(11))
                    .andExpect(jsonPath("$.data.uas7_total_without_medication").value(24));

            mockMvc.perform(put("/api/v1/activity-assessments")
                            .header("Authorization", doctorBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "exam_id": %d,
                                      "hss7_wheal_with_regular_medication": 4,
                                      "iss7_itch_with_regular_medication": 5,
                                      "uas7_total_with_regular_medication": 9
                                    }
                                    """.formatted(chronicExamId)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.uas7_total_with_regular_medication").value(9));

            mockMvc.perform(get("/api/v1/activity-assessments")
                            .param("exam_id", String.valueOf(chronicExamId))
                            .header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.uas7_total_with_regular_medication").value(9));

            mockMvc.perform(put("/api/v1/proms")
                            .header("Authorization", doctorBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "exam_id": %d,
                                      "uct_score": 13,
                                      "aect_score": 14,
                                      "dlqi_score": 4,
                                      "cu_q2ol_score": 32.50
                                    }
                                    """.formatted(chronicExamId)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.uct_score").value(13))
                    .andExpect(jsonPath("$.data.dlqi_score").value(4));

            mockMvc.perform(get("/api/v1/proms")
                            .param("exam_id", String.valueOf(chronicExamId))
                            .header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.uct_score").value(13));

            mockMvc.perform(get("/api/v1/doctor/patients/" + patientId)
                            .header("Authorization", doctorBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.patient_id").value(patientId))
                    .andExpect(jsonPath("$.data.date_of_birth").value("1994-08-22"))
                    .andExpect(jsonPath("$.data.year_of_birth").value(1994))
                    .andExpect(jsonPath("$.data.his_code").value(containsString("HIS-")))
                    .andExpect(jsonPath("$.data.avatar_url").value(containsString("http://api.test/api/v1/files/avatars/")))
                    .andExpect(jsonPath("$.data.current_record.record_id").value(chronicRecordId))
                    .andExpect(jsonPath("$.data.current_record.record_type").value("MAN"))
                    .andExpect(jsonPath("$.data.current_record.primary_diagnosis").value("CSU"))
                    .andExpect(jsonPath("$.data.current_record.csu_subtype").value("CSU Type I"))
                    .andExpect(jsonPath("$.data.current_record.latest_exam.exam_id").value(chronicExamId))
                    .andExpect(jsonPath("$.data.current_record.latest_exam.status").value("draft"))
                    .andExpect(jsonPath("$.data.current_record.latest_exam.follow_up_diagnosis").value("Đáp ứng tốt"))
                    .andExpect(jsonPath("$.data.current_record.latest_exam.aas7_score").value(18))
                    .andExpect(jsonPath("$.data.current_record.latest_uas7.latest_score").value(9))
                    .andExpect(jsonPath("$.data.current_record.latest_uct.uct_score").value(13));
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên khám CAP bị từ chối và bệnh nhân khác bị chặn 403")
        void activityAndProms_capExamAndOtherPatient_rejected() throws Exception {
            mockMvc.perform(put("/api/v1/activity-assessments")
                            .header("Authorization", doctorBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":" + acuteExamId + "}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            mockMvc.perform(put("/api/v1/proms")
                            .header("Authorization", doctorBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":" + acuteExamId + ",\"uct_score\":10}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            mockMvc.perform(get("/api/v1/activity-assessments")
                            .param("exam_id", String.valueOf(chronicExamId))
                            .header("Authorization", otherPatientBearer))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            mockMvc.perform(get("/api/v1/proms")
                            .param("exam_id", String.valueOf(chronicExamId))
                            .header("Authorization", otherPatientBearer))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));
        }
    }
}
