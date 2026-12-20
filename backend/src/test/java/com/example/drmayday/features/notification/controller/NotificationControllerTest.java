package com.example.drmayday.features.notification.controller;

import com.example.drmayday.common.dto.PageResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.features.notification.dto.FcmTokenResponse;
import com.example.drmayday.features.notification.dto.FcmTokenResult;
import com.example.drmayday.features.notification.dto.NotificationResponse;
import com.example.drmayday.features.notification.dto.SetDevTokenRequest;
import com.example.drmayday.features.notification.service.NotificationService;
import com.example.drmayday.features.security.JwtAuthenticationFilter;
import com.example.drmayday.features.security.SecurityConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Tag;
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
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = NotificationController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = {JwtAuthenticationFilter.class, SecurityConfig.class}))
@Import(NotificationControllerTest.TestWebConfiguration.class)
class NotificationControllerTest {

    @TestConfiguration(proxyBeanMethods = false)
    @EnableWebSecurity
    @EnableMethodSecurity(prePostEnabled = true)
    @Import({NotificationController.class, GlobalExceptionHandler.class})
    static class TestWebConfiguration {

        @Bean
        SecurityFilterChain notificationTestSecurityFilterChain(HttpSecurity http) throws Exception {
            return http
                    .csrf(csrf -> csrf.disable())
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                    .build();
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NotificationService notificationService;

    private static UserPrincipal patient() {
        return UserPrincipal.create(42L, "0912345678", "benh_nhan");
    }

    private static NotificationResponse sample(boolean read) {
        OffsetDateTime t = OffsetDateTime.parse("2026-12-15T10:00:00Z");
        return new NotificationResponse(5L, 42L, "Tiêu đề", "Nội dung", "general", null, null,
                read, read ? t : null, t, t);
    }

    private static FcmTokenResult tokenResult(boolean created) {
        OffsetDateTime t = OffsetDateTime.parse("2026-12-15T10:00:00Z");
        return new FcmTokenResult(new FcmTokenResponse(1L, 42L, "tok", "android", t, t), created);
    }

    @Nested
    @DisplayName("NOTIFICATIONS_SET_DEVTOKEN")
    class SetDevToken {

        @Test
        @Tag("AC-1")
        @DisplayName("[Happy Path] Token mới trả 201 và đủ trường")
        void newToken_returns201() throws Exception {
            when(notificationService.setDevToken(any(SetDevTokenRequest.class))).thenReturn(tokenResult(true));

            mockMvc.perform(post("/api/v1/notifications/token").with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fcm_token\":\"tok\",\"device_type\":\"android\"}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.user_id").value(42))
                    .andExpect(jsonPath("$.data.fcm_token").value("tok"))
                    .andExpect(jsonPath("$.data.device_type").value("android"));
        }

        @Test
        @Tag("AC-2")
        @DisplayName("[Alternate Path] Token đã có được làm mới trả 200")
        void existingToken_returns200() throws Exception {
            when(notificationService.setDevToken(any(SetDevTokenRequest.class))).thenReturn(tokenResult(false));

            mockMvc.perform(post("/api/v1/notifications/token").with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fcm_token\":\"tok\",\"device_type\":\"ios\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));
        }

        @Test
        @Tag("AC-3")
        @DisplayName("[Unhappy Path] device_type viết hoa hoặc ngoài danh sách trả 400 kèm field_errors")
        void badDeviceType_returns400() throws Exception {
            mockMvc.perform(post("/api/v1/notifications/token").with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fcm_token\":\"tok\",\"device_type\":\"Android\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.data.field_errors[0].field").value("deviceType"));
            verify(notificationService, never()).setDevToken(any());
        }

        @Test
        @Tag("AC-3")
        @DisplayName("[Unhappy Path] fcm_token trống, có khoảng trắng hoặc dài hơn 512 ký tự trả 400")
        void badToken_returns400() throws Exception {
            String tooLong = "a".repeat(513);
            for (String token : new String[]{"", "   ", "ab cd", tooLong}) {
                mockMvc.perform(post("/api/v1/notifications/token").with(user(patient()))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"fcm_token\":\"" + token + "\",\"device_type\":\"web\"}"))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.code").value("1001"));
            }
            verify(notificationService, never()).setDevToken(any());
        }

        @Test
        @Tag("AC-3")
        @DisplayName("[Unhappy Path] Thiếu body trả 400")
        void missingBody_returns400() throws Exception {
            mockMvc.perform(post("/api/v1/notifications/token").with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }

        @Test
        @Tag("AC-3")
        @DisplayName("[Unhappy Path] Thiếu fcm_token hoặc device_type trả field_errors đúng trường")
        void missingTokenFields_returnsFieldErrors() throws Exception {
            mockMvc.perform(post("/api/v1/notifications/token").with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"device_type\":\"web\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.data.field_errors[0].field").value("fcmToken"));

            mockMvc.perform(post("/api/v1/notifications/token").with(user(patient()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fcm_token\":\"tok\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.data.field_errors[0].field").value("deviceType"));
            verify(notificationService, never()).setDevToken(any());
        }

    }

    @Nested
    @DisplayName("NOTIFICATIONS_GET_NOTIFICATION")
    class GetNotifications {

        @Test
        @Tag("AC-4")
        @DisplayName("[Happy Path] Trả PageResponse với giá trị mặc định page 1, page_size 20")
        void defaults_returnsPage() throws Exception {
            when(notificationService.getNotifications(1, 20))
                    .thenReturn(new PageResponse<>(List.of(sample(false)), 1, 20, 1, 1));

            mockMvc.perform(get("/api/v1/notifications").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.content[0].id").value(5))
                    .andExpect(jsonPath("$.data.content[0].is_read").value(false))
                    .andExpect(jsonPath("$.data.total_elements").value(1))
                    .andExpect(jsonPath("$.data.total_pages").value(1));
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Alternate Path] Truyền page và page_size xuống service")
        void customParams_passedThrough() throws Exception {
            when(notificationService.getNotifications(3, 50))
                    .thenReturn(new PageResponse<>(List.of(), 3, 50, 0, 0));

            mockMvc.perform(get("/api/v1/notifications?page=3&page_size=50").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content").isEmpty());
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Unhappy Path] page_size sai khoảng trả 400 kèm thông báo cụ thể")
        void invalidRange_returns400() throws Exception {
            when(notificationService.getNotifications(1, 101)).thenThrow(
                    new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "page_size phải nằm trong khoảng từ 1 đến 100"));

            mockMvc.perform(get("/api/v1/notifications?page_size=101").with(user(patient())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.message").value("page_size phải nằm trong khoảng từ 1 đến 100"));
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Unhappy Path] page không phải số trả 400 INVALID_PARAMETER_TYPE")
        void nonNumericPage_returns400() throws Exception {
            mockMvc.perform(get("/api/v1/notifications?page=abc").with(user(patient())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }

    }

    @Nested
    @DisplayName("NOTIFICATION_SET_READ_NOTIFICATION")
    class SetRead {

        @Test
        @Tag("AC-5")
        @DisplayName("[Happy Path] Đánh dấu đã đọc trả 200 với is_read true")
        void read_returns200() throws Exception {
            when(notificationService.setRead(5L)).thenReturn(sample(true));

            mockMvc.perform(put("/api/v1/notifications/5/read").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.is_read").value(true))
                    .andExpect(jsonPath("$.data.read_at").exists());
        }

        @Test
        @Tag("AC-7")
        @DisplayName("[Unhappy Path] Không tìm thấy hoặc của người khác trả 404 mã 1004")
        void notFound_returns404() throws Exception {
            when(notificationService.setRead(9L)).thenThrow(new AppException(ErrorCode.NOTIFICATION_NOT_FOUND));

            mockMvc.perform(put("/api/v1/notifications/9/read").with(user(patient())))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @Tag("AC-8")
        @DisplayName("[Unhappy Path] id không phải số hoặc vượt long trả 400")
        void badId_returns400() throws Exception {
            mockMvc.perform(put("/api/v1/notifications/abc/read").with(user(patient())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
            mockMvc.perform(put("/api/v1/notifications/99999999999999999999/read").with(user(patient())))
                    .andExpect(status().isBadRequest());
        }

    }

    @Nested
    @DisplayName("NOTIFICATION_DELETE_NOTIFICATION")
    class DeleteNotification {

        @Test
        @Tag("AC-6")
        @DisplayName("[Happy Path] Xóa thành công trả 200 và data null")
        void delete_returns200() throws Exception {
            mockMvc.perform(delete("/api/v1/notifications/5").with(user(patient())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data").doesNotExist());
            verify(notificationService).delete(5L);
        }

        @Test
        @Tag("AC-7")
        @DisplayName("[Unhappy Path] Không tìm thấy trả 404 mã 1004")
        void notFound_returns404() throws Exception {
            doThrow(new AppException(ErrorCode.NOTIFICATION_NOT_FOUND)).when(notificationService).delete(9L);

            mockMvc.perform(delete("/api/v1/notifications/9").with(user(patient())))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @Tag("AC-8")
        @DisplayName("[Unhappy Path] id không phải số trả 400")
        void badId_returns400() throws Exception {
            mockMvc.perform(delete("/api/v1/notifications/abc").with(user(patient())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }

    }
}
