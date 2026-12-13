package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateAdminUserRequest(
        @JsonProperty("username")
        @Pattern(regexp = ".*\\S.*", message = "INVALID_PARAMETER_VALUE")
        @Size(max = 100, message = "INVALID_PARAMETER_VALUE")
        String username,
        @JsonProperty("is_active")
        Boolean isActive) {
    public boolean hasUpdates() {
        return username != null || isActive != null;
    }

    @AssertTrue(message = "MISSING_REQUIRED_PARAMETER")
    public boolean isValidUpdate() {
        return hasUpdates();
    }
}
