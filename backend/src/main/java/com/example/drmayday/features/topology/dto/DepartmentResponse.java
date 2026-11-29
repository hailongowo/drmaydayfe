package com.example.drmayday.features.topology.dto;

import com.example.drmayday.entity.Department;
import com.fasterxml.jackson.annotation.JsonProperty;

public record DepartmentResponse(
        @JsonProperty("department_id") String departmentId,
        @JsonProperty("branch_id") String branchId,
        String name,
        String description
) {
    public static DepartmentResponse from(Department department) {
        return new DepartmentResponse(department.getDepartmentId().toString(), department.getBranchId().toString(),
                department.getName(), department.getDescription());
    }
}
