package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record ChangePasswordRequest(
    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @JsonProperty("current_password")
    String currentPassword,

    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @JsonProperty("new_password")
    String newPassword,

    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @JsonProperty("confirm_password")
    String confirmPassword
) {
}
