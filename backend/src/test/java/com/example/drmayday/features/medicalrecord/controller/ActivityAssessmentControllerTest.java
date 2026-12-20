package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.features.medicalrecord.dto.ActivityAssessmentResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertActivityAssessmentRequest;
import com.example.drmayday.features.medicalrecord.service.ActivityAssessmentService;
import com.example.drmayday.features.security.JwtAuthenticationFilter;
import com.example.drmayday.features.security.SecurityConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import java.time.OffsetDateTime;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = ActivityAssessmentController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(ActivityAssessmentControllerTest.TestWebConfiguration.class)
class ActivityAssessmentControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @EnableMethodSecurity(prePostEnabled = true)
    @Import({ActivityAssessmentController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {

        @Bean
        SecurityFilterChain activityAssessmentTestSecurityFilterChain(HttpSecurity http) throws Exception {
            return http
                    .csrf(csrf -> csrf.disable())
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                    .exceptionHandling(ex -> ex.authenticationEntryPoint((request, response, authException) -> {
                        response.setStatus(401);
                        response.setContentType("application/json");
                        response.getWriter().write("{\"code\":\"1002\",\"message\":\"Authentication is required\"}");
                    }))
                    .build();
        }
    }

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @MockitoBean
    private ActivityAssessmentService activityAssessmentService;

    private static UserPrincipal doctor() {
        return UserPrincipal.create(2L, "0900000002", "bac_si");
    }

    private static UserPrincipal nurse() {
        return UserPrincipal.create(3L, "0900000003", "dieu_duong");
    }

    private static UserPrincipal admin() {
        return UserPrincipal.create(1L, "0900000001", "admin");
    }

    private static UserPrincipal patient() {
        return UserPrincipal.create(9L, "0912345678", "benh_nhan");
    }

    @Nested
    @DisplayName("CHRONIC_UPSERT_ACTIVITY_ASSESSMENT")
    class UpsertTests {

        @Test
        @DisplayName("[Happy Path] Bác sĩ hoặc admin ghi nhận đánh giá hoạt động bệnh thành công")
        void upsertActivityAssessment_doctor_returnsOk() throws Exception {
            UpsertActivityAssessmentRequest req = UpsertActivityAssessmentRequest.builder()
                    .examId(20L)
                    .hss7WhealWithRegularMedication(5)
                    .iss7ItchWithRegularMedication(6)
                    .uas7TotalWithRegularMedication(11)
                    .build();

            ActivityAssessmentResponse res = ActivityAssessmentResponse.builder()
                    .assessmentId(99L)
                    .examId(20L)
                    .recordId(5L)
                    .recordType("MAN")
                    .hasSevenDaysData(true)
                    .uas7TotalWithRegularMedication(11)
                    .assessedAt(OffsetDateTime.parse("2026-12-18T08:00:00Z"))
                    .build();
            when(activityAssessmentService.upsertActivityAssessment(any())).thenReturn(res);

            mockMvc.perform(put("/api/v1/activity-assessments")
                            .with(user(doctor()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(req)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.assessment_id").value(99))
                    .andExpect(jsonPath("$.data.uas7_total_with_regular_medication").value(11));
        }

        @Test
        @DisplayName("[Alternate Path] Admin được phép ghi nhận đánh giá")
        void upsertActivityAssessment_admin_returnsOk() throws Exception {
            when(activityAssessmentService.upsertActivityAssessment(any()))
                    .thenReturn(ActivityAssessmentResponse.builder().assessmentId(1L).examId(20L).recordType("MAN").build());

            mockMvc.perform(put("/api/v1/activity-assessments")
                            .with(user(admin()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":20}"))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân và điều dưỡng không được ghi nhận đánh giá")
        void upsertActivityAssessment_patientOrNurse_returnsForbidden() throws Exception {
            mockMvc.perform(put("/api/v1/activity-assessments")
                            .with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":20}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            mockMvc.perform(put("/api/v1/activity-assessments")
                            .with(user(nurse()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":20}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            verify(activityAssessmentService, never()).upsertActivityAssessment(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Chưa xác thực trả về 401")
        void upsertActivityAssessment_unauthenticated_returns401() throws Exception {
            mockMvc.perform(put("/api/v1/activity-assessments")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":20}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("1002"));
        }
    }

    @Nested
    @DisplayName("CHRONIC_GET_ACTIVITY_ASSESSMENT")
    class GetTests {

        @Test
        @DisplayName("[Happy Path] Điều dưỡng hoặc bệnh nhân lấy đánh giá hoạt động bệnh thành công")
        void getActivityAssessment_nurseAndPatient_returnsOk() throws Exception {
            when(activityAssessmentService.getActivityAssessment(20L))
                    .thenReturn(ActivityAssessmentResponse.builder()
                            .assessmentId(99L)
                            .examId(20L)
                            .recordType("MAN")
                            .uas7TotalWithoutMedication(25)
                            .build());

            mockMvc.perform(get("/api/v1/activity-assessments").param("exam_id", "20").with(user(nurse())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.uas7_total_without_medication").value(25));

            mockMvc.perform(get("/api/v1/activity-assessments").param("exam_id", "20").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.exam_id").value(20));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu exam_id trả về 400 mã 1001")
        void getActivityAssessment_missingExamId_returns400() throws Exception {
            when(activityAssessmentService.getActivityAssessment(null))
                    .thenThrow(new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số bắt buộc: exam_id"));

            mockMvc.perform(get("/api/v1/activity-assessments").with(user(doctor())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }
}
