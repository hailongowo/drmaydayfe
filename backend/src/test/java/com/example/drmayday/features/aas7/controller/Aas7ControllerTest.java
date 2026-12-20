package com.example.drmayday.features.aas7.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.features.aas7.dto.Aas7DailyScoreResponse;
import com.example.drmayday.features.aas7.dto.AasScoreResponse;
import com.example.drmayday.features.aas7.dto.CreateAasScoreRequest;
import com.example.drmayday.features.aas7.dto.UpdateAasScoreRequest;
import com.example.drmayday.features.aas7.service.Aas7Service;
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

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class Aas7ControllerTest {

    private MockMvc mockMvc;

    @Mock
    private Aas7Service aas7Service;

    @InjectMocks
    private Aas7Controller aas7Controller;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(uasOrAasController())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private Aas7Controller uasOrAasController() {
        return aas7Controller;
    }

    @Nested
    @DisplayName("AAS7_SCORE_CREATE_DAILY_SCORE")
    class CreateAasScoreTests {

        @Test
        @DisplayName("[Happy Path] Tạo nhật ký AAS trong ngày thành công trả về 201 và JSON snake_case")
        void createAasScore_validRequest_returnsCreated() throws Exception {
            when(aas7Service.createScore(any(CreateAasScoreRequest.class))).thenReturn(
                    AasScoreResponse.builder()
                            .aasId(101L)
                            .recordId(20L)
                            .patientId(2L)
                            .trackingDate(LocalDate.of(2026, 12, 20))
                            .hasSwellingEpisode(true)
                            .onsetAt("08:30")
                            .discomfortLevel(2)
                            .activityLimitation(1)
                            .appearanceImpact(3)
                            .overallSeverity(2)
                            .dailyAasScore(8)
                            .updatedAt(OffsetDateTime.parse("2026-12-20T08:30:00Z"))
                            .build()
            );

            mockMvc.perform(post("/api/v1/aas7-scores")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"record_id\":20,\"date\":\"2026-12-20\",\"has_swelling_episode\":true,\"onset_at\":\"08:30\",\"discomfort_level\":2,\"activity_limitation\":1,\"appearance_impact\":3,\"overall_severity\":2}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.aas_id").value(101))
                    .andExpect(jsonPath("$.data.record_id").value(20))
                    .andExpect(jsonPath("$.data.patient_id").value(2))
                    .andExpect(jsonPath("$.data.tracking_date").value("2026-12-20"))
                    .andExpect(jsonPath("$.data.has_swelling_episode").value(true))
                    .andExpect(jsonPath("$.data.onset_at").value("08:30"))
                    .andExpect(jsonPath("$.data.daily_aas_score").value(8));
        }

        @Test
        @DisplayName("[Unhappy Path] Điểm AAS ngoài khoảng 0-3 trả về 400")
        void createAasScore_outOfRange_returnsBadRequest() throws Exception {
            when(aas7Service.createScore(any(CreateAasScoreRequest.class)))
                    .thenThrow(new AppException(ErrorCode.AAS7_SCORE_OUT_OF_RANGE,
                            ErrorCode.AAS7_SCORE_OUT_OF_RANGE.getMessage()));

            mockMvc.perform(post("/api/v1/aas7-scores")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"has_swelling_episode\":true,\"discomfort_level\":5}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }

        @Test
        @DisplayName("[Unhappy Path] Trùng nhật ký trong ngày trả về 409 Conflict")
        void createAasScore_duplicateDay_returnsConflict() throws Exception {
            when(aas7Service.createScore(any(CreateAasScoreRequest.class)))
                    .thenThrow(new AppException(ErrorCode.AAS7_RECORD_ALREADY_EXISTS_TODAY,
                            ErrorCode.AAS7_RECORD_ALREADY_EXISTS_TODAY.getMessage()));

            mockMvc.perform(post("/api/v1/aas7-scores")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"has_swelling_episode\":false}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));
        }
    }

    @Nested
    @DisplayName("AAS7_SCORE_UPDATE_DAILY_SCORE")
    class UpdateAasScoreTests {

        @Test
        @DisplayName("[Happy Path] Cập nhật nhật ký AAS thành công trả về 200")
        void updateAasScore_validRequest_returnsOk() throws Exception {
            when(aas7Service.updateScore(eq(101L), any(UpdateAasScoreRequest.class))).thenReturn(
                    AasScoreResponse.builder()
                            .aasId(101L)
                            .patientId(2L)
                            .trackingDate(LocalDate.of(2026, 12, 20))
                            .hasSwellingEpisode(false)
                            .dailyAasScore(0)
                            .updatedAt(OffsetDateTime.parse("2026-12-20T09:00:00Z"))
                            .build()
            );

            mockMvc.perform(put("/api/v1/aas7-scores/101")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"has_swelling_episode\":false}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.aas_id").value(101))
                    .andExpect(jsonPath("$.data.has_swelling_episode").value(false))
                    .andExpect(jsonPath("$.data.daily_aas_score").value(0));
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy nhật ký AAS trả về 404")
        void updateAasScore_notFound_returnsNotFound() throws Exception {
            when(aas7Service.updateScore(eq(999L), any(UpdateAasScoreRequest.class)))
                    .thenThrow(new AppException(ErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy nhật ký AAS"));

            mockMvc.perform(put("/api/v1/aas7-scores/999")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"has_swelling_episode\":false}"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Unhappy Path] Cập nhật nhật ký của bệnh nhân khác trả về 403")
        void updateAasScore_forbidden_returnsForbidden() throws Exception {
            when(aas7Service.updateScore(eq(101L), any(UpdateAasScoreRequest.class)))
                    .thenThrow(new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                            ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA.getMessage()));

            mockMvc.perform(put("/api/v1/aas7-scores/101")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"has_swelling_episode\":false}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));
        }
    }

    @Nested
    @DisplayName("AAS7_SCORE_LIST_PATIENT_SCORES")
    class ListAasScoresTests {

        @Test
        @DisplayName("[Happy Path] Lấy danh sách nhật ký AAS của bệnh nhân theo khoảng ngày")
        void listAasScores_validParams_returnsList() throws Exception {
            LocalDate from = LocalDate.of(2026, 12, 1);
            LocalDate to = LocalDate.of(2026, 12, 20);
            when(aas7Service.getPatientScores(2L, from, to)).thenReturn(List.of(
                    Aas7DailyScoreResponse.builder()
                            .aas7ScoreId(101L)
                            .patientId(2L)
                            .chronicRecordId(20L)
                            .trackingDate(LocalDate.of(2026, 12, 20))
                            .hasSwellingEpisode(true)
                            .onsetTime("08:30")
                            .discomfortLevel(2)
                            .activityLimitation(1)
                            .appearanceImpact(3)
                            .overallSeverity(2)
                            .dailyAasScore(8)
                            .updatedAt(OffsetDateTime.parse("2026-12-20T08:30:00Z"))
                            .build()
            ));

            mockMvc.perform(get("/api/v1/aas7-scores/patient/2")
                            .param("from_date", "2026-12-01")
                            .param("to_date", "2026-12-20"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data[0].aas7_score_id").value(101))
                    .andExpect(jsonPath("$.data[0].chronic_record_id").value(20))
                    .andExpect(jsonPath("$.data[0].onset_time").value("08:30"))
                    .andExpect(jsonPath("$.data[0].daily_aas_score").value(8));
        }

        @Test
        @DisplayName("[Happy Path] Danh sách rỗng vẫn trả về 200")
        void listAasScores_emptyList_returnsOk() throws Exception {
            when(aas7Service.getPatientScores(2L, null, null)).thenReturn(List.of());

            mockMvc.perform(get("/api/v1/aas7-scores/patient/2"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data").isArray())
                    .andExpect(jsonPath("$.data").isEmpty());
        }

        @Test
        @DisplayName("[Unhappy Path] Khoảng ngày không hợp lệ trả về 400")
        void listAasScores_invalidDateRange_returnsBadRequest() throws Exception {
            LocalDate from = LocalDate.of(2026, 12, 21);
            LocalDate to = LocalDate.of(2026, 12, 20);
            when(aas7Service.getPatientScores(2L, from, to))
                    .thenThrow(new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                            "from_date phải nhỏ hơn hoặc bằng to_date"));

            mockMvc.perform(get("/api/v1/aas7-scores/patient/2")
                            .param("from_date", "2026-12-21")
                            .param("to_date", "2026-12-20"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }
}
