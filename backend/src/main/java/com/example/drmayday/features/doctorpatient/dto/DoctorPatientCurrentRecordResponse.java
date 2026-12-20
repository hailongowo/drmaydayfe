package com.example.drmayday.features.doctorpatient.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;
import java.time.OffsetDateTime;

public record DoctorPatientCurrentRecordResponse(
        @JsonProperty("record_id") Long recordId,
        @JsonProperty("record_type") String recordType,
        @JsonProperty("status") String status,
        @JsonProperty("first_examination_at") OffsetDateTime firstExaminationAt,
        @JsonProperty("outpatient_treatment_start_date") LocalDate outpatientTreatmentStartDate,
        @JsonProperty("outpatient_treatment_end_date") LocalDate outpatientTreatmentEndDate,
        @JsonProperty("initial_clinic_diagnosis") String initialClinicDiagnosis,
        @JsonProperty("primary_diagnosis") String primaryDiagnosis,
        @JsonProperty("csu_subtype") String csuSubtype,
        @JsonProperty("latest_exam") LatestExamSummary latestExam,
        @JsonProperty("latest_uas7") LatestUas7Summary latestUas7,
        @JsonProperty("latest_uct") LatestUctSummary latestUct) {

    public record LatestExamSummary(
            @JsonProperty("exam_id") Long examId,
            @JsonProperty("visit_number") Integer visitNumber,
            @JsonProperty("exam_date") LocalDate examDate,
            @JsonProperty("status") String status,
            @JsonProperty("follow_up_diagnosis") String followUpDiagnosis,
            @JsonProperty("aas7_score") Integer aas7Score) {
    }

    public record LatestUas7Summary(
            @JsonProperty("exam_id") Long examId,
            @JsonProperty("assessed_at") OffsetDateTime assessedAt,
            @JsonProperty("uas7_total_without_medication") Integer uas7TotalWithoutMedication,
            @JsonProperty("uas7_total_with_regular_medication") Integer uas7TotalWithRegularMedication,
            @JsonProperty("uas7_total_with_irregular_medication") Integer uas7TotalWithIrregularMedication,
            @JsonProperty("latest_score") Integer latestScore) {
    }

    public record LatestUctSummary(
            @JsonProperty("exam_id") Long examId,
            @JsonProperty("updated_at") OffsetDateTime updatedAt,
            @JsonProperty("uct_score") Integer uctScore,
            @JsonProperty("aect_score") Integer aectScore,
            @JsonProperty("dlqi_score") Integer dlqiScore) {
    }
}
