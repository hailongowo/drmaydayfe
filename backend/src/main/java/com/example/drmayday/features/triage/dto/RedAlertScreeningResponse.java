package com.example.drmayday.features.triage.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Response payload representing a persisted red-flag screening record and its triage routing outcome.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.ALWAYS)
public class RedAlertScreeningResponse {

    @JsonProperty("screening_id")
    private Long screeningId;

    @JsonProperty("application_session_id")
    private UUID applicationSessionId;

    @JsonProperty("patient_id")
    private Long patientId;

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

    @JsonProperty("has_anaphylaxis_risk")
    private Boolean hasAnaphylaxisRisk;

    @JsonProperty("routing_result")
    private String routingResult;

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

    @JsonProperty("updated_at")
    private OffsetDateTime updatedAt;

    @JsonProperty("recommended_emergency_phone")
    private String recommendedEmergencyPhone;
}
