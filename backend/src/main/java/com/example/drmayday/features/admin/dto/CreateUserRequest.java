package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateUserRequest(
        @JsonProperty("person_id")
        @NotNull(message = "MISSING_REQUIRED_PARAMETER")
        Long personId,

        @JsonProperty("role_id")
        @NotNull(message = "MISSING_REQUIRED_PARAMETER")
        Long roleId,

        @JsonProperty("username")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 100, message = "INVALID_PARAMETER_VALUE")
        String username,

        @JsonProperty("password")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String password,

        @JsonProperty("is_active")
        Boolean isActive) {
}
