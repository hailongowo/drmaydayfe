package com.example.drmayday.features.notification.service.impl;

import com.example.drmayday.common.dto.PageResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.Notification;
import com.example.drmayday.features.notification.dto.FcmTokenResponse;
import com.example.drmayday.features.notification.dto.FcmTokenResult;
import com.example.drmayday.features.notification.dto.NotificationResponse;
import com.example.drmayday.features.notification.dto.SetDevTokenRequest;
import com.example.drmayday.features.notification.service.NotificationService;
import com.example.drmayday.repository.NotificationRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;

@Service
public class NotificationServiceImpl implements NotificationService {

    private static final int MAX_PAGE_SIZE = 100;

    /**
     * One atomic statement, so two simultaneous sends of the same new token leave one row.
     * {@code xmax = 0} is true only for a freshly inserted row (the usual PostgreSQL upsert idiom).
     */
    private static final String UPSERT_TOKEN_SQL = """
            INSERT INTO tokenthietbi (ma_tai_khoan, fcm_token, loai_thiet_bi)
            VALUES (?, ?, ?)
            ON CONFLICT (fcm_token) DO UPDATE SET
                ma_tai_khoan = EXCLUDED.ma_tai_khoan,
                loai_thiet_bi = EXCLUDED.loai_thiet_bi,
                thoi_diem_cap_nhat = now()
            RETURNING ma_token, ma_tai_khoan, fcm_token, loai_thiet_bi,
                      thoi_diem_tao, thoi_diem_cap_nhat, (xmax = 0) AS inserted
            """;

    private static final RowMapper<FcmTokenResult> TOKEN_MAPPER = (rs, rowNum) -> new FcmTokenResult(
            new FcmTokenResponse(
                    rs.getLong("ma_token"),
                    rs.getLong("ma_tai_khoan"),
                    rs.getString("fcm_token"),
                    rs.getString("loai_thiet_bi"),
                    rs.getObject("thoi_diem_tao", OffsetDateTime.class),
                    rs.getObject("thoi_diem_cap_nhat", OffsetDateTime.class)),
            rs.getBoolean("inserted"));

    private final NotificationRepository notificationRepository;
    private final UserAccountRepository userAccountRepository;
    private final JdbcTemplate jdbcTemplate;

    public NotificationServiceImpl(NotificationRepository notificationRepository,
                                   UserAccountRepository userAccountRepository,
                                   JdbcTemplate jdbcTemplate) {
        this.notificationRepository = notificationRepository;
        this.userAccountRepository = userAccountRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    @Transactional
    public FcmTokenResult setDevToken(SetDevTokenRequest request) {
        Long userId = currentUserId();
        return jdbcTemplate.queryForObject(UPSERT_TOKEN_SQL, TOKEN_MAPPER,
                userId, request.getFcmToken(), request.getDeviceType());
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> getNotifications(int page, int pageSize) {
        Long userId = currentUserId();
        if (page < 1) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "page phải lớn hơn hoặc bằng 1");
        }
        if (pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "page_size phải nằm trong khoảng từ 1 đến " + MAX_PAGE_SIZE);
        }
        Page<Notification> result = notificationRepository.findByUserIdOrderByCreatedAtDescIdDesc(
                userId, PageRequest.of(page - 1, pageSize));
        return PageResponse.of(result, NotificationResponse::from);
    }

    @Override
    @Transactional
    public NotificationResponse setRead(Long id) {
        Long userId = currentUserId();
        // Only one concurrent call can match read = false, so read_at is never overwritten.
        OffsetDateTime now = OffsetDateTime.now();
        notificationRepository.markRead(id, userId, now);
        return notificationRepository.findByIdAndUserId(id, userId)
                .map(NotificationResponse::from)
                .orElseThrow(() -> new AppException(ErrorCode.NOTIFICATION_NOT_FOUND));
    }

    @Override
    @Transactional
    public void delete(Long id) {
        Long userId = currentUserId();
        if (notificationRepository.deleteOwned(id, userId) == 0) {
            throw new AppException(ErrorCode.NOTIFICATION_NOT_FOUND);
        }
    }

    /** Resolves the caller through {@code UserAccount} only, before any other lookup. */
    private Long currentUserId() {
        Long userId = SecurityUtils.getCurrentUserId();
        userAccountRepository.findById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND));
        return userId;
    }
}
