package com.example.drmayday.features.rbac.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateRoleRequest(
        @JsonProperty("role_name") @NotBlank @Size(max = 50, message = "2003") String name,
        String description,
        @JsonProperty("parent_role_id") String parentRoleId) {}
