package com.example.drmayday.features.notification.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

public record FcmTokenResponse(
        @JsonProperty("id") Long id,
        @JsonProperty("user_id") Long userId,
        @JsonProperty("fcm_token") String fcmToken,
        @JsonProperty("device_type") String deviceType,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("updated_at") OffsetDateTime updatedAt
) {
}
