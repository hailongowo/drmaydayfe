package com.example.drmayday.features.notification;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
@PreAuthorize("isAuthenticated()")
@RequiredArgsConstructor
@Transactional
public class NotificationController {
    private static final String BINDING_COLUMNS = "id, user_id, fcm_token, device_type, created_at, updated_at";
    private static final String NOTICE_COLUMNS = "id, user_id, title, body, type, reference_id, is_read, created_at, updated_at";
    private final JdbcClient db;

    @PostMapping("/token")
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<Binding> bind(@RequestBody Token body) {
        if (body.fcm_token() == null || body.fcm_token().isBlank() || body.fcm_token().length() > 4096 ||
                body.device_type() == null || !Set.of("android", "ios", "web").contains(body.device_type())) {
            throw new AppException(ErrorCode.PUSH_INVALID_DEVICE);
        }
        UUID installation = body.installation_id();
        if (installation != null) {
            lockInstallation(installation);
            db.sql("DELETE FROM public.user_fcm_tokens WHERE installation_id = ? AND fcm_token <> ?")
                    .params(installation, body.fcm_token()).update();
        }
        Long owner = owner();
        Binding binding = db.sql("""
                INSERT INTO public.user_fcm_tokens (fcm_token, device_type, user_id, installation_id)
                VALUES (:token, :platform, :owner, :installation)
                ON CONFLICT (fcm_token) DO UPDATE SET device_type = EXCLUDED.device_type,
                   user_id = EXCLUDED.user_id, installation_id = EXCLUDED.installation_id,
                   updated_at = CURRENT_TIMESTAMP
                WHERE EXCLUDED.installation_id IS NOT NULL OR public.user_fcm_tokens.installation_id IS NULL
                RETURNING
                """ + BINDING_COLUMNS)
                .param("token", body.fcm_token()).param("platform", body.device_type())
                .param("owner", owner).param("installation", installation, java.sql.Types.OTHER)
                .query(NotificationController::binding).optional()
                .orElseThrow(() -> new AppException(ErrorCode.PUSH_INVALID_DEVICE));
        db.sql("""
                DELETE FROM public.notification_delivery d USING public.notification_inbox n
                WHERE d.binding_id = ? AND d.notice_id = n.id AND n.user_id <> ?
                """).params(UUID.fromString(binding.id()), owner).update();
        return BaseResponse.created("OK", binding);
    }

    @GetMapping("/installations/current")
    public BaseResponse<Binding> binding(@RequestParam UUID installation_id) {
        return ok(db.sql("SELECT " + BINDING_COLUMNS + " FROM public.user_fcm_tokens WHERE user_id = ? AND installation_id = ?")
                .params(owner(), installation_id).query(NotificationController::binding).optional().orElse(null));
    }

    @DeleteMapping("/installations/{id}")
    public BaseResponse<Map<String, Object>> remove(@PathVariable UUID id) {
        db.sql("DELETE FROM public.user_fcm_tokens WHERE user_id = ? AND id = ?").params(owner(), id).update();
        return ok(Map.of());
    }

    @DeleteMapping("/installations/current")
    public BaseResponse<Map<String, Object>> detach(@RequestParam UUID installation_id) {
        lockInstallation(installation_id);
        db.sql("DELETE FROM public.user_fcm_tokens WHERE user_id = ? AND installation_id = ?")
                .params(owner(), installation_id).update();
        return ok(Map.of());
    }

    @GetMapping({"", "/"})
    public BaseResponse<List<Notice>> list(@RequestParam(defaultValue = "1") int page,
                                          @RequestParam(defaultValue = "20") int limit) {
        if (page < 1 || limit < 1 || limit > 100) throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        return ok(db.sql("SELECT " + NOTICE_COLUMNS + """
                  FROM public.notification_inbox WHERE user_id = ?
                  ORDER BY id DESC LIMIT ? OFFSET ?
                """).params(owner(), limit, (long) (page - 1) * limit).query(NotificationController::notice).list());
    }

    @PutMapping("/{id}/read")
    public BaseResponse<Notice> read(@PathVariable Long id) {
        return ok(db.sql("""
                UPDATE public.notification_inbox SET is_read = TRUE,
                    updated_at = CASE WHEN is_read THEN updated_at ELSE CURRENT_TIMESTAMP END
                WHERE user_id = ? AND id = ? RETURNING
                """ + NOTICE_COLUMNS).params(owner(), id).query(NotificationController::notice).optional()
                .orElseThrow(() -> new AppException(ErrorCode.NOTIFICATION_NOT_FOUND)));
    }

    @DeleteMapping("/{id}")
    public BaseResponse<Map<String, Object>> delete(@PathVariable Long id) {
        if (db.sql("DELETE FROM public.notification_inbox WHERE user_id = ? AND id = ?")
                .params(owner(), id).update() == 0) throw new AppException(ErrorCode.NOTIFICATION_NOT_FOUND);
        return ok(Map.of());
    }

    @GetMapping("/preferences")
    public BaseResponse<Preferences> preferences() {
        return ok(db.sql("SELECT push_enabled, sound_enabled FROM public.notification_preference WHERE user_id = ?")
                .param(owner()).query((rs, row) -> new Preferences(rs.getBoolean(1), rs.getBoolean(2)))
                .optional().orElse(new Preferences(true, true)));
    }

    @PutMapping("/preferences")
    public BaseResponse<Preferences> save(@RequestBody Preferences body) {
        if (body.push_enabled() == null || body.sound_enabled() == null) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        }
        db.sql("""
                INSERT INTO public.notification_preference (user_id, push_enabled, sound_enabled) VALUES (?, ?, ?)
                ON CONFLICT (user_id) DO UPDATE SET push_enabled = EXCLUDED.push_enabled, sound_enabled = EXCLUDED.sound_enabled
                """).params(owner(), body.push_enabled(), body.sound_enabled()).update();
        return ok(body);
    }

    private void lockInstallation(UUID installation) {
        db.sql("SELECT pg_advisory_xact_lock(hashtextextended(CAST(? AS text), 21))")
                .param(installation).query((rs, row) -> Boolean.TRUE).single();
    }

    private static Notice notice(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new Notice(rs.getString("id"), rs.getString("user_id"), rs.getString("title"), rs.getString("body"),
                rs.getString("type"), "", rs.getString("reference_id"), rs.getBoolean("is_read") ? "1" : "0",
                time(rs.getObject("created_at", OffsetDateTime.class)), time(rs.getObject("updated_at", OffsetDateTime.class)));
    }

    private static Binding binding(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new Binding(rs.getString("id"), rs.getString("user_id"), rs.getString("fcm_token"),
                rs.getString("device_type"), time(rs.getObject("created_at", OffsetDateTime.class)),
                time(rs.getObject("updated_at", OffsetDateTime.class)));
    }

    private static String time(OffsetDateTime timestamp) { return timestamp.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME); }
    private static Long owner() { return SecurityUtils.getCurrentUserId(); }
    private static <T> BaseResponse<T> ok(T data) { return BaseResponse.success("OK", data); }

    public record Token(String fcm_token, String device_type, UUID installation_id) {}
    public record Preferences(Boolean push_enabled, Boolean sound_enabled) {}
    public record Binding(String id, String user_id, String fcm_token, String device_type, String created_at, String updated_at) {}
    public record Notice(String id, String user_id, String title, String body, String type, String avatar,
                         String reference_id, String is_read, String created_at, String updated_at) {}
}
