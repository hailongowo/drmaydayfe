package com.example.drmayday.features.directory.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record DirectoryPatientResponse(
        @JsonProperty("user_id") Long userId,
        @JsonProperty("person_id") Long personId,
        @JsonProperty("full_name") String fullName,
        String phone,
        @JsonProperty("year_of_birth") Integer yearOfBirth,
        String gender
) {}
