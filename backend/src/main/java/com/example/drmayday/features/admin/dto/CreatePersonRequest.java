package com.example.drmayday.features.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreatePersonRequest(
        @JsonProperty("full_name")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 150, message = "INVALID_PARAMETER_VALUE")
        String fullName,

        @JsonProperty("phone_number")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Pattern(regexp = "^(?:[0-9]{10})?$", message = "INVALID_PHONE_NUMBER_FORMAT")
        String phoneNumber,

        // ADMIN_CREATE_PERSON accepts citizen_id for forward compatibility; it is not stored or validated yet.
        @JsonProperty("citizen_id")
        String citizenId,

        @JsonProperty("date_of_birth")
        @PastOrPresent(message = "INVALID_PARAMETER_VALUE")
        LocalDate dateOfBirth,

        @JsonProperty("gender")
        @Pattern(regexp = "^(Nam|Nu)$", message = "INVALID_PARAMETER_VALUE")
        String gender,

        @JsonProperty("province_city")
        @Size(max = 100, message = "INVALID_PARAMETER_VALUE")
        String provinceCity,

        @JsonProperty("ward_commune")
        @Size(max = 100, message = "INVALID_PARAMETER_VALUE")
        String wardCommune,

        @JsonProperty("street_address")
        @JsonAlias("address_line")
        @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
        String streetAddress) {
}
