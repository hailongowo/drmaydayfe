package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.features.medicalrecord.dto.MedicalRecordDetailResponse;
import com.example.drmayday.features.medicalrecord.dto.MedicalRecordResponse;
import com.example.drmayday.features.medicalrecord.service.MedicalRecordService;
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
import org.springframework.data.domain.PageImpl;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = MedicalRecordController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(MedicalRecordControllerTest.TestWebConfiguration.class)
class MedicalRecordControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @EnableMethodSecurity(prePostEnabled = true)
    @Import({MedicalRecordController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {

        @Bean
        SecurityFilterChain medicalRecordTestSecurityFilterChain(HttpSecurity http) throws Exception {
            return http
                    .csrf(csrf -> csrf.disable())
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                    .build();
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private MedicalRecordService medicalRecordService;

    private static UserPrincipal doctor() {
        return UserPrincipal.create(2L, "0900000002", "bac_si");
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_LIST_MEDICAL_RECORDS")
    class ListMedicalRecordsTests {

        @Test
        @DisplayName("[Happy Path] Danh sách hồ sơ luôn trả trường template_id kể cả khi null ở hồ sơ cố định")
        void listMedicalRecords_serializesTemplateIdEvenWhenNull() throws Exception {
            MedicalRecordResponse fixed = MedicalRecordResponse.builder()
                    .recordId(1L).patientId(9L).loaiBenhAn("CAP").templateId(null).trangThai("draft").build();
            MedicalRecordResponse dynamic = MedicalRecordResponse.builder()
                    .recordId(2L).patientId(9L).loaiBenhAn("MAN").templateId("TMPL_URT").trangThai("draft").build();
            when(medicalRecordService.listMedicalRecords(null, null, null, 1, 20))
                    .thenReturn(new PageImpl<>(List.of(fixed, dynamic)));

            mockMvc.perform(get("/api/v1/medical-records").with(user(doctor())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.content[0].template_id").value(nullValue()))
                    .andExpect(jsonPath("$.data.content[1].template_id").value("TMPL_URT"));
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_LIST_MEDICAL_RECORDS (bệnh nhân)")
    class ListOwnMedicalRecordsTests {

        @Test
        @DisplayName("[Alternate Path] Bệnh nhân được gọi danh sách hồ sơ, trả 200")
        void listMedicalRecords_patientAllowed() throws Exception {
            MedicalRecordResponse own = MedicalRecordResponse.builder()
                    .recordId(3L).patientId(9L).loaiBenhAn("MAN").trangThai("pending").build();
            when(medicalRecordService.listMedicalRecords(null, null, null, 1, 20))
                    .thenReturn(new PageImpl<>(List.of(own)));

            mockMvc.perform(get("/api/v1/medical-records").with(user(UserPrincipal.create(5L, 9L, "0900000009", "benh_nhan"))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content[0].patient_id").value(9));
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_MEDICAL_RECORD")
    class GetMedicalRecordTests {

        @Test
        @DisplayName("[Happy Path] Chi tiết hồ sơ trả trường template_id là null cho hồ sơ cố định")
        void getMedicalRecord_fixedRecord_serializesNullTemplateId() throws Exception {
            MedicalRecordResponse record = MedicalRecordResponse.builder()
                    .recordId(1L).patientId(9L).loaiBenhAn("CAP").templateId(null).trangThai("draft").build();
            when(medicalRecordService.getMedicalRecord("1"))
                    .thenReturn(MedicalRecordDetailResponse.builder().record(record).build());

            mockMvc.perform(get("/api/v1/medical-records/1").with(user(doctor())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.record_id").value(1))
                    .andExpect(jsonPath("$.data.template_id").value(nullValue()));
        }

        @Test
        @DisplayName("[Alternate Path] Chi tiết hồ sơ trả giá trị template_id cho hồ sơ form động")
        void getMedicalRecord_dynamicRecord_serializesTemplateId() throws Exception {
            MedicalRecordResponse record = MedicalRecordResponse.builder()
                    .recordId(2L).patientId(9L).loaiBenhAn("MAN").templateId("TMPL_URT").trangThai("draft").build();
            when(medicalRecordService.getMedicalRecord("2"))
                    .thenReturn(MedicalRecordDetailResponse.builder().record(record).build());

            mockMvc.perform(get("/api/v1/medical-records/2").with(user(doctor())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.template_id").value("TMPL_URT"));
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_DELETE_MEDICAL_RECORD")
    class DeleteMedicalRecordTests {

        @Test
        @DisplayName("[Happy Path] Xóa hồ sơ trả về 200 OK")
        void deleteMedicalRecord_authorizedDoctor_returnsOk() throws Exception {
            doNothing().when(medicalRecordService).deleteMedicalRecord("1");

            mockMvc.perform(delete("/api/v1/medical-records/1").with(user(doctor())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));

            verify(medicalRecordService).deleteMedicalRecord("1");
        }
    }
}
