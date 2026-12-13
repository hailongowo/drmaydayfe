package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @JsonProperty("login_identifier")
        String loginIdentifier,

        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @JsonProperty("password")
        String password
) {
}
