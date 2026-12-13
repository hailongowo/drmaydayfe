package com.example.drmayday.features.profile.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public class UpdatePatientProfileRequest {

    @JsonProperty("person_id")
    @NotNull(message = "MISSING_REQUIRED_PARAMETER")
    private Long personId;

    @JsonProperty("occupation")
    @Pattern(regexp = "^(Cong nhan|Nong dan|Hoc sinh - Sinh vien|Can bo cong chuc|Khac)$", message = "INVALID_PARAMETER_VALUE")
    private String occupation;

    @JsonProperty("ethnicity")
    @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
    private String ethnicity;

    @JsonProperty("health_insurance_number")
    @Size(max = 30, message = "INVALID_PARAMETER_VALUE")
    @Pattern(regexp = ".*\\S.*", message = "INVALID_PARAMETER_VALUE")
    private String healthInsuranceNumber;

    @JsonProperty("health_insurance_valid_until")
    private LocalDate healthInsuranceValidUntil;

    @JsonProperty("emergency_contact_name_and_address")
    private String emergencyContactNameAndAddress;

    @JsonProperty("emergency_contact_phone_number")
    @Pattern(regexp = "^[0-9]{10}$", message = "INVALID_PHONE_NUMBER_FORMAT")
    private String emergencyContactPhoneNumber;

    public Long getPersonId() {
        return personId;
    }

    public void setPersonId(Long personId) {
        this.personId = personId;
    }

    public String getOccupation() {
        return occupation;
    }

    public void setOccupation(String occupation) {
        this.occupation = occupation;
    }

    public String getEthnicity() {
        return ethnicity;
    }

    public void setEthnicity(String ethnicity) {
        this.ethnicity = ethnicity;
    }

    public String getHealthInsuranceNumber() {
        return healthInsuranceNumber;
    }

    public void setHealthInsuranceNumber(String healthInsuranceNumber) {
        this.healthInsuranceNumber = healthInsuranceNumber;
    }

    public LocalDate getHealthInsuranceValidUntil() {
        return healthInsuranceValidUntil;
    }

    public void setHealthInsuranceValidUntil(LocalDate healthInsuranceValidUntil) {
        this.healthInsuranceValidUntil = healthInsuranceValidUntil;
    }

    public String getEmergencyContactNameAndAddress() {
        return emergencyContactNameAndAddress;
    }

    public void setEmergencyContactNameAndAddress(String emergencyContactNameAndAddress) {
        this.emergencyContactNameAndAddress = emergencyContactNameAndAddress;
    }

    public String getEmergencyContactPhoneNumber() {
        return emergencyContactPhoneNumber;
    }

    public void setEmergencyContactPhoneNumber(String emergencyContactPhoneNumber) {
        this.emergencyContactPhoneNumber = emergencyContactPhoneNumber;
    }

}
