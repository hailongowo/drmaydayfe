package com.example.drmayday.features.topology.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request DTO for TOPOLOGY_CREATE_CLINIC.
 */
public class CreateClinicRequest {

    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @Size(max = 150, message = "INVALID_PARAMETER_VALUE")
    @JsonProperty("clinic_name")
    private String clinicName;

    public CreateClinicRequest() {
    }

    public String getClinicName() {
        return clinicName;
    }

    public void setClinicName(String clinicName) {
        this.clinicName = clinicName;
    }
}
