package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

public record AssignUserRoleRequest(
        @JsonProperty("role_id") @NotNull(message = "MISSING_REQUIRED_PARAMETER") Long roleId) {
}
