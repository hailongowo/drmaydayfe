package com.example.drmayday.features.triage.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

/**
 * Request body for submitting or idempotently updating a red-flag anaphylaxis screening session.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubmitRedAlertRequest {

    @JsonProperty("application_session_id")
    private String applicationSessionId;

    @JsonProperty("questionnaire_version")
    private String questionnaireVersion;

    @JsonProperty("has_breathing_difficulty")
    private Boolean hasBreathingDifficulty;

    @JsonProperty("has_dizziness_or_chest_tightness")
    private Boolean hasDizzinessOrChestTightness;

    @JsonProperty("has_lip_tongue_or_throat_swelling")
    private Boolean hasLipTongueOrThroatSwelling;

    @JsonProperty("has_abdominal_pain_or_persistent_vomiting")
    private Boolean hasAbdominalPainOrPersistentVomiting;

    @JsonProperty("confirmed_emergency_call")
    private Boolean confirmedEmergencyCall;

    @JsonProperty("emergency_call_button_pressed")
    private Boolean emergencyCallButtonPressed;

    @JsonProperty("emergency_phone_number")
    private String emergencyPhoneNumber;

    @JsonProperty("emergency_call_pressed_at")
    private OffsetDateTime emergencyCallPressedAt;

    @JsonProperty("started_at")
    private OffsetDateTime startedAt;

    @JsonProperty("completed_at")
    private OffsetDateTime completedAt;
}
