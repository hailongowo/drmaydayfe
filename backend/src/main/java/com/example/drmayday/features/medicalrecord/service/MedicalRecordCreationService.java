package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.entity.MedicalRecord;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * The one place that inserts a medical record and its empty CAP or MAN subtype. Both create APIs (the fixed form
 * record and the dynamic form record) go through it, so they share the open record rule and its patient lock.
 */
public interface MedicalRecordCreationService {

    /**
     * Locks the patient row, refuses a patient that already has an open record, then saves the record and its subtype.
     * Joins the caller's transaction, so a later failure rolls everything back.
     *
     * @throws com.example.drmayday.common.exception.AppException {@code PATIENT_PROFILE_NOT_FOUND} when the patient is
     *         gone, {@code PATIENT_ALREADY_HAS_ACTIVE_RECORD} when a record is neither completed nor cancelled
     */
    MedicalRecord create(NewMedicalRecord command);

    /** Everything needed to insert a record. The caller has already validated the values. */
    @Builder
    record NewMedicalRecord(
            Long patientId,
            String type,
            String status,
            String templateId,
            Long assignedDoctorId,
            Long createdByAccountId,
            String referringFacilityDiagnosis,
            String initialClinicDiagnosis,
            BigDecimal onsetDurationWeeks,
            OffsetDateTime firstVisitAt,
            LocalDate outpatientTreatmentStartDate,
            LocalDate outpatientTreatmentEndDate,
            String insuranceTreatmentOutcome,
            String familyHistory,
            String familyHistoryDescription,
            Boolean treatedBeforeVisit) {
    }
}
