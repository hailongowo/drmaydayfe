package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record AssignUserRequest(
        @JsonProperty("user_id") @NotBlank String userId,
        @JsonProperty("branch_id") @NotBlank String branchId,
        @JsonProperty("department_id") @NotBlank String departmentId,
        @JsonProperty("room_id") @NotBlank String roomId) {}
