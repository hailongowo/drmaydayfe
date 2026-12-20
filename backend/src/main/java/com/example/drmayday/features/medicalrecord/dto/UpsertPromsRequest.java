package com.example.drmayday.features.medicalrecord.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpsertPromsRequest {

    @JsonProperty("exam_id")
    @JsonAlias({"examId", "ma_phien_kham", "ma_phien_kham_man"})
    private Long examId;

    @JsonProperty("uct_score")
    @JsonAlias({"uctScore", "uct_diem"})
    private Integer uctScore;

    @JsonProperty("aect_score")
    @JsonAlias({"aectScore", "aect_diem"})
    private Integer aectScore;

    @JsonProperty("act_legacy_score")
    @JsonAlias({"actLegacyScore", "act_diem_legacy", "act_score"})
    private Integer actLegacyScore;

    @JsonProperty("dlqi_score")
    @JsonAlias({"dlqiScore", "dlqi_diem"})
    private Integer dlqiScore;

    @JsonProperty("cu_q2ol_score")
    @JsonAlias({"cuQ2olScore", "cu_q2ol_diem"})
    private BigDecimal cuQ2olScore;
}
