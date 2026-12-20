package com.example.drmayday.features.doctorpatient.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientCurrentRecordResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientDetailResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientPageResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientSummaryResponse;
import com.example.drmayday.features.doctorpatient.service.DoctorPatientService;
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
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = DoctorPatientController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(DoctorPatientControllerTest.TestWebConfiguration.class)
class DoctorPatientControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @EnableMethodSecurity(prePostEnabled = true)
    @Import({DoctorPatientController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {

        @Bean
        SecurityFilterChain doctorPatientTestSecurityFilterChain(HttpSecurity http) throws Exception {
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

    @MockitoBean
    private DoctorPatientService doctorPatientService;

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
    @DisplayName("DOCPAT_SEARCH_PATIENTS")
    class SearchPatientsTests {

        @Test
        @DisplayName("[Happy Path] Bác sĩ tìm bệnh nhân theo q trả về danh sách gọn có phân trang")
        void searchPatients_doctor_returnsPagedList() throws Exception {
            DoctorPatientPageResponse page = new DoctorPatientPageResponse(
                    List.of(new DoctorPatientSummaryResponse(9L, "Nguyễn Thị Mai", "0912345678", 1992, "Nu")),
                    1, 20, 1L, 1);
            when(doctorPatientService.searchPatients("Mai", 1, 20)).thenReturn(page);

            mockMvc.perform(get("/api/v1/doctor/patients/search")
                            .param("q", "Mai")
                            .with(user(doctor())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.items[0].patient_id").value(9))
                    .andExpect(jsonPath("$.data.items[0].full_name").value("Nguyễn Thị Mai"))
                    .andExpect(jsonPath("$.data.items[0].phone").value("0912345678"))
                    .andExpect(jsonPath("$.data.items[0].year_of_birth").value(1992))
                    .andExpect(jsonPath("$.data.items[0].gender").value("Nu"))
                    .andExpect(jsonPath("$.data.page").value(1))
                    .andExpect(jsonPath("$.data.page_size").value(20));
        }

        @Test
        @DisplayName("[Alternate Path] Điều dưỡng cũng được phép tìm bệnh nhân")
        void searchPatients_nurse_isAllowed() throws Exception {
            when(doctorPatientService.searchPatients("0912", 1, 20))
                    .thenReturn(new DoctorPatientPageResponse(List.of(), 1, 20, 0L, 0));

            mockMvc.perform(get("/api/v1/doctor/patients/search")
                            .param("q", "0912")
                            .with(user(nurse())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.items").isArray());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân gọi API tìm kiếm bị chặn với 403")
        void searchPatients_patientForbidden_returns403() throws Exception {
            mockMvc.perform(get("/api/v1/doctor/patients/search")
                            .param("q", "Mai")
                            .with(user(patient())))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            verify(doctorPatientService, never()).searchPatients(anyString(), anyInt(), anyInt());
        }

        @Test
        @DisplayName("[Unhappy Path] Chưa đăng nhập trả về 401")
        void searchPatients_unauthenticated_returns401() throws Exception {
            mockMvc.perform(get("/api/v1/doctor/patients/search").param("q", "Mai"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("1002"));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu q trả về 400 mã 1001")
        void searchPatients_missingQ_returns400() throws Exception {
            when(doctorPatientService.searchPatients(null, 1, 20))
                    .thenThrow(new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số tìm kiếm q"));

            mockMvc.perform(get("/api/v1/doctor/patients/search").with(user(doctor())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }

    @Nested
    @DisplayName("DOCPAT_GET_PATIENT")
    class GetPatientDetailTests {

        @Test
        @DisplayName("[Happy Path] Bác sĩ xem chi tiết bệnh nhân kèm ngày sinh, mã HIS, avatar và hồ sơ hiện tại")
        void getPatientDetail_doctor_returnsDetailDtoWithCurrentRecordAndNoAccountData() throws Exception {
            DoctorPatientCurrentRecordResponse currentRecord = new DoctorPatientCurrentRecordResponse(
                    55L, "MAN", "active",
                    OffsetDateTime.parse("2026-10-01T08:30:00Z"),
                    LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 15),
                    "Mày đay mạn tính", "CSU", "CSU Type I",
                    new DoctorPatientCurrentRecordResponse.LatestExamSummary(
                            101L, 2, LocalDate.of(2026, 10, 8), "completed", "Tiến triển tốt", 24),
                    new DoctorPatientCurrentRecordResponse.LatestUas7Summary(
                            101L, OffsetDateTime.parse("2026-10-08T09:00:00Z"), 28, 14, 20, 14),
                    new DoctorPatientCurrentRecordResponse.LatestUctSummary(
                            101L, OffsetDateTime.parse("2026-10-08T09:05:00Z"), 13, 14, 5));

            DoctorPatientDetailResponse detail = new DoctorPatientDetailResponse(
                    9L, "Nguyễn Thị Mai", LocalDate.of(1992, 5, 14), 1992, "Nu", "0912345678",
                    "HIS-999", "https://cdn.example/avatar.png",
                    "Hà Nội", "Phường Bách Khoa", "Số 10",
                    "Can bo cong chuc", "Kinh", "BHYT-123", LocalDate.of(2030, 12, 31),
                    "Nguyễn Văn B, Hà Nội", "0988888888",
                    currentRecord);
            when(doctorPatientService.getPatientDetail(9L)).thenReturn(detail);

            mockMvc.perform(get("/api/v1/doctor/patients/9").with(user(doctor())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.patient_id").value(9))
                    .andExpect(jsonPath("$.data.full_name").value("Nguyễn Thị Mai"))
                    .andExpect(jsonPath("$.data.date_of_birth").value("1992-05-14"))
                    .andExpect(jsonPath("$.data.his_code").value("HIS-999"))
                    .andExpect(jsonPath("$.data.avatar_url").value("https://cdn.example/avatar.png"))
                    .andExpect(jsonPath("$.data.health_insurance_number").value("BHYT-123"))
                    .andExpect(jsonPath("$.data.current_record.record_id").value(55))
                    .andExpect(jsonPath("$.data.current_record.record_type").value("MAN"))
                    .andExpect(jsonPath("$.data.current_record.primary_diagnosis").value("CSU"))
                    .andExpect(jsonPath("$.data.current_record.latest_exam.exam_id").value(101))
                    .andExpect(jsonPath("$.data.current_record.latest_exam.status").value("completed"))
                    .andExpect(jsonPath("$.data.current_record.latest_uas7.latest_score").value(14))
                    .andExpect(jsonPath("$.data.current_record.latest_uct.uct_score").value(13))
                    .andExpect(jsonPath("$.data.username").doesNotExist())
                    .andExpect(jsonPath("$.data.is_active").doesNotExist())
                    .andExpect(jsonPath("$.data.role").doesNotExist())
                    .andExpect(jsonPath("$.data.medical_records").doesNotExist());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân gọi API chi tiết bệnh nhân bị chặn với 403")
        void getPatientDetail_patientForbidden_returns403() throws Exception {
            mockMvc.perform(get("/api/v1/doctor/patients/9").with(user(patient())))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            verify(doctorPatientService, never()).getPatientDetail(anyLong());
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy bệnh nhân trả về 404 mã 1004")
        void getPatientDetail_notFound_returns404() throws Exception {
            when(doctorPatientService.getPatientDetail(999L))
                    .thenThrow(new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND));

            mockMvc.perform(get("/api/v1/doctor/patients/999").with(user(nurse())))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }
    }
}
