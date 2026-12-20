package com.example.drmayday.features.medicalrecord.dto;

import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.PreVisitReport;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PreVisitReportResponse {

    @JsonProperty("report_id")
    private Long reportId;

    /** The chronic exam that scheduled the follow-up this report prepares. */
    @JsonProperty("exam_id")
    private Long examId;

    @JsonProperty("record_id")
    private Long recordId;

    @JsonProperty("follow_up_date")
    private LocalDate followUpDate;

    @JsonProperty("medication_adherence")
    private String medicationAdherence;

    @JsonProperty("non_adherence_reasons")
    private List<String> nonAdherenceReasons;

    @JsonProperty("non_adherence_other_reason")
    private String nonAdherenceOtherReason;

    @JsonProperty("has_side_effects")
    private Boolean hasSideEffects;

    @JsonProperty("side_effects_description")
    private String sideEffectsDescription;

    @JsonProperty("treatment_response")
    private String treatmentResponse;

    @JsonProperty("question_for_doctor")
    private String questionForDoctor;

    /** True once the record has a later exam: the patient can no longer change the report. */
    @JsonProperty("locked")
    private boolean locked;

    @JsonProperty("created_at")
    private OffsetDateTime createdAt;

    @JsonProperty("updated_at")
    private OffsetDateTime updatedAt;

    public static PreVisitReportResponse from(PreVisitReport report, MedicalVisit visit, boolean locked) {
        return PreVisitReportResponse.builder()
                .reportId(report.getPreVisitReportId())
                .examId(report.getMedicalVisitId())
                .recordId(visit.getMedicalRecordId())
                .followUpDate(visit.getFollowUpDate())
                .medicationAdherence(report.getMedicationAdherence())
                .nonAdherenceReasons(report.getNonAdherenceReasons())
                .nonAdherenceOtherReason(report.getNonAdherenceOtherReason())
                .hasSideEffects(report.getHasSideEffects())
                .sideEffectsDescription(report.getSideEffectsDescription())
                .treatmentResponse(report.getTreatmentResponse())
                .questionForDoctor(report.getQuestionForDoctor())
                .locked(locked)
                .createdAt(report.getCreatedAt())
                .updatedAt(report.getUpdatedAt())
                .build();
    }
}
