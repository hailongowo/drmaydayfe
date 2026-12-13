package com.example.drmayday.features.triage.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

/**
 * Request body for updating emergency call confirmation and dial-button state on a red-flag screening.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateEmergencyCallRequest {

    @JsonProperty("confirmed_emergency_call")
    private Boolean confirmedEmergencyCall;

    @JsonProperty("emergency_call_button_pressed")
    private Boolean emergencyCallButtonPressed;

    @JsonProperty("emergency_phone_number")
    private String emergencyPhoneNumber;

    @JsonProperty("emergency_call_pressed_at")
    private OffsetDateTime emergencyCallPressedAt;
}
