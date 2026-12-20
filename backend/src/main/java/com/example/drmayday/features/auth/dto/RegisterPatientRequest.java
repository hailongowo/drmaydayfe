package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * AUTH_REGISTER_PATIENT request. There is intentionally no role field: self sign-up always
 * creates a patient (benh_nhan) account; unknown fields such as role_id are ignored.
 *
 * <p>{@code his_code} is a placeholder so the sign-up screen can collect the hospital (HIS) patient
 * code. It is validated for length only and is NOT stored or checked yet: there is no hospital API to
 * verify it, and saving an unverified value into the UNIQUE benhnhan.ma_his could block the real owner.
 */
public record RegisterPatientRequest(
        @JsonProperty("full_name")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 150, message = "INVALID_PARAMETER_VALUE")
        String fullName,

        @JsonProperty("phone_number")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Pattern(regexp = "^(?:[0-9]{10})?$", message = "INVALID_PHONE_NUMBER_FORMAT")
        String phoneNumber,

        @JsonProperty("username")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 100, message = "INVALID_PARAMETER_VALUE")
        String username,

        @JsonProperty("password")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(min = 8, max = 72, message = "INVALID_PARAMETER_VALUE")
        String password,

        @JsonProperty("confirm_password")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String confirmPassword,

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
        @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
        String streetAddress,

        @JsonProperty("his_code")
        @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
        String hisCode) {
}
