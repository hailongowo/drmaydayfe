package com.example.drmayday.features.medicalrecord.dto;

import com.example.drmayday.entity.PromsResult;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class PromsResponse {

    @JsonProperty("proms_id")
    private Long promsId;

    @JsonProperty("exam_id")
    private Long examId;

    @JsonProperty("record_id")
    private Long recordId;

    @JsonProperty("record_type")
    private String recordType;

    @JsonProperty("uct_score")
    private Integer uctScore;

    @JsonProperty("aect_score")
    private Integer aectScore;

    @JsonProperty("act_legacy_score")
    private Integer actLegacyScore;

    @JsonProperty("dlqi_score")
    private Integer dlqiScore;

    @JsonProperty("cu_q2ol_score")
    private BigDecimal cuQ2olScore;

    @JsonProperty("updated_at")
    private OffsetDateTime updatedAt;

    public static PromsResponse from(PromsResult entity, Long recordId) {
        return PromsResponse.builder()
                .promsId(entity.getPromsResultId())
                .examId(entity.getChronicVisitId())
                .recordId(recordId)
                .recordType("MAN")
                .uctScore(toInt(entity.getUctScore()))
                .aectScore(toInt(entity.getAectScore()))
                .actLegacyScore(toInt(entity.getActLegacyScore()))
                .dlqiScore(toInt(entity.getDlqiScore()))
                .cuQ2olScore(entity.getCuQ2olScore())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private static Integer toInt(Short value) {
        return value != null ? value.intValue() : null;
    }
}
