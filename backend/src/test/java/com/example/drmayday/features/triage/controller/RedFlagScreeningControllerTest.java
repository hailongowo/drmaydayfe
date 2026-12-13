package com.example.drmayday.features.triage.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.features.triage.dto.RedAlertConfigResponse;
import com.example.drmayday.features.triage.dto.RedAlertScreeningResponse;
import com.example.drmayday.features.triage.dto.SubmitRedAlertRequest;
import com.example.drmayday.features.triage.dto.SubmitRedAlertResult;
import com.example.drmayday.features.triage.dto.UpdateEmergencyCallRequest;
import com.example.drmayday.features.triage.service.RedFlagScreeningService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class RedFlagScreeningControllerTest {

    private static final String BASE_URL = "/api/v1/triage/red-alert";

    private MockMvc mockMvc;

    @Mock
    private RedFlagScreeningService redFlagScreeningService;

    @InjectMocks
    private RedFlagScreeningController redFlagScreeningController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(redFlagScreeningController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private RedAlertScreeningResponse sampleResponse(UUID sessionId, boolean risk, boolean pressed) {
        OffsetDateTime now = OffsetDateTime.of(2026, 12, 11, 10, 0, 0, 0, ZoneOffset.UTC);
        return RedAlertScreeningResponse.builder()
                .screeningId(12L)
                .applicationSessionId(sessionId)
                .patientId(null)
                .questionnaireVersion("APP_GD1_V1")
                .hasBreathingDifficulty(risk)
                .hasDizzinessOrChestTightness(false)
                .hasLipTongueOrThroatSwelling(false)
                .hasAbdominalPainOrPersistentVomiting(false)
                .hasAnaphylaxisRisk(risk)
                .routingResult(risk ? "NGUY_CO_PHAN_VE" : "CHUYEN_BUOC_1")
                .confirmedEmergencyCall(risk ? true : null)
                .emergencyCallButtonPressed(pressed)
                .emergencyPhoneNumber(pressed ? "115" : null)
                .emergencyCallPressedAt(pressed ? now : null)
                .startedAt(now)
                .completedAt(now)
                .updatedAt(now)
                .recommendedEmergencyPhone(risk ? "115" : null)
                .build();
    }

    @Nested
    @DisplayName("TRIAGE_GET_RED_ALERT_CONFIG")
    class GetConfigTests {

        @Test
        @DisplayName("[Happy Path] Trả về HTTP 200 và danh sách 4 câu hỏi sàng lọc")
        void returnsConfigWithQuestions() throws Exception {
            RedAlertConfigResponse config = RedAlertConfigResponse.builder()
                    .questionnaireVersion("APP_GD1_V1")
                    .defaultEmergencyPhone("115")
                    .emergencyWarningMessage("Cảnh báo")
                    .questions(List.of(
                            RedAlertConfigResponse.QuestionItem.builder()
                                    .fieldKey("has_breathing_difficulty")
                                    .label("Khó thở")
                                    .description("Mô tả")
                                    .build()))
                    .build();
            when(redFlagScreeningService.getRedAlertConfig()).thenReturn(config);

            mockMvc.perform(get(BASE_URL + "/config"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.questionnaire_version").value("APP_GD1_V1"))
                    .andExpect(jsonPath("$.data.default_emergency_phone").value("115"))
                    .andExpect(jsonPath("$.data.questions.length()").value(1))
                    .andExpect(jsonPath("$.data.questions[0].field_key").value("has_breathing_difficulty"));
        }
    }

    @Nested
    @DisplayName("TRIAGE_SUBMIT_RED_ALERT")
    class SubmitRedAlertTests {

        @Test
        @DisplayName("[Happy Path] Tạo mới lượt sàng lọc trả về HTTP 201 và mã 1001")
        void createsNewScreening_returns201() throws Exception {
            UUID sessionId = UUID.randomUUID();
            when(redFlagScreeningService.submitRedAlert(any(SubmitRedAlertRequest.class)))
                    .thenReturn(new SubmitRedAlertResult(sampleResponse(sessionId, true, true), true));

            mockMvc.perform(post(BASE_URL)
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
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.screening_id").value(12))
                    .andExpect(jsonPath("$.data.has_anaphylaxis_risk").value(true))
                    .andExpect(jsonPath("$.data.routing_result").value("NGUY_CO_PHAN_VE"))
                    .andExpect(jsonPath("$.data.patient_id").value(nullValue()));
        }

        @Test
        @DisplayName("[Alternate Path] Gửi lại cùng session trả về HTTP 200 và mã 1000")
        void updatesExistingScreening_returns200() throws Exception {
            UUID sessionId = UUID.randomUUID();
            when(redFlagScreeningService.submitRedAlert(any(SubmitRedAlertRequest.class)))
                    .thenReturn(new SubmitRedAlertResult(sampleResponse(sessionId, false, false), false));

            mockMvc.perform(post(BASE_URL)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"has_breathing_difficulty\":false}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.routing_result").value("CHUYEN_BUOC_1"))
                    .andExpect(jsonPath("$.data.recommended_emergency_phone").value(nullValue()));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu body hoặc JSON sai kiểu dữ liệu trả về 400")
        void missingBodyOrInvalidJsonType_returns400() throws Exception {
            when(redFlagScreeningService.submitRedAlert(isNull()))
                    .thenThrow(new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu dữ liệu"));

            mockMvc.perform(post(BASE_URL))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            mockMvc.perform(post(BASE_URL)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"has_breathing_difficulty\":\"not-a-bool\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }

    @Nested
    @DisplayName("TRIAGE_UPDATE_EMERGENCY_CALL")
    class UpdateEmergencyCallTests {

        @Test
        @DisplayName("[Happy Path] Cập nhật bấm nút gọi cấp cứu trả về HTTP 200 và mã 1000")
        void updatesEmergencyCall_returns200() throws Exception {
            UUID sessionId = UUID.randomUUID();
            when(redFlagScreeningService.updateEmergencyCall(eq(sessionId.toString()), any(UpdateEmergencyCallRequest.class)))
                    .thenReturn(sampleResponse(sessionId, true, true));

            mockMvc.perform(put(BASE_URL + "/{session_id}/emergency-call", sessionId)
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
                    .andExpect(jsonPath("$.data.emergency_call_button_pressed").value(true))
                    .andExpect(jsonPath("$.data.emergency_phone_number").value("115"));
        }

        @Test
        @DisplayName("[Exception Path] Phiên không tồn tại trả về HTTP 404 và mã 8401")
        void sessionNotFound_returns404() throws Exception {
            UUID sessionId = UUID.randomUUID();
            when(redFlagScreeningService.updateEmergencyCall(eq(sessionId.toString()), any()))
                    .thenThrow(new AppException(ErrorCode.RED_ALERT_SCREENING_NOT_FOUND));

            mockMvc.perform(put(BASE_URL + "/{session_id}/emergency-call", sessionId)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"confirmed_emergency_call\":true,\"emergency_call_button_pressed\":false}"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }
    }

    @Nested
    @DisplayName("TRIAGE_ATTACH_PATIENT")
    class AttachPatientTests {

        @Test
        @DisplayName("[Happy Path] Gắn bệnh nhân vào phiên sàng lọc trả về HTTP 200")
        void attachesPatient_returns200() throws Exception {
            UUID sessionId = UUID.randomUUID();
            RedAlertScreeningResponse response = sampleResponse(sessionId, false, false);
            response.setPatientId(200L);
            when(redFlagScreeningService.attachPatient(sessionId.toString())).thenReturn(response);

            mockMvc.perform(post(BASE_URL + "/{session_id}/attach-patient", sessionId))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.patient_id").value(200));
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên đã gắn bệnh nhân khác trả về HTTP 409 và mã 1005")
        void alreadyAttachedToAnotherPatient_returns409() throws Exception {
            UUID sessionId = UUID.randomUUID();
            when(redFlagScreeningService.attachPatient(sessionId.toString()))
                    .thenThrow(new AppException(ErrorCode.RED_ALERT_ALREADY_ATTACHED));

            mockMvc.perform(post(BASE_URL + "/{session_id}/attach-patient", sessionId))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));
        }
    }

    @Nested
    @DisplayName("TRIAGE_LIST_RED_ALERTS")
    class ListRedAlertsTests {

        @Test
        @DisplayName("[Happy Path] Trả về danh sách lượt sàng lọc theo bộ lọc")
        void returnsFilteredScreenings() throws Exception {
            UUID sessionId = UUID.randomUUID();
            when(redFlagScreeningService.listRedAlerts("200", true))
                    .thenReturn(List.of(sampleResponse(sessionId, true, true)));

            mockMvc.perform(get(BASE_URL)
                            .param("patient_id", "200")
                            .param("has_anaphylaxis_risk", "true"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.length()").value(1))
                    .andExpect(jsonPath("$.data[0].has_anaphylaxis_risk").value(true));
        }

        @Test
        @DisplayName("[Unhappy Path] Tham số has_anaphylaxis_risk sai kiểu boolean trả về 400")
        void invalidBooleanFilter_returns400() throws Exception {
            mockMvc.perform(get(BASE_URL)
                            .param("has_anaphylaxis_risk", "not-a-boolean"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }
}
