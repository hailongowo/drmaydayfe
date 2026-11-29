package com.example.drmayday.features.directory.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

import java.time.LocalDate;

public record CreateDirectoryPatientRequest(
        @JsonProperty("full_name") @NotBlank(message = "2001") @Size(max = 150, message = "2003") String fullName,
        @NotBlank(message = "2001") @Pattern(regexp = "^(0|\\+84)[0-9]{9}$", message = "2004") String phone,
        @NotBlank(message = "2001") @Size(min = 6, message = "2003") String password,
        @JsonProperty("year_of_birth") JsonNode yearOfBirth,
        @Pattern(regexp = "male|female|other", message = "2003") String gender,
        @Pattern(regexp = "Cong nhan|Nong dan|Hoc sinh - Sinh vien|Can bo cong chuc|Khac", message = "2003") String career,
        @Size(max = 50, message = "2003") String ethnic,
        @JsonProperty("hamlet_address") @Size(max = 255, message = "2003") String hamletAddress,
        @JsonProperty("commune_address") @Size(max = 100, message = "2003") String communeAddress,
        @JsonProperty("city_address") @Size(max = 100, message = "2003") String cityAddress,
        @JsonProperty("work_place") String workplace,
        @JsonProperty("health_insurance_number") @Size(max = 30, message = "2003") String insuranceNumber,
        @JsonProperty("health_insurance_valid_until") LocalDate insuranceValidUntil,
        @JsonProperty("next_of_kin_name") String nextOfKinName,
        @JsonProperty("next_of_kin_phone") @Pattern(regexp = "^(0|\\+84)[0-9]{9}$", message = "2004") String nextOfKinPhone
) {}
