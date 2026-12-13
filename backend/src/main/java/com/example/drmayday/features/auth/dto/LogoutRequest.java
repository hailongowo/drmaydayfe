package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Optional AUTH_LOGOUT body: the current device's refresh token, revoked together with the access token. */
public record LogoutRequest(
        @JsonProperty("refresh_token")
        String refreshToken
) {
}
