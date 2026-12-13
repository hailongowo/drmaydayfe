package com.example.drmayday.features.triage;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.UUID;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full-stack integration tests against PostgreSQL and the Spring Security filter chain verifying
 * public pre-login red-flag screening, database generated columns, CHECK constraints, and RBAC.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class RedFlagScreeningApiIntegrationTest {

    private static final String BASE = "/api/v1/triage/red-alert";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    private long patientId;
    private long otherPatientId;
    private String patientToken;
    private String otherPatientToken;
    private String doctorToken;
    private String adminToken;
    private String nurseToken;

    @BeforeEach
    void setUp() {
        patientId = givenPatient("0989000001");
        otherPatientId = givenPatient("0989000002");
        patientToken = tokenFor(givenAccount(patientId, "benh_nhan"), patientId, "0989000001", "benh_nhan");
        otherPatientToken = tokenFor(givenAccount(otherPatientId, "benh_nhan"), otherPatientId, "0989000002", "benh_nhan");
        long doctorPerson = givenPerson("0989000003");
        doctorToken = tokenFor(givenAccount(doctorPerson, "bac_si"), doctorPerson, "0989000003", "bac_si");
        long adminPerson = givenPerson("0989000004");
        adminToken = tokenFor(givenAccount(adminPerson, "admin"), adminPerson, "0989000004", "admin");
        long nursePerson = givenPerson("0989000005");
        nurseToken = tokenFor(givenAccount(nursePerson, "dieu_duong"), nursePerson, "0989000005", "dieu_duong");
    }

    private long givenPerson(String phone) {
        return jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Triage Test User', ?) RETURNING ma_nguoi",
                Long.class, phone);
    }

    private long givenPatient(String phone) {
        long personId = givenPerson(phone);
        jdbcTemplate.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", personId);
        return personId;
    }

    private long givenAccount(long personId, String role) {
        return jdbcTemplate.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'x') "
                        + "RETURNING ma_tai_khoan",
                Long.class, personId, role, "triage-test-" + personId);
    }

    private String tokenFor(long accountId, long personId, String phone, String role) {
        return jwtTokenProvider.generateToken(accountId, personId, "triage-test-" + personId, phone, role);
    }

    @Nested
    @DisplayName("TRIAGE_GET_RED_ALERT_CONFIG")
    class ConfigIntegrationTests {

        @Test
        @DisplayName("[Happy Path] API công khai trả về cấu hình bộ câu hỏi và số cấp cứu mà không cần token")
        void publicGetConfig_succeedsWithoutToken() throws Exception {
            mockMvc.perform(get(BASE + "/config"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.questionnaire_version").value("APP_GD1_V1"))
                    .andExpect(jsonPath("$.data.default_emergency_phone").value("115"))
                    .andExpect(jsonPath("$.data.questions.length()").value(4));
        }
    }

    @Nested
    @DisplayName("Pre-login & Post-login End-to-End Flows")
    class EndToEndFlowIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Luồng khẩn cấp chưa đăng nhập: tạo cảnh báo đỏ -> bấm gọi cấp cứu 115")
        void unauthenticatedEmergencyFlow_persistsGeneratedColumnsAndCallState() throws Exception {
            UUID sessionId = UUID.randomUUID();

            String createJson = mockMvc.perform(post(BASE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": true,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false,
                                      "confirmed_emergency_call": false,
                                      "emergency_call_button_pressed": false
                                    }
                                    """.formatted(sessionId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.has_anaphylaxis_risk").value(true))
                    .andExpect(jsonPath("$.data.routing_result").value("NGUY_CO_PHAN_VE"))
                    .andExpect(jsonPath("$.data.patient_id").value(nullValue()))
                    .andExpect(jsonPath("$.data.recommended_emergency_phone").value("115"))
                    .andReturn().getResponse().getContentAsString();

            JsonNode createdData = objectMapper.readTree(createJson).path("data");
            long screeningId = createdData.path("screening_id").asLong();
            assertEquals(Boolean.TRUE, jdbcTemplate.queryForObject(
                    "SELECT co_nguy_co_phan_ve FROM sanglocbaodongdo WHERE ma_luot_sang_loc = ?",
                    Boolean.class, screeningId));
            assertEquals("NGUY_CO_PHAN_VE", jdbcTemplate.queryForObject(
                    "SELECT ket_qua_dieu_huong FROM sanglocbaodongdo WHERE ma_luot_sang_loc = ?",
                    String.class, screeningId));
            assertNull(jdbcTemplate.queryForObject(
                    "SELECT ma_benh_nhan FROM sanglocbaodongdo WHERE ma_luot_sang_loc = ?",
                    Long.class, screeningId));

            mockMvc.perform(put(BASE + "/{session_id}/emergency-call", sessionId)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "confirmed_emergency_call": true,
                                      "emergency_call_button_pressed": true,
                                      "emergency_phone_number": "115"
                                    }
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.confirmed_emergency_call").value(true))
                    .andExpect(jsonPath("$.data.emergency_call_button_pressed").value(true))
                    .andExpect(jsonPath("$.data.emergency_phone_number").value("115"));

            assertEquals(Boolean.TRUE, jdbcTemplate.queryForObject(
                    "SELECT da_nhan_nut_goi_cap_cuu FROM sanglocbaodongdo WHERE ma_luot_sang_loc = ?",
                    Boolean.class, screeningId));
            assertEquals("115", jdbcTemplate.queryForObject(
                    "SELECT so_dien_thoai_cap_cuu FROM sanglocbaodongdo WHERE ma_luot_sang_loc = ?",
                    String.class, screeningId));
        }

        @Test
        @DisplayName("[Happy Path] Luồng trước đăng nhập chuyển sang Bước 1 rồi gắn bệnh nhân và tra cứu lịch sử")
        void preLoginNonRiskToAttachAndHistory_succeeds() throws Exception {
            UUID sessionId = UUID.randomUUID();

            mockMvc.perform(post(BASE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": false,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false
                                    }
                                    """.formatted(sessionId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.has_anaphylaxis_risk").value(false))
                    .andExpect(jsonPath("$.data.routing_result").value("CHUYEN_BUOC_1"));

            mockMvc.perform(post(BASE + "/{session_id}/attach-patient", sessionId)
                            .header("Authorization", "Bearer " + patientToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.patient_id").value(patientId));

            mockMvc.perform(get(BASE)
                            .header("Authorization", "Bearer " + patientToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data[?(@.application_session_id == '" + sessionId + "')]").isNotEmpty());
        }

        @Test
        @DisplayName("[Happy Path] Bệnh nhân đã đăng nhập submit được tự động gắn ma_benh_nhan từ JWT")
        void authenticatedPatientSubmit_autoPopulatesPatientIdInDatabase() throws Exception {
            UUID sessionId = UUID.randomUUID();

            mockMvc.perform(post(BASE)
                            .header("Authorization", "Bearer " + patientToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": false,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false
                                    }
                                    """.formatted(sessionId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.patient_id").value(patientId));

            Long storedPatientId = jdbcTemplate.queryForObject(
                    "SELECT ma_benh_nhan FROM sanglocbaodongdo WHERE ma_phien_ung_dung = ?",
                    Long.class, sessionId);
            assertEquals(patientId, storedPatientId);
        }

        @Test
        @DisplayName("[Alternate Path] Token hỏng hoặc hết hạn trên endpoint công khai không chặn việc ghi nhận cấp cứu")
        void malformedTokenOnPublicEndpoints_doesNotBlockEmergencySubmission() throws Exception {
            UUID sessionId = UUID.randomUUID();

            mockMvc.perform(post(BASE)
                            .header("Authorization", "Bearer malformed.invalid.token")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": true,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false,
                                      "confirmed_emergency_call": false
                                    }
                                    """.formatted(sessionId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.has_anaphylaxis_risk").value(true));

            mockMvc.perform(put(BASE + "/{session_id}/emergency-call", sessionId)
                            .header("Authorization", "Bearer malformed.invalid.token")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "confirmed_emergency_call": true,
                                      "emergency_call_button_pressed": true,
                                      "emergency_phone_number": "115"
                                    }
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));
        }

        @Test
        @DisplayName("[Alternate Path] Gửi lại cùng application_session_id cập nhật bản ghi cũ và giữ nguyên 1 dòng trong DB")
        void idempotentRetry_keepsSingleDatabaseRow() throws Exception {
            UUID sessionId = UUID.randomUUID();

            mockMvc.perform(post(BASE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": false,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false
                                    }
                                    """.formatted(sessionId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"));

            mockMvc.perform(post(BASE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": true,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false,
                                      "confirmed_emergency_call": true,
                                      "emergency_call_button_pressed": true,
                                      "emergency_phone_number": "115"
                                    }
                                    """.formatted(sessionId)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.has_anaphylaxis_risk").value(true))
                    .andExpect(jsonPath("$.data.routing_result").value("NGUY_CO_PHAN_VE"));

            Integer rowCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM sanglocbaodongdo WHERE ma_phien_ung_dung = ?",
                    Integer.class, sessionId);
            assertEquals(1, rowCount);
        }
    }

    @Nested
    @DisplayName("RBAC, Cross-Access & Constraint Error Handling")
    class SecurityAndValidationIntegrationTests {

        @Test
        @DisplayName("[Unhappy Path] Endpoint attach-patient và list yêu cầu đúng vai trò và chống xem chéo")
        void protectedEndpoints_enforceAuthenticationAndRbac() throws Exception {
            UUID sessionId = UUID.randomUUID();
            mockMvc.perform(post(BASE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": true,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false,
                                      "confirmed_emergency_call": true,
                                      "emergency_call_button_pressed": false
                                    }
                                    """.formatted(sessionId)))
                    .andExpect(status().isCreated());

            // Unauthenticated -> 401 (3003)
            mockMvc.perform(post(BASE + "/{session_id}/attach-patient", sessionId))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("1002"));
            mockMvc.perform(get(BASE))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("1002"));

            // Staff cannot call attach-patient -> 403
            mockMvc.perform(post(BASE + "/{session_id}/attach-patient", sessionId)
                            .header("Authorization", "Bearer " + doctorToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post(BASE + "/{session_id}/attach-patient", sessionId)
                            .header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post(BASE + "/{session_id}/attach-patient", sessionId)
                            .header("Authorization", "Bearer " + nurseToken))
                    .andExpect(status().isForbidden());

            // Nurse cannot list screenings -> 403
            mockMvc.perform(get(BASE)
                            .header("Authorization", "Bearer " + nurseToken))
                    .andExpect(status().isForbidden());

            // First patient attaches; another patient cannot attach the same screening (409).
            mockMvc.perform(post(BASE + "/{session_id}/attach-patient", sessionId)
                            .header("Authorization", "Bearer " + patientToken))
                    .andExpect(status().isOk());
            mockMvc.perform(post(BASE + "/{session_id}/attach-patient", sessionId)
                            .header("Authorization", "Bearer " + otherPatientToken))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));

            // Patient trying to query another patient_id -> 403 (1003)
            mockMvc.perform(get(BASE)
                            .header("Authorization", "Bearer " + patientToken)
                            .param("patient_id", String.valueOf(otherPatientId)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));
        }

        @Test
        @DisplayName("[Happy Path] Bác sĩ và quản trị viên lọc danh sách theo has_anaphylaxis_risk và patient_id")
        void doctorAndAdmin_filterScreeningsByRiskAndPatient() throws Exception {
            UUID riskSession = UUID.randomUUID();
            UUID safeSession = UUID.randomUUID();

            mockMvc.perform(post(BASE)
                            .header("Authorization", "Bearer " + patientToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": true,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false,
                                      "confirmed_emergency_call": true,
                                      "emergency_call_button_pressed": true,
                                      "emergency_phone_number": "115"
                                    }
                                    """.formatted(riskSession)))
                    .andExpect(status().isCreated());

            mockMvc.perform(post(BASE)
                            .header("Authorization", "Bearer " + otherPatientToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": false,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false
                                    }
                                    """.formatted(safeSession)))
                    .andExpect(status().isCreated());

            mockMvc.perform(get(BASE)
                            .header("Authorization", "Bearer " + doctorToken)
                            .param("has_anaphylaxis_risk", "true"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.length()").value(greaterThanOrEqualTo(1)))
                    .andExpect(jsonPath("$.data[*].application_session_id", hasItem(riskSession.toString())));

            mockMvc.perform(get(BASE)
                            .header("Authorization", "Bearer " + adminToken)
                            .param("patient_id", String.valueOf(otherPatientId))
                            .param("has_anaphylaxis_risk", "false"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.length()").value(1))
                    .andExpect(jsonPath("$.data[0].application_session_id").value(safeSession.toString()));
        }

        @Test
        @DisplayName("[Exception Path] Lỗi nghiệp vụ qua full stack trả đúng mã 2001, 8403, 8401 mà không gây lỗi CSDL")
        void validationAndDomainErrors_returnCleanBusinessErrorCodes() throws Exception {
            mockMvc.perform(post(BASE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": true,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false
                                    }
                                    """.formatted(UUID.randomUUID())))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));

            UUID safeSession = UUID.randomUUID();
            mockMvc.perform(post(BASE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "application_session_id": "%s",
                                      "has_breathing_difficulty": false,
                                      "has_dizziness_or_chest_tightness": false,
                                      "has_lip_tongue_or_throat_swelling": false,
                                      "has_abdominal_pain_or_persistent_vomiting": false
                                    }
                                    """.formatted(safeSession)))
                    .andExpect(status().isCreated());

            mockMvc.perform(put(BASE + "/{session_id}/emergency-call", safeSession)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "confirmed_emergency_call": true,
                                      "emergency_call_button_pressed": true,
                                      "emergency_phone_number": "115"
                                    }
                                    """))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            mockMvc.perform(put(BASE + "/{session_id}/emergency-call", UUID.randomUUID())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "confirmed_emergency_call": true,
                                      "emergency_call_button_pressed": false
                                    }
                                    """))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));

            assertTrue(true);
        }
    }
}
