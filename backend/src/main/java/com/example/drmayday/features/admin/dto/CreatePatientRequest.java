package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreatePatientRequest(
        @JsonProperty("person_id")
        @NotNull(message = "MISSING_REQUIRED_PARAMETER")
        Long personId,

        @JsonProperty("occupation")
        @Pattern(regexp = "^(Cong nhan|Nong dan|Hoc sinh - Sinh vien|Can bo cong chuc|Khac)$", message = "INVALID_PARAMETER_VALUE")
        String occupation,

        @JsonProperty("ethnicity")
        @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
        String ethnicity,

        @JsonProperty("health_insurance_number")
        @Pattern(regexp = ".*\\S.*", message = "INVALID_PARAMETER_VALUE")
        @Size(max = 30, message = "INVALID_PARAMETER_VALUE")
        String healthInsuranceNumber,

        @JsonProperty("health_insurance_valid_until")
        LocalDate healthInsuranceValidUntil,

        @JsonProperty("emergency_contact_name_and_address")
        String emergencyContactNameAddress,

        @JsonProperty("emergency_contact_phone_number")
        @Pattern(regexp = "^[0-9]{10}$", message = "INVALID_PHONE_NUMBER_FORMAT")
        String emergencyContactPhone) {
}
