package com.example.drmayday.features.aas7.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateAasScoreRequest {

    @JsonProperty("record_id")
    private Long recordId;

    @JsonProperty("date")
    private LocalDate date;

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
}
