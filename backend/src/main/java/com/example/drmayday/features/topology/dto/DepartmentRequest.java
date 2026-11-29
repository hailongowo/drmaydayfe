package com.example.drmayday.features.topology.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DepartmentRequest(
        @JsonProperty("branch_id") @NotBlank(message = "2001") String branchId,
        @NotBlank(message = "2001") @Size(max = 150, message = "2003") String name,
        String description
) {}
