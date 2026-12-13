package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record ResetPasswordRequest(
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Pattern(regexp = "^0[0-9]{9}$", message = "INVALID_PHONE_NUMBER_FORMAT")
        @JsonProperty("phone_number")
        String phoneNumber,

        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @JsonProperty("reset_token")
        String resetToken,

        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @JsonProperty("new_password")
        String newPassword,

        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @JsonProperty("confirm_password")
        String confirmPassword
) {
}
