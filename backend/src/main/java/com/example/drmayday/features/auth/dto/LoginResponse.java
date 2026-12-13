package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Token response shared by AUTH_LOGIN and AUTH_REFRESH_TOKEN. */
public record LoginResponse(
        @JsonProperty("access_token") String accessToken,
        @JsonProperty("token_type") String tokenType,
        @JsonProperty("expires_in") long expiresIn,
        @JsonProperty("refresh_token") String refreshToken,
        @JsonProperty("refresh_expires_in") long refreshExpiresIn,
        UserInfo user
) {
    /** Access-token-only response, kept for callers that do not deal with refresh tokens. */
    public LoginResponse(String accessToken, String tokenType, long expiresIn, UserInfo user) {
        this(accessToken, tokenType, expiresIn, null, 0L, user);
    }

    public record UserInfo(
            @JsonProperty("user_id") Long userId,
            @JsonProperty("person_id") Long personId,
            String username,
            @JsonProperty("full_name") String fullName,
            @JsonProperty("phone_number") String phoneNumber,
            @JsonProperty("role_id") Long roleId,
            @JsonProperty("role_name") String roleName,
            @JsonProperty("is_active") Boolean active
    ) {
    }
}
