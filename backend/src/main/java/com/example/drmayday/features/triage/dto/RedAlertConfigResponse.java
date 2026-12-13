package com.example.drmayday.features.triage.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Public configuration payload containing the red-flag screening checklist and default emergency hotline.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.ALWAYS)
public class RedAlertConfigResponse {

    @JsonProperty("questionnaire_version")
    private String questionnaireVersion;

    @JsonProperty("default_emergency_phone")
    private String defaultEmergencyPhone;

    @JsonProperty("emergency_warning_message")
    private String emergencyWarningMessage;

    @JsonProperty("questions")
    private List<QuestionItem> questions;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public static class QuestionItem {

        @JsonProperty("field_key")
        private String fieldKey;

        @JsonProperty("label")
        private String label;

        @JsonProperty("description")
        private String description;
    }
}
