package com.example.drmayday.features.form.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.features.form.dto.AnswerCountResponse;
import com.example.drmayday.features.form.dto.AnswerResponse;
import com.example.drmayday.features.form.dto.CreateFormRecordRequest;
import com.example.drmayday.features.form.dto.FormRecordResponse;
import com.example.drmayday.features.form.dto.UpsertAnswersRequest;
import com.example.drmayday.features.form.service.FormRecordService;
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
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.node.JsonNodeFactory;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Web layer of the three form record APIs. Roles and the real security chain are covered by FormRecordApiIntegrationTest. */
@WebMvcTest(
        controllers = FormRecordController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(FormRecordControllerTest.TestWebConfiguration.class)
class FormRecordControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @Import({FormRecordController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {
        @Bean
        SecurityFilterChain testSecurityFilterChain(HttpSecurity http) throws Exception {
            return http.csrf(csrf -> csrf.disable())
                    .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                    .build();
        }
    }

    private static final String BASE = "/api/v1/medical_records";

    @Autowired MockMvc mockMvc;
    @MockitoBean FormRecordService service;

    @Nested
    @DisplayName("MEDICAL_RECORDS_CREATE_FORM_RECORD")
    class CreateFormRecord {

        @Test
        @DisplayName("[Happy Path] Yêu cầu hợp lệ trả 201 với mã 1000 và các trường snake_case luôn có mặt")
        void created() throws Exception {
            when(service.createFormRecord(any(CreateFormRecordRequest.class))).thenReturn(
                    new FormRecordResponse(5L, 9L, "CAP", "T1", null, 100L, "pending", null, null));

            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"template_id\":\"T1\",\"loai_benh_an\":\"CAP\",\"patient_id\":9}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.medical_record_id").value(5))
                    .andExpect(jsonPath("$.data.status").value("pending"))
                    .andExpect(jsonPath("$.data.assigned_doctor_id").value((Object) null))
                    .andExpect(jsonPath("$.data.instructions").value((Object) null));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu loai_benh_an bị 400 và không gọi service")
        void missingFields() throws Exception {
            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content("{\"template_id\":\"T1\"}"))
                    .andExpect(status().isBadRequest());
            verify(service, never()).createFormRecord(any());
        }

        @Test
        @DisplayName("[Alternate Path] Không gửi template_id (hồ sơ mạn chưa có mẫu) vẫn được chuyển cho service và trả 201")
        void withoutTemplate() throws Exception {
            when(service.createFormRecord(any(CreateFormRecordRequest.class))).thenReturn(
                    new FormRecordResponse(6L, 9L, "MAN", null, null, 100L, "pending", null, null));

            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content("{\"loai_benh_an\":\"MAN\"}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.template_id").value((Object) null));
        }

        @Test
        @DisplayName("[Unhappy Path] answers có phần tử null hoặc thiếu question_id bị 400 mã 1001")
        void badAnswerItems() throws Exception {
            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"template_id\":\"T1\",\"loai_benh_an\":\"CAP\",\"answers\":[null]}"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("1001"));
            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"template_id\":\"T1\",\"loai_benh_an\":\"CAP\",\"answers\":[{\"answer_text\":\"x\"}]}"))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Lỗi nghiệp vụ của service được đổi thành đúng mã HTTP và thông báo cụ thể")
        void serviceError() throws Exception {
            when(service.createFormRecord(any())).thenThrow(new AppException(ErrorCode.TEMPLATE_INACTIVE));
            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"template_id\":\"T1\",\"loai_benh_an\":\"CAP\",\"patient_id\":9}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_UPSERT_ANSWERS")
    class UpsertAnswers {

        @Test
        @DisplayName("[Happy Path] Yêu cầu hợp lệ trả 200 với count")
        void ok() throws Exception {
            when(service.upsertAnswers(eq("5"), any(UpsertAnswersRequest.class))).thenReturn(new AnswerCountResponse(1));
            mockMvc.perform(put(BASE + "/5/answers").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"answers\":[{\"question_id\":\"q\",\"answer_text\":\"x\"}]}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.count").value(1));
        }

        @Test
        @DisplayName("[Unhappy Path] answers thiếu, null, rỗng hoặc hơn 200 phần tử bị 400")
        void limits() throws Exception {
            for (String body : List.of("{}", "{\"answers\":null}", "{\"answers\":[]}")) {
                mockMvc.perform(put(BASE + "/5/answers").contentType(MediaType.APPLICATION_JSON).content(body))
                        .andExpect(status().isBadRequest());
            }
            StringBuilder many = new StringBuilder("{\"answers\":[");
            for (int i = 0; i < 201; i++) {
                many.append(i == 0 ? "" : ",").append("{\"question_id\":\"q").append(i).append("\"}");
            }
            mockMvc.perform(put(BASE + "/5/answers").contentType(MediaType.APPLICATION_JSON).content(many.append("]}").toString()))
                    .andExpect(status().isBadRequest());
            verify(service, never()).upsertAnswers(any(), any());
        }

        @Test
        @DisplayName("[Alternate Path] Giá trị answer_value giữ nguyên kiểu JSON khi chuyển cho service")
        void rawJsonPassedThrough() throws Exception {
            when(service.upsertAnswers(any(), any())).thenReturn(new AnswerCountResponse(1));
            mockMvc.perform(put(BASE + "/5/answers").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"answers\":[{\"question_id\":\"q\",\"answer_value\":[\"A\",\"B\"]}]}"))
                    .andExpect(status().isOk());
            var captor = org.mockito.ArgumentCaptor.forClass(UpsertAnswersRequest.class);
            verify(service).upsertAnswers(eq("5"), captor.capture());
            org.junit.jupiter.api.Assertions.assertEquals(
                    JsonNodeFactory.instance.arrayNode().add("A").add("B"), captor.getValue().answers().get(0).answerValue());
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_ANSWERS")
    class GetAnswers {

        @Test
        @DisplayName("[Happy Path] Trả 200 với mảng câu trả lời")
        void ok() throws Exception {
            when(service.getAnswers("5")).thenReturn(List.of(
                    new AnswerResponse(1L, 5L, "q", null, "x", null, 100L, null, null)));
            mockMvc.perform(get(BASE + "/5/answers"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[0].question_id").value("q"))
                    .andExpect(jsonPath("$.data[0].answered_by").value(100));
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ không có trả 404 mã 1004")
        void notFound() throws Exception {
            when(service.getAnswers("9")).thenThrow(new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
            mockMvc.perform(get(BASE + "/9/answers"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }
    }
}
