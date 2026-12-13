package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

public record UpdateAdminStaffRequest(
        @JsonProperty("branch_id") @NotNull(message = "MISSING_REQUIRED_PARAMETER") Long branchId) {
}
