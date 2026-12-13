package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

/** AUTH_REFRESH_TOKEN request. */
public record RefreshTokenRequest(
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @JsonProperty("refresh_token")
        String refreshToken
) {
}
