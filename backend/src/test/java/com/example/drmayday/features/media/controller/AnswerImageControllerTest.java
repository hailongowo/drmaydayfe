package com.example.drmayday.features.media.controller;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.features.media.dto.AnswerImageItemResponse;
import com.example.drmayday.features.media.dto.AnswerImageResponse;
import com.example.drmayday.features.media.dto.CreateAnswerImageRequest;
import com.example.drmayday.features.media.service.AnswerImageService;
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

import java.time.OffsetDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = AnswerImageController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(AnswerImageControllerTest.TestWebConfiguration.class)
class AnswerImageControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @EnableMethodSecurity(prePostEnabled = true)
    @Import({AnswerImageController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {

        @Bean
        SecurityFilterChain answerImageTestSecurityFilterChain(HttpSecurity http) throws Exception {
            return http
                    .csrf(csrf -> csrf.disable())
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                    .build();
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AnswerImageService answerImageService;

    private static UserPrincipal patient() {
        return UserPrincipal.create(42L, "0912345678", "benh_nhan");
    }

    private static UserPrincipal nurse() {
        return UserPrincipal.create(7L, "0900000007", "dieu_duong");
    }

    @Nested
    @DisplayName("MEDIA_CREATE_ANSWER_IMAGE")
    class CreateAnswerImageTests {

        @Test
        @DisplayName("[Happy Path] Gắn ảnh câu trả lời hợp lệ trả 201 Created")
        void createAnswerImage_validRequest_returnsCreated() throws Exception {
            AnswerImageResponse response = AnswerImageResponse.builder()
                    .answerImageId(10L)
                    .answerId(200L)
                    .attachmentId(300L)
                    .optionValue("YES")
                    .fileUrl("https://signed.example/img.png")
                    .createdAt(OffsetDateTime.parse("2026-12-14T10:00:00Z"))
                    .build();
            when(answerImageService.createAnswerImage(any(CreateAnswerImageRequest.class))).thenReturn(response);

            mockMvc.perform(post("/api/v1/answer-images")
                            .with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"answer_id":200,"attachment_id":300,"option_value":"YES"}
                                    """))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.answer_image_id").value(10))
                    .andExpect(jsonPath("$.data.answer_id").value(200))
                    .andExpect(jsonPath("$.data.attachment_id").value(300))
                    .andExpect(jsonPath("$.data.option_value").value("YES"))
                    .andExpect(jsonPath("$.data.file_url").value("https://signed.example/img.png"));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu answer_id hoặc attachment_id trả 400 không gọi service")
        void createAnswerImage_missingRequiredFields_returnsBadRequest() throws Exception {
            mockMvc.perform(post("/api/v1/answer-images")
                            .with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"answer_id\":200}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            verify(answerImageService, never()).createAnswerImage(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Trùng ảnh trả 409 CONFLICT")
        void createAnswerImage_duplicate_returnsConflict() throws Exception {
            when(answerImageService.createAnswerImage(any()))
                    .thenThrow(new AppException(ErrorCode.ANSWER_IMAGE_ALREADY_EXISTS));

            mockMvc.perform(post("/api/v1/answer-images")
                            .with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"answer_id\":200,\"attachment_id\":300}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));
        }

        @Test
        @DisplayName("[Unhappy Path] Vai trò điều dưỡng bị từ chối quyền với 403")
        void createAnswerImage_nurseForbidden_returnsForbidden() throws Exception {
            mockMvc.perform(post("/api/v1/answer-images")
                            .with(user(nurse()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"answer_id\":200,\"attachment_id\":300}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            verify(answerImageService, never()).createAnswerImage(any());
        }
    }

    @Nested
    @DisplayName("MEDIA_DELETE_ANSWER_IMAGE")
    class DeleteAnswerImageTests {

        @Test
        @DisplayName("[Happy Path] Gỡ ảnh câu trả lời trả 200 OK")
        void deleteAnswerImage_validId_returnsOk() throws Exception {
            doNothing().when(answerImageService).deleteAnswerImage(10L);

            mockMvc.perform(delete("/api/v1/answer-images/10").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));

            verify(answerImageService).deleteAnswerImage(10L);
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy ảnh câu trả lời trả 404")
        void deleteAnswerImage_notFound_returnsNotFound() throws Exception {
            doThrow(new AppException(ErrorCode.ANSWER_IMAGE_NOT_FOUND))
                    .when(answerImageService).deleteAnswerImage(999L);

            mockMvc.perform(delete("/api/v1/answer-images/999").with(user(patient())))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }
    }

    @Nested
    @DisplayName("MEDIA_GET_ANSWER_IMAGES")
    class GetAnswerImagesTests {

        @Test
        @DisplayName("[Happy Path] Lấy danh sách ảnh câu trả lời trả 200 với attachment detail")
        void getAnswerImages_validId_returnsItems() throws Exception {
            AnswerImageItemResponse item = AnswerImageItemResponse.builder()
                    .id(10L)
                    .optionValue("YES")
                    .attachment(AnswerImageItemResponse.AttachmentDetail.builder()
                            .attachmentId(300L)
                            .fileUrl("https://signed.example/img.png")
                            .fileName("img.png")
                            .build())
                    .build();
            when(answerImageService.getAnswerImages(200L)).thenReturn(List.of(item));

            mockMvc.perform(get("/api/v1/answer-images/200").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data[0].id").value(10))
                    .andExpect(jsonPath("$.data[0].option_value").value("YES"))
                    .andExpect(jsonPath("$.data[0].attachment.attachment_id").value(300))
                    .andExpect(jsonPath("$.data[0].attachment.file_url").value("https://signed.example/img.png"))
                    .andExpect(jsonPath("$.data[0].attachment.file_name").value("img.png"));
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy answer_id trả 404 mã 1004")
        void getAnswerImages_notFound_returnsNotFound() throws Exception {
            when(answerImageService.getAnswerImages(999L))
                    .thenThrow(new AppException(ErrorCode.ANSWER_NOT_FOUND));

            mockMvc.perform(get("/api/v1/answer-images/999").with(user(patient())))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Unhappy Path] answer_id không phải số trả 400 mã 1001; điều dưỡng bị chặn 403")
        void getAnswerImages_invalidTypeOrForbiddenRole_returnsClientError() throws Exception {
            mockMvc.perform(get("/api/v1/answer-images/abc").with(user(patient())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            mockMvc.perform(get("/api/v1/answer-images/200").with(user(nurse())))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));

            verify(answerImageService, never()).getAnswerImages(any());
        }
    }
}
