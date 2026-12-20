package com.example.drmayday.features.notification.service;

import com.example.drmayday.common.dto.PageResponse;
import com.example.drmayday.features.notification.dto.FcmTokenResult;
import com.example.drmayday.features.notification.dto.NotificationResponse;
import com.example.drmayday.features.notification.dto.SetDevTokenRequest;

public interface NotificationService {

    /** NOTIFICATIONS_SET_DEVTOKEN: saves the caller's FCM token, or moves and refreshes an existing one. */
    FcmTokenResult setDevToken(SetDevTokenRequest request);

    /** NOTIFICATIONS_GET_NOTIFICATION: the caller's notifications, newest first. {@code page} starts at 1. */
    PageResponse<NotificationResponse> getNotifications(int page, int pageSize);

    /** NOTIFICATION_SET_READ_NOTIFICATION: marks one of the caller's notifications as read (idempotent). */
    NotificationResponse setRead(Long id);

    /** NOTIFICATION_DELETE_NOTIFICATION: hard deletes one of the caller's notifications. */
    void delete(Long id);
}
