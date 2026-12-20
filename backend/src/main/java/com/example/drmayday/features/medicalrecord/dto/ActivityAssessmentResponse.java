package com.example.drmayday.features.medicalrecord.dto;

import com.example.drmayday.entity.DiseaseActivityAssessment;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ActivityAssessmentResponse {

    @JsonProperty("assessment_id")
    private Long assessmentId;

    @JsonProperty("exam_id")
    private Long examId;

    @JsonProperty("record_id")
    private Long recordId;

    @JsonProperty("record_type")
    private String recordType;

    @JsonProperty("has_seven_days_data")
    private Boolean hasSevenDaysData;

    @JsonProperty("assessor_id")
    private Long assessorId;

    @JsonProperty("assessor_name")
    private String assessorName;

    @JsonProperty("assessed_at")
    private OffsetDateTime assessedAt;

    @JsonProperty("hss7_wheal_without_medication")
    private Integer hss7WhealWithoutMedication;

    @JsonProperty("hss7_wheal_with_regular_medication")
    private Integer hss7WhealWithRegularMedication;

    @JsonProperty("hss7_wheal_with_irregular_medication")
    private Integer hss7WhealWithIrregularMedication;

    @JsonProperty("iss7_itch_without_medication")
    private Integer iss7ItchWithoutMedication;

    @JsonProperty("iss7_itch_with_regular_medication")
    private Integer iss7ItchWithRegularMedication;

    @JsonProperty("iss7_itch_with_irregular_medication")
    private Integer iss7ItchWithIrregularMedication;

    @JsonProperty("uas7_total_without_medication")
    private Integer uas7TotalWithoutMedication;

    @JsonProperty("uas7_total_with_regular_medication")
    private Integer uas7TotalWithRegularMedication;

    @JsonProperty("uas7_total_with_irregular_medication")
    private Integer uas7TotalWithIrregularMedication;

    @JsonProperty("notes")
    private String notes;

    public static ActivityAssessmentResponse from(
            DiseaseActivityAssessment entity, Long recordId, String assessorName) {
        return ActivityAssessmentResponse.builder()
                .assessmentId(entity.getDiseaseActivityAssessmentId())
                .examId(entity.getChronicVisitId())
                .recordId(recordId)
                .recordType("MAN")
                .hasSevenDaysData(entity.getHasSevenDaysData())
                .assessorId(entity.getAssessorId())
                .assessorName(assessorName)
                .assessedAt(entity.getAssessedAt())
                .hss7WhealWithoutMedication(toInt(entity.getHss7WhealWithoutMedication()))
                .hss7WhealWithRegularMedication(toInt(entity.getHss7WhealWithRegularMedication()))
                .hss7WhealWithIrregularMedication(toInt(entity.getHss7WhealWithIrregularMedication()))
                .iss7ItchWithoutMedication(toInt(entity.getIss7ItchWithoutMedication()))
                .iss7ItchWithRegularMedication(toInt(entity.getIss7ItchWithRegularMedication()))
                .iss7ItchWithIrregularMedication(toInt(entity.getIss7ItchWithIrregularMedication()))
                .uas7TotalWithoutMedication(toInt(entity.getUas7TotalWithoutMedication()))
                .uas7TotalWithRegularMedication(toInt(entity.getUas7TotalWithRegularMedication()))
                .uas7TotalWithIrregularMedication(toInt(entity.getUas7TotalWithIrregularMedication()))
                .notes(entity.getNotes())
                .build();
    }

    private static Integer toInt(Short value) {
        return value != null ? value.intValue() : null;
    }
}
