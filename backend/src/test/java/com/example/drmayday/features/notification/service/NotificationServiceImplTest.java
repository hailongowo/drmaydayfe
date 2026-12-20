package com.example.drmayday.features.notification.service;

import com.example.drmayday.common.dto.PageResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.Notification;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.notification.dto.FcmTokenResponse;
import com.example.drmayday.features.notification.dto.FcmTokenResult;
import com.example.drmayday.features.notification.dto.NotificationResponse;
import com.example.drmayday.features.notification.dto.SetDevTokenRequest;
import com.example.drmayday.features.notification.service.impl.NotificationServiceImpl;
import com.example.drmayday.repository.NotificationRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceImplTest {

    private static final Long USER_ID = 42L;

    @Mock private NotificationRepository notificationRepository;
    @Mock private UserAccountRepository userAccountRepository;
    @Mock private JdbcTemplate jdbcTemplate;

    @InjectMocks
    private NotificationServiceImpl service;

    @BeforeEach
    void setUp() {
        UserPrincipal principal = UserPrincipal.create(USER_ID, "0912345678", "benh_nhan");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void accountExists() {
        when(userAccountRepository.findById(USER_ID)).thenReturn(Optional.of(new UserAccount()));
    }

    private static Notification notification(long id, boolean read) {
        OffsetDateTime now = OffsetDateTime.now();
        return Notification.builder().id(id).userId(USER_ID).title("t").body("b").type("general")
                .read(read).readAt(read ? now : null).createdAt(now).updatedAt(now).build();
    }

    @Nested
    @DisplayName("NOTIFICATIONS_SET_DEVTOKEN")
    class SetDevToken {

        private FcmTokenResult result(boolean created) {
            OffsetDateTime now = OffsetDateTime.now();
            return new FcmTokenResult(new FcmTokenResponse(1L, USER_ID, "tok", "android", now, now), created);
        }

        @Test
        @Tag("AC-1")
        @DisplayName("[Happy Path] Token mới được ghi bằng upsert và báo là mới tạo")
        @SuppressWarnings("unchecked")
        void newToken_returnsCreated() {
            accountExists();
            when(jdbcTemplate.queryForObject(anyString(), any(RowMapper.class), eq(USER_ID), eq("tok"), eq("android")))
                    .thenReturn(result(true));

            FcmTokenResult actual = service.setDevToken(new SetDevTokenRequest("tok", "android"));

            assertThat(actual.created()).isTrue();
            assertThat(actual.token().userId()).isEqualTo(USER_ID);
            ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
            verify(jdbcTemplate).queryForObject(sql.capture(), any(RowMapper.class), eq(USER_ID), eq("tok"), eq("android"));
            assertThat(sql.getValue()).contains("ON CONFLICT (fcm_token) DO UPDATE").contains("xmax = 0");
        }

        @Test
        @Tag("AC-2")
        @DisplayName("[Alternate Path] Token đã tồn tại được làm mới và báo là không mới tạo")
        @SuppressWarnings("unchecked")
        void existingToken_returnsRefreshed() {
            accountExists();
            when(jdbcTemplate.queryForObject(anyString(), any(RowMapper.class), eq(USER_ID), eq("tok"), eq("ios")))
                    .thenReturn(result(false));

            FcmTokenResult actual = service.setDevToken(new SetDevTokenRequest("tok", "ios"));

            assertThat(actual.created()).isFalse();
        }

        @Test
        @Tag("AC-9")
        @DisplayName("[Unhappy Path] Tài khoản không tồn tại thì không ghi token")
        void missingAccount_throwsAndWritesNothing() {
            when(userAccountRepository.findById(USER_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.setDevToken(new SetDevTokenRequest("tok", "web")))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.USER_ACCOUNT_NOT_FOUND));
            verifyNoInteractions(jdbcTemplate);
        }
    }

    @Nested
    @DisplayName("NOTIFICATIONS_GET_NOTIFICATION")
    class GetNotifications {

        @Test
        @Tag("AC-4")
        @DisplayName("[Happy Path] Trả PageResponse với page bắt đầu từ 1")
        void returnsPage() {
            accountExists();
            Pageable pageable = PageRequest.of(0, 20);
            when(notificationRepository.findByUserIdOrderByCreatedAtDescIdDesc(USER_ID, pageable))
                    .thenReturn(new PageImpl<>(List.of(notification(1, false), notification(2, true)), pageable, 2));

            PageResponse<NotificationResponse> actual = service.getNotifications(1, 20);

            assertThat(actual.page()).isEqualTo(1);
            assertThat(actual.size()).isEqualTo(20);
            assertThat(actual.totalElements()).isEqualTo(2);
            assertThat(actual.content()).extracting(NotificationResponse::id).containsExactly(1L, 2L);
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Alternate Path] Trang vượt quá cuối trả content rỗng nhưng vẫn đủ tổng số")
        void pastTheEnd_returnsEmptyContent() {
            accountExists();
            Pageable pageable = PageRequest.of(4, 20);
            when(notificationRepository.findByUserIdOrderByCreatedAtDescIdDesc(USER_ID, pageable))
                    .thenReturn(new PageImpl<>(List.of(), pageable, 3));

            PageResponse<NotificationResponse> actual = service.getNotifications(5, 20);

            assertThat(actual.content()).isEmpty();
            assertThat(actual.totalElements()).isEqualTo(3);
            assertThat(actual.page()).isEqualTo(5);
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Unhappy Path] page nhỏ hơn 1 bị từ chối kèm thông báo cụ thể")
        void pageBelowOne_rejected() {
            accountExists();
            assertThatThrownBy(() -> service.getNotifications(0, 20))
                    .isInstanceOfSatisfying(AppException.class, e -> {
                        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE);
                        assertThat(e.getCustomMessage()).contains("page");
                    });
            verify(notificationRepository, never()).findByUserIdOrderByCreatedAtDescIdDesc(any(), any());
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Unhappy Path] page_size ngoài khoảng 1 đến 100 bị từ chối")
        void pageSizeOutOfRange_rejected() {
            accountExists();
            assertThatThrownBy(() -> service.getNotifications(1, 0))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
            assertThatThrownBy(() -> service.getNotifications(1, 101))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getCustomMessage()).contains("page_size"));
        }

        @Test
        @Tag("AC-9")
        @DisplayName("[Unhappy Path] Tài khoản không tồn tại thì không truy vấn thông báo")
        void missingAccount_throws() {
            when(userAccountRepository.findById(USER_ID)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.getNotifications(1, 20))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.USER_ACCOUNT_NOT_FOUND));
            verifyNoInteractions(notificationRepository);
        }
    }

    @Nested
    @DisplayName("NOTIFICATION_SET_READ_NOTIFICATION")
    class SetRead {

        @Test
        @Tag("AC-5")
        @DisplayName("[Happy Path] Đánh dấu đã đọc rồi trả lại dòng của chính người dùng")
        void unread_markedRead() {
            accountExists();
            when(notificationRepository.markRead(eq(7L), eq(USER_ID), any(OffsetDateTime.class))).thenReturn(1);
            when(notificationRepository.findByIdAndUserId(7L, USER_ID)).thenReturn(Optional.of(notification(7, true)));

            NotificationResponse actual = service.setRead(7L);

            assertThat(actual.isRead()).isTrue();
            assertThat(actual.readAt()).isNotNull();
        }

        @Test
        @Tag("AC-5")
        @DisplayName("[Alternate Path] Gọi lại khi đã đọc vẫn trả 200 với cùng dòng")
        void alreadyRead_isIdempotent() {
            accountExists();
            Notification row = notification(7, true);
            when(notificationRepository.markRead(eq(7L), eq(USER_ID), any(OffsetDateTime.class))).thenReturn(0);
            when(notificationRepository.findByIdAndUserId(7L, USER_ID)).thenReturn(Optional.of(row));

            NotificationResponse actual = service.setRead(7L);

            assertThat(actual.readAt()).isEqualTo(row.getReadAt());
        }

        @Test
        @Tag("AC-7")
        @DisplayName("[Unhappy Path] Thông báo không tồn tại hoặc của người khác trả NOTIFICATION_NOT_FOUND")
        void notOwnedOrMissing_throwsNotFound() {
            accountExists();
            when(notificationRepository.markRead(eq(99L), eq(USER_ID), any(OffsetDateTime.class))).thenReturn(0);
            when(notificationRepository.findByIdAndUserId(99L, USER_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.setRead(99L))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOTIFICATION_NOT_FOUND));
        }

        @Test
        @Tag("AC-9")
        @DisplayName("[Unhappy Path] Tài khoản không tồn tại thì không đụng tới thông báo")
        void missingAccount_throws() {
            when(userAccountRepository.findById(USER_ID)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.setRead(7L))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.USER_ACCOUNT_NOT_FOUND));
            verifyNoInteractions(notificationRepository);
        }
    }

    @Nested
    @DisplayName("NOTIFICATION_DELETE_NOTIFICATION")
    class Delete {

        @Test
        @Tag("AC-6")
        @DisplayName("[Happy Path] Xóa thông báo của chính mình")
        void owned_deleted() {
            accountExists();
            when(notificationRepository.deleteOwned(7L, USER_ID)).thenReturn(1);

            service.delete(7L);

            verify(notificationRepository).deleteOwned(7L, USER_ID);
        }

        @Test
        @Tag("AC-7")
        @DisplayName("[Unhappy Path] Không xóa được dòng nào thì trả NOTIFICATION_NOT_FOUND")
        void nothingDeleted_throwsNotFound() {
            accountExists();
            when(notificationRepository.deleteOwned(7L, USER_ID)).thenReturn(0);

            assertThatThrownBy(() -> service.delete(7L))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOTIFICATION_NOT_FOUND));
        }

        @Test
        @Tag("AC-9")
        @DisplayName("[Unhappy Path] Tài khoản không tồn tại thì không xóa gì")
        void missingAccount_throws() {
            when(userAccountRepository.findById(USER_ID)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.delete(7L))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.USER_ACCOUNT_NOT_FOUND));
            verifyNoInteractions(notificationRepository);
        }
    }
}
