package com.example.drmayday.features.rbac.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreatePermissionRequest(
        @JsonProperty("permission_name") @NotBlank @Size(max = 100, message = "2003") String name,
        String description) {}
