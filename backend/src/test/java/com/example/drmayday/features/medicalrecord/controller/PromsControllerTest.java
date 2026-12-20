package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.features.medicalrecord.dto.PromsResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPromsRequest;
import com.example.drmayday.features.medicalrecord.service.PromsService;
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

import java.math.BigDecimal;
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
        controllers = PromsController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(PromsControllerTest.TestWebConfiguration.class)
class PromsControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @EnableMethodSecurity(prePostEnabled = true)
    @Import({PromsController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {

        @Bean
        SecurityFilterChain promsTestSecurityFilterChain(HttpSecurity http) throws Exception {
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
    private PromsService promsService;

    private static UserPrincipal doctor() {
        return UserPrincipal.create(2L, "0900000002", "bac_si");
    }

    private static UserPrincipal nurse() {
        return UserPrincipal.create(3L, "0900000003", "dieu_duong");
    }

    private static UserPrincipal patient() {
        return UserPrincipal.create(9L, "0912345678", "benh_nhan");
    }

    @Nested
    @DisplayName("CHRONIC_UPSERT_PROMS")
    class UpsertTests {

        @Test
        @DisplayName("[Happy Path] Bác sĩ cập nhật kết quả PROMs thành công")
        void upsertProms_doctor_returnsOk() throws Exception {
            UpsertPromsRequest req = UpsertPromsRequest.builder()
                    .examId(20L)
                    .uctScore(13)
                    .dlqiScore(6)
                    .cuQ2olScore(new BigDecimal("42.50"))
                    .build();

            PromsResponse res = PromsResponse.builder()
                    .promsId(88L)
                    .examId(20L)
                    .recordId(5L)
                    .recordType("MAN")
                    .uctScore(13)
                    .dlqiScore(6)
                    .cuQ2olScore(new BigDecimal("42.50"))
                    .updatedAt(OffsetDateTime.parse("2026-12-18T09:00:00Z"))
                    .build();
            when(promsService.upsertProms(any())).thenReturn(res);

            mockMvc.perform(put("/api/v1/proms")
                            .with(user(doctor()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(req)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.proms_id").value(88))
                    .andExpect(jsonPath("$.data.uct_score").value(13))
                    .andExpect(jsonPath("$.data.dlqi_score").value(6));
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân và điều dưỡng bị chặn 403 khi ghi kết quả PROMs")
        void upsertProms_patientOrNurse_returnsForbidden() throws Exception {
            mockMvc.perform(put("/api/v1/proms")
                            .with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":20}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            mockMvc.perform(put("/api/v1/proms")
                            .with(user(nurse()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"exam_id\":20}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            verify(promsService, never()).upsertProms(any());
        }
    }

    @Nested
    @DisplayName("CHRONIC_GET_PROMS")
    class GetTests {

        @Test
        @DisplayName("[Happy Path] Điều dưỡng và bệnh nhân đọc kết quả PROMs thành công")
        void getProms_nurseAndPatient_returnsOk() throws Exception {
            when(promsService.getProms(20L)).thenReturn(PromsResponse.builder()
                    .promsId(88L)
                    .examId(20L)
                    .recordType("MAN")
                    .uctScore(14)
                    .build());

            mockMvc.perform(get("/api/v1/proms").param("exam_id", "20").with(user(nurse())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.uct_score").value(14));

            mockMvc.perform(get("/api/v1/proms").param("exam_id", "20").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.proms_id").value(88));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu exam_id trả về 400 mã 1001")
        void getProms_missingExamId_returns400() throws Exception {
            when(promsService.getProms(null))
                    .thenThrow(new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số bắt buộc: exam_id"));

            mockMvc.perform(get("/api/v1/proms").with(user(doctor())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }
}
