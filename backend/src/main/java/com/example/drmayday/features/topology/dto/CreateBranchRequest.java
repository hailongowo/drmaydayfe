package com.example.drmayday.features.topology.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Request DTO for TOPOLOGY_CREATE_BRANCH.
 */
public class CreateBranchRequest {

    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @Size(max = 150, message = "INVALID_PARAMETER_VALUE")
    @JsonProperty("branch_name")
    private String branchName;

    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @Size(max = 500, message = "INVALID_PARAMETER_VALUE")
    @JsonProperty("address")
    private String address;

    // Allows empty or whitespace-only strings; the service trims them and converts empty values to null.
    @Pattern(regexp = "^\\s*(\\+?[0-9]{8,15})?\\s*$", message = "INVALID_PHONE_NUMBER_FORMAT")
    @JsonProperty("phone_number")
    private String phoneNumber;

    @JsonProperty("is_active")
    private Boolean active = true;

    public CreateBranchRequest() {
    }

    public String getBranchName() {
        return branchName;
    }

    public void setBranchName(String branchName) {
        this.branchName = branchName;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public void setPhoneNumber(String phoneNumber) {
        this.phoneNumber = phoneNumber;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }
}
