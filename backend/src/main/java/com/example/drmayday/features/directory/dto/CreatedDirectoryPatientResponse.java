package com.example.drmayday.features.directory.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

import java.time.LocalDate;
import java.time.OffsetDateTime;

public record CreatedDirectoryPatientResponse(
        @JsonUnwrapped DirectoryPatientResponse patient,
        @JsonProperty("role_id") Long roleId,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        String career,
        String ethnic,
        @JsonProperty("hamlet_address") String hamletAddress,
        @JsonProperty("commune_address") String communeAddress,
        @JsonProperty("city_address") String cityAddress,
        @JsonProperty("work_place") String workplace,
        @JsonProperty("health_insurance_number") String insuranceNumber,
        @JsonProperty("health_insurance_valid_until") LocalDate insuranceValidUntil,
        @JsonProperty("next_of_kin_name") String nextOfKinName,
        @JsonProperty("next_of_kin_phone") String nextOfKinPhone
) {}
