package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.features.medicalrecord.dto.PreVisitReportResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPreVisitReportRequest;
import com.example.drmayday.features.medicalrecord.service.PreVisitReportService;
import com.example.drmayday.features.security.JwtAuthenticationFilter;
import com.example.drmayday.features.security.SecurityConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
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

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = PreVisitReportController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(PreVisitReportControllerTest.TestWebConfiguration.class)
class PreVisitReportControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @EnableMethodSecurity(prePostEnabled = true)
    @Import({PreVisitReportController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {

        @Bean
        SecurityFilterChain preVisitReportTestSecurityFilterChain(HttpSecurity http) throws Exception {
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

    private static final String URL = "/api/v1/exams/20/pre-visit-report";
    private static final String BODY = "{\"medication_adherence\":\"dung_khong_deu\","
            + "\"non_adherence_reasons\":[\"quen_uong\",\"khac\"],\"non_adherence_other_reason\":\"Đi công tác\","
            + "\"has_side_effects\":true,\"side_effects_description\":\"Buồn ngủ\","
            + "\"treatment_response\":\"do_nhieu\",\"question_for_doctor\":\"Có cần giảm liều không?\"}";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PreVisitReportService preVisitReportService;

    private static UserPrincipal patient() {
        return UserPrincipal.create(9L, "0912345678", "benh_nhan");
    }

    private static UserPrincipal doctor() {
        return UserPrincipal.create(2L, "0900000002", "bac_si");
    }

    private static PreVisitReportResponse response() {
        return PreVisitReportResponse.builder()
                .reportId(7L).examId(20L).recordId(5L).followUpDate(LocalDate.of(2027, 1, 15))
                .medicationAdherence("dung_khong_deu").nonAdherenceReasons(List.of("quen_uong", "khac"))
                .nonAdherenceOtherReason("Đi công tác").hasSideEffects(true).sideEffectsDescription("Buồn ngủ")
                .treatmentResponse("do_nhieu").locked(false).build();
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_UPSERT_PRE_VISIT_REPORT")
    class UpsertTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân lưu báo cáo, body snake_case được ánh xạ đúng")
        void upsert_patient_returnsOk() throws Exception {
            when(preVisitReportService.upsertReport(eq(20L), any())).thenReturn(response());

            mockMvc.perform(put(URL).with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.report_id").value(7))
                    .andExpect(jsonPath("$.data.follow_up_date").value("2027-01-15"))
                    .andExpect(jsonPath("$.data.non_adherence_reasons[1]").value("khac"))
                    .andExpect(jsonPath("$.data.locked").value(false));

            ArgumentCaptor<UpsertPreVisitReportRequest> sent = ArgumentCaptor.forClass(UpsertPreVisitReportRequest.class);
            verify(preVisitReportService).upsertReport(eq(20L), sent.capture());
            assertThat(sent.getValue().getNonAdherenceReasons()).containsExactly("quen_uong", "khac");
            assertThat(sent.getValue().getHasSideEffects()).isTrue();
            assertThat(sent.getValue().getQuestionForDoctor()).isEqualTo("Có cần giảm liều không?");
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ không được ghi báo cáo của bệnh nhân (403, mã 1003)")
        void upsert_doctor_forbidden() throws Exception {
            mockMvc.perform(put(URL).with(user(doctor()))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));
            verify(preVisitReportService, never()).upsertReport(any(), any());
        }

        @Test
        @DisplayName("[Unhappy Path] Báo cáo đã khoá trả 409, mã 1005")
        void upsert_locked_conflict() throws Exception {
            when(preVisitReportService.upsertReport(eq(20L), any()))
                    .thenThrow(new AppException(ErrorCode.PRE_VISIT_REPORT_LOCKED));

            mockMvc.perform(put(URL).with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));
        }

        @Test
        @DisplayName("[Unhappy Path] Chưa đăng nhập trả 401")
        void upsert_anonymous_unauthorized() throws Exception {
            mockMvc.perform(put(URL).contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("1002"));
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_PRE_VISIT_REPORT")
    class GetTests {

        @Test
        @DisplayName("[Happy Path] Bác sĩ và bệnh nhân đều đọc được báo cáo")
        void get_doctorAndPatient_ok() throws Exception {
            when(preVisitReportService.getReport(20L)).thenReturn(response());

            mockMvc.perform(get(URL).with(user(doctor())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.medication_adherence").value("dung_khong_deu"));
            mockMvc.perform(get(URL).with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.treatment_response").value("do_nhieu"));
        }

        @Test
        @DisplayName("[Unhappy Path] Chưa có báo cáo trả 404, mã 1004")
        void get_missing_notFound() throws Exception {
            when(preVisitReportService.getReport(20L))
                    .thenThrow(new AppException(ErrorCode.PRE_VISIT_REPORT_NOT_FOUND));

            mockMvc.perform(get(URL).with(user(patient())))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Unhappy Path] exam_id không phải số trả 400, mã 1001")
        void get_nonNumericExamId_badRequest() throws Exception {
            mockMvc.perform(get("/api/v1/exams/abc/pre-visit-report").with(user(doctor())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }
}
