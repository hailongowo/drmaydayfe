package com.example.drmayday.features.profile.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AvatarResponse(
        @JsonProperty("avatar_url") String avatarUrl) {
}
