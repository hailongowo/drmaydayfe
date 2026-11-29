package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record StaffAssignmentResponse(
        @JsonProperty("user_id") String userId,
        @JsonProperty("staff_id") String staffId,
        @JsonProperty("branch_id") String branchId,
        @JsonProperty("department_id") String departmentId,
        @JsonProperty("room_id") String roomId) {}
