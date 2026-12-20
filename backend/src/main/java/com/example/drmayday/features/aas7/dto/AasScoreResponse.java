package com.example.drmayday.features.aas7.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AasScoreResponse {

    @JsonProperty("aas_id")
    private Long aasId;

    @JsonProperty("record_id")
    private Long recordId;

    @JsonProperty("patient_id")
    private Long patientId;

    @JsonProperty("tracking_date")
    private LocalDate trackingDate;

    @JsonProperty("has_swelling_episode")
    private Boolean hasSwellingEpisode;

    @JsonProperty("onset_at")
    private String onsetAt;

    @JsonProperty("discomfort_level")
    private Integer discomfortLevel;

    @JsonProperty("activity_limitation")
    private Integer activityLimitation;

    @JsonProperty("appearance_impact")
    private Integer appearanceImpact;

    @JsonProperty("overall_severity")
    private Integer overallSeverity;

    @JsonProperty("daily_aas_score")
    private Integer dailyAasScore;

    @JsonProperty("updated_at")
    private OffsetDateTime updatedAt;
}
