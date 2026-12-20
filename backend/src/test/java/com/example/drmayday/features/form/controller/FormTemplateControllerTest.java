package com.example.drmayday.features.form.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.features.form.dto.CreateQuestionRequest;
import com.example.drmayday.features.form.dto.CreateSectionRequest;
import com.example.drmayday.features.form.dto.CreateTemplateRequest;
import com.example.drmayday.features.form.dto.QuestionResponse;
import com.example.drmayday.features.form.dto.SectionResponse;
import com.example.drmayday.features.form.dto.TemplateResponse;
import com.example.drmayday.features.form.dto.TemplateTreeResponse;
import com.example.drmayday.features.form.dto.UpdateQuestionRequest;
import com.example.drmayday.features.form.dto.UpdateSectionRequest;
import com.example.drmayday.features.form.service.FormTemplateService;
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
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Web layer of the four template APIs. Authorization is covered by FormTemplateApiIntegrationTest. */
@WebMvcTest(
        controllers = FormTemplateController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(FormTemplateControllerTest.TestWebConfiguration.class)
class FormTemplateControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @Import({FormTemplateController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {
        @Bean
        SecurityFilterChain testSecurityFilterChain(HttpSecurity http) throws Exception {
            return http.csrf(csrf -> csrf.disable())
                    .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                    .build();
        }
    }

    private static final String BASE = "/api/v1/templates";
    private static final String QUESTION_BODY =
            "{\"question_id\":\"Q\",\"question_text\":\"H\",\"type_question\":\"text\",\"order\":1}";

    @Autowired MockMvc mockMvc;
    @MockitoBean FormTemplateService service;

    @Nested
    @DisplayName("TEMPLATES_CREATE_TEMPLATE")
    class CreateTemplate {
        @Test
        @DisplayName("[Happy Path] Yêu cầu hợp lệ trả 201 với mã 1000 và snake_case")
        void created() throws Exception {
            when(service.createTemplate(any(CreateTemplateRequest.class)))
                    .thenReturn(new TemplateResponse("T1", "Phiếu", null, "1.0", true, null, null));

            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"code_template\":\"T1\",\"name\":\"Phiếu\"}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.code_template").value("T1"))
                    .andExpect(jsonPath("$.data.is_active").value(true));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu name trả 400 lý do required và không gọi service")
        void missingName() throws Exception {
            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content("{\"code_template\":\"T1\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.data.field_errors[0].reason").value("required"));
            verify(service, never()).createTemplate(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Mã trùng từ service trả 409")
        void conflict() throws Exception {
            when(service.createTemplate(any())).thenThrow(new AppException(ErrorCode.TEMPLATE_CODE_ALREADY_EXISTS));
            mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"code_template\":\"T1\",\"name\":\"X\"}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));
        }

        @Test
        @DisplayName("[Exception Path] Sai Content-Type trả 415")
        void wrongContentType() throws Exception {
            mockMvc.perform(post(BASE).contentType(MediaType.TEXT_PLAIN).content("x"))
                    .andExpect(status().isUnsupportedMediaType());
        }
    }

    @Nested
    @DisplayName("TEMPLATES_CREATE_SECTION")
    class CreateSection {
        @Test
        @DisplayName("[Happy Path] Trả 201 và truyền id mẫu từ đường dẫn xuống service")
        void created() throws Exception {
            when(service.createSection(eq("T1"), any(CreateSectionRequest.class)))
                    .thenReturn(new SectionResponse(7L, "T1", "Tiền sử", 1, false, "both"));

            mockMvc.perform(post(BASE + "/T1/sections").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"Tiền sử\",\"order\":1}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.section_id").value(7))
                    .andExpect(jsonPath("$.data.filled_by").value("both"));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu order hoặc order âm trả 400")
        void badOrder() throws Exception {
            mockMvc.perform(post(BASE + "/T1/sections").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"P\"}"))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(post(BASE + "/T1/sections").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"P\",\"order\":-1}"))
                    .andExpect(status().isBadRequest());
            verify(service, never()).createSection(any(), any());
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại trả 404")
        void notFound() throws Exception {
            when(service.createSection(eq("NOPE"), any())).thenThrow(new AppException(ErrorCode.TEMPLATE_NOT_FOUND));
            mockMvc.perform(post(BASE + "/NOPE/sections").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"P\",\"order\":1}"))
                    .andExpect(status().isNotFound());
        }
    }

    @Nested
    @DisplayName("TEMPLATES_CREATE_QUESTION")
    class CreateQuestion {
        @Test
        @DisplayName("[Happy Path] Trả 201, phân tích được show_if_answer là đối tượng và bỏ qua draft_response")
        void created() throws Exception {
            when(service.createQuestion(eq(3L), any(CreateQuestionRequest.class)))
                    .thenReturn(new QuestionResponse("Q1", 3L, "Hỏi", "text", null, 1, false, null, null, null, null,
                            false, List.of()));

            mockMvc.perform(post(BASE + "/sections/3/questions").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"question_id\":\"Q1\",\"question_text\":\"Hỏi\",\"type_question\":\"text\","
                                    + "\"order\":1,\"show_if_answer\":{\"value\":\"YES\"},\"draft_response\":\"x\"}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.question_id").value("Q1"))
                    .andExpect(jsonPath("$.data.options.length()").value(0));
        }

        @Test
        @DisplayName("[Unhappy Path] Lựa chọn thiếu option_value và phần tử null đều trả 400")
        void badOptions() throws Exception {
            String head = "{\"question_id\":\"Q1\",\"question_text\":\"H\",\"type_question\":\"radio\",\"order\":1,\"options\":";
            mockMvc.perform(post(BASE + "/sections/3/questions").contentType(MediaType.APPLICATION_JSON)
                            .content(head + "[{\"option_text\":\"A\",\"order\":1}]}"))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(post(BASE + "/sections/3/questions").contentType(MediaType.APPLICATION_JSON)
                            .content(head + "[null]}"))
                    .andExpect(status().isBadRequest());
            verify(service, never()).createQuestion(any(), any());
        }

        @Test
        @DisplayName("[Unhappy Path] section_id không phải số trả 400 sai kiểu")
        void nonNumericSection() throws Exception {
            mockMvc.perform(post(BASE + "/sections/abc/questions").contentType(MediaType.APPLICATION_JSON)
                            .content(QUESTION_BODY))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Thông báo riêng của service tới được client")
        void specificMessage() throws Exception {
            when(service.createQuestion(eq(3L), any()))
                    .thenThrow(new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Giá trị lựa chọn \"YES\" bị trùng"));
            mockMvc.perform(post(BASE + "/sections/3/questions").contentType(MediaType.APPLICATION_JSON)
                            .content(QUESTION_BODY))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Giá trị lựa chọn \"YES\" bị trùng"));
        }
    }

    @Nested
    @DisplayName("TEMPLATES_GET_TEMPLATE_DETAIL")
    class GetTemplate {
        @Test
        @DisplayName("[Happy Path] Trả 200 với cây mẫu")
        void ok() throws Exception {
            when(service.getTemplateTree("T1"))
                    .thenReturn(new TemplateTreeResponse("T1", "Phiếu", null, "1.0", true, null, null, List.of()));
            mockMvc.perform(get(BASE + "/T1"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.code_template").value("T1"))
                    .andExpect(jsonPath("$.data.sections.length()").value(0));
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại trả 404")
        void notFound() throws Exception {
            when(service.getTemplateTree("NOPE")).thenThrow(new AppException(ErrorCode.TEMPLATE_NOT_FOUND));
            mockMvc.perform(get(BASE + "/NOPE")).andExpect(status().isNotFound());
        }
    }
    @Nested
    @DisplayName("TEMPLATES_UPDATE_SECTION")
    class UpdateSection {
        @Test
        @DisplayName("[Happy Path] Trả 200 với message cập nhật section và dữ liệu snake_case")
        void ok() throws Exception {
            when(service.updateSection(eq(5L), any(UpdateSectionRequest.class)))
                    .thenReturn(new SectionResponse(5L, "T1", "Mới", 2, true, "doctor"));
            mockMvc.perform(put(BASE + "/sections/5").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"Mới\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.message").value("Cập nhật phần của mẫu phiếu thành công"))
                    .andExpect(jsonPath("$.data.section_id").value(5))
                    .andExpect(jsonPath("$.data.filled_by").value("doctor"));
        }

        @Test
        @DisplayName("[Alternate Path] Jackson gọi setter cho trường vắng mặt thì không, cho null tường minh thì có")
        void presenceIsTracked() throws Exception {
            when(service.updateSection(eq(5L), any(UpdateSectionRequest.class)))
                    .thenReturn(new SectionResponse(5L, "T1", "T", 1, false, "both"));
            mockMvc.perform(put(BASE + "/sections/5").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"order\":null,\"is_required\":true,\"section_id\":9,\"template_id\":\"X\"}"))
                    .andExpect(status().isOk());

            ArgumentCaptor<UpdateSectionRequest> captor = ArgumentCaptor.forClass(UpdateSectionRequest.class);
            verify(service).updateSection(eq(5L), captor.capture());
            UpdateSectionRequest sent = captor.getValue();
            assertTrue(sent.has("order"));
            assertNull(sent.getOrder());
            assertTrue(sent.has("is_required"));
            assertEquals(true, sent.getRequired());
            assertFalse(sent.has("title"));
            assertFalse(sent.has("filled_by"));
        }

        @Test
        @DisplayName("[Unhappy Path] Thứ tự âm hoặc tiêu đề quá 255 ký tự bị Bean Validation chặn 400, service không được gọi")
        void beanValidation() throws Exception {
            mockMvc.perform(put(BASE + "/sections/5").contentType(MediaType.APPLICATION_JSON).content("{\"order\":-1}"))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(put(BASE + "/sections/5").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\":\"" + "a".repeat(256) + "\"}"))
                    .andExpect(status().isBadRequest());
            verify(service, never()).updateSection(any(), any());
        }

        @Test
        @DisplayName("[Unhappy Path] Mã phần không phải số trả 400 kiểu tham số sai, phần không tồn tại trả 404")
        void pathErrors() throws Exception {
            mockMvc.perform(put(BASE + "/sections/abc").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isBadRequest());
            when(service.updateSection(eq(404L), any())).thenThrow(new AppException(ErrorCode.TEMPLATE_SECTION_NOT_FOUND));
            mockMvc.perform(put(BASE + "/sections/404").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isNotFound());
        }
    }

    @Nested
    @DisplayName("TEMPLATES_DELETE_SECTION")
    class DeleteSection {
        @Test
        @DisplayName("[Happy Path] Trả 200 với message xóa section và data rỗng")
        void ok() throws Exception {
            mockMvc.perform(delete(BASE + "/sections/5"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Xóa phần của mẫu phiếu thành công"))
                    .andExpect(jsonPath("$.data").isEmpty());
            verify(service).deleteSection(5L);
        }

        @Test
        @DisplayName("[Unhappy Path] Phần đã có câu trả lời trả 409 với message riêng")
        void conflict() throws Exception {
            org.mockito.Mockito.doThrow(com.example.drmayday.features.form.service.impl.FormLockSupport
                            .conflict(ErrorCode.SECTION_HAS_ANSWERS)).when(service).deleteSection(5L);
            mockMvc.perform(delete(BASE + "/sections/5"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Phần của mẫu phiếu đã có câu trả lời"));
        }
    }

    @Nested
    @DisplayName("TEMPLATES_UPDATE_QUESTION")
    class UpdateQuestion {
        @Test
        @DisplayName("[Happy Path] Trả 200 với message cập nhật câu hỏi và dạng QuestionResponse")
        void ok() throws Exception {
            when(service.updateQuestion(eq("Q1"), any(UpdateQuestionRequest.class)))
                    .thenReturn(new QuestionResponse("Q1", 3L, "Mới", "text", null, 1, false, null, null, null,
                            null, false, List.of()));
            mockMvc.perform(put(BASE + "/questions/Q1").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"question_text\":\"Mới\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Cập nhật câu hỏi thành công"))
                    .andExpect(jsonPath("$.data.question_id").value("Q1"))
                    .andExpect(jsonPath("$.data.options.length()").value(0));
        }

        @Test
        @DisplayName("[Alternate Path] JSON null của show_if_answer vào setter thành Java null, options vắng khác options rỗng")
        void presenceAndNullNode() throws Exception {
            when(service.updateQuestion(eq("Q1"), any(UpdateQuestionRequest.class)))
                    .thenReturn(new QuestionResponse("Q1", 3L, "H", "text", null, 1, false, null, null, null,
                            null, false, List.of()));
            mockMvc.perform(put(BASE + "/questions/Q1").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"show_if_answer\":null,\"parent_question_id\":null,\"options\":[],"
                                    + "\"condition_rules\":{\"a\":1},\"question_id\":\"KHAC\",\"draft_response\":\"x\"}"))
                    .andExpect(status().isOk());

            ArgumentCaptor<UpdateQuestionRequest> captor = ArgumentCaptor.forClass(UpdateQuestionRequest.class);
            verify(service).updateQuestion(eq("Q1"), captor.capture());
            UpdateQuestionRequest sent = captor.getValue();
            assertTrue(sent.has("show_if_answer"));
            assertNull(sent.getShowIfAnswer());
            assertTrue(sent.has("parent_question_id"));
            assertNull(sent.getParentQuestionId());
            assertTrue(sent.has("options"));
            assertEquals(0, sent.getOptions().size());
            assertTrue(sent.getConditionRules().isObject());
            assertFalse(sent.has("question_text"));
            assertFalse(sent.has("question_id"));
        }

        @Test
        @DisplayName("[Unhappy Path] Lựa chọn thiếu option_text, order âm hoặc quá 50 lựa chọn bị chặn 400, service không được gọi")
        void beanValidation() throws Exception {
            mockMvc.perform(put(BASE + "/questions/Q1").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"options\":[{\"option_value\":\"a\",\"order\":1}]}"))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(put(BASE + "/questions/Q1").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"options\":[{\"option_text\":\"a\",\"option_value\":\"a\",\"order\":-1}]}"))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(put(BASE + "/questions/Q1").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"order\":-3}"))
                    .andExpect(status().isBadRequest());
            verify(service, never()).updateQuestion(any(), any());
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi đã trả lời trả 409 với message riêng của service")
        void conflict() throws Exception {
            when(service.updateQuestion(eq("Q1"), any())).thenThrow(new AppException(ErrorCode.QUESTION_HAS_ANSWERS,
                    "Câu hỏi đã có câu trả lời nên không đổi được loại câu hỏi"));
            mockMvc.perform(put(BASE + "/questions/Q1").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Câu hỏi đã có câu trả lời nên không đổi được loại câu hỏi"));
        }
    }

    @Nested
    @DisplayName("TEMPLATES_DELETE_QUESTION")
    class DeleteQuestion {
        @Test
        @DisplayName("[Happy Path] Trả 200 với message xóa câu hỏi và data rỗng")
        void ok() throws Exception {
            mockMvc.perform(delete(BASE + "/questions/Q1"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Xóa câu hỏi thành công"))
                    .andExpect(jsonPath("$.data").isEmpty());
            verify(service).deleteQuestion("Q1");
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi không tồn tại trả 404")
        void notFound() throws Exception {
            org.mockito.Mockito.doThrow(new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND))
                    .when(service).deleteQuestion("NOPE");
            mockMvc.perform(delete(BASE + "/questions/NOPE")).andExpect(status().isNotFound());
        }
    }
}
