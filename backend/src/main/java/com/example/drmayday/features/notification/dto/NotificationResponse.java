package com.example.drmayday.features.notification.dto;

import com.example.drmayday.entity.Notification;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

public record NotificationResponse(
        @JsonProperty("id") Long id,
        @JsonProperty("user_id") Long userId,
        @JsonProperty("title") String title,
        @JsonProperty("body") String body,
        @JsonProperty("type") String type,
        @JsonProperty("avatar") String avatar,
        @JsonProperty("reference_id") String referenceId,
        @JsonProperty("is_read") boolean isRead,
        @JsonProperty("read_at") OffsetDateTime readAt,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("updated_at") OffsetDateTime updatedAt
) {
    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getUserId(), n.getTitle(), n.getBody(), n.getType(),
                n.getAvatar(), n.getReferenceId(), n.isRead(), n.getReadAt(), n.getCreatedAt(), n.getUpdatedAt());
    }
}
