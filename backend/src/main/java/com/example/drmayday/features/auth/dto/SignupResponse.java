package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

public record SignupResponse(
        @JsonProperty("user_id") Long userId,
        @JsonProperty("full_name") String fullName,
        String phone,
        String gender,
        @JsonProperty("role_id") Long roleId,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("is_active") int active
) {
}
