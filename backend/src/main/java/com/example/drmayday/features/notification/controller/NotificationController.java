package com.example.drmayday.features.notification.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.dto.PageResponse;
import com.example.drmayday.features.notification.dto.FcmTokenResponse;
import com.example.drmayday.features.notification.dto.FcmTokenResult;
import com.example.drmayday.features.notification.dto.NotificationResponse;
import com.example.drmayday.features.notification.dto.SetDevTokenRequest;
import com.example.drmayday.features.notification.service.NotificationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Notification inbox and FCM device tokens. Any signed in user, own data only. */
@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    /**
     * NOTIFICATIONS_SET_DEVTOKEN - Saves the caller's FCM token. 201 when new, 200 when it already existed.
     */
    @PostMapping("/token")
    public ResponseEntity<BaseResponse<FcmTokenResponse>> setDevToken(@Valid @RequestBody SetDevTokenRequest request) {
        FcmTokenResult result = notificationService.setDevToken(request);
        BaseResponse<FcmTokenResponse> body = result.created()
                ? BaseResponse.created("Đăng ký token thành công", result.token())
                : BaseResponse.success("Đăng ký token thành công", result.token());
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(body);
    }

    /**
     * NOTIFICATIONS_GET_NOTIFICATION - Lists the caller's notifications, newest first.
     */
    @GetMapping
    public ResponseEntity<BaseResponse<PageResponse<NotificationResponse>>> getNotifications(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(name = "page_size", defaultValue = "20") int pageSize) {
        return ResponseEntity.ok(BaseResponse.success("Thành công",
                notificationService.getNotifications(page, pageSize)));
    }

    /**
     * NOTIFICATION_SET_READ_NOTIFICATION - Marks one notification as read. Repeating the call changes nothing.
     */
    @PutMapping("/{id}/read")
    public ResponseEntity<BaseResponse<NotificationResponse>> setRead(@PathVariable("id") Long id) {
        return ResponseEntity.ok(BaseResponse.success("Đã đánh dấu đã đọc", notificationService.setRead(id)));
    }

    /**
     * NOTIFICATION_DELETE_NOTIFICATION - Deletes one notification of the caller.
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<BaseResponse<Void>> delete(@PathVariable("id") Long id) {
        notificationService.delete(id);
        return ResponseEntity.ok(BaseResponse.success("Xóa thông báo thành công", null));
    }
}
