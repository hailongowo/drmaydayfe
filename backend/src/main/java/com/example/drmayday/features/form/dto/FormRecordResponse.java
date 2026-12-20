package com.example.drmayday.features.form.dto;

import com.example.drmayday.entity.MedicalRecord;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

/** Response of MEDICAL_RECORDS_CREATE_FORM_RECORD. Every field is always present, {@code null} when empty. */
public record FormRecordResponse(
        @JsonProperty("medical_record_id") Long medicalRecordId,
        @JsonProperty("patient_id") Long patientId,
        @JsonProperty("record_type") String recordType,
        @JsonProperty("template_id") String templateId,
        @JsonProperty("assigned_doctor_id") Long assignedDoctorId,
        @JsonProperty("created_by") Long createdBy,
        @JsonProperty("status") String status,
        @JsonProperty("instructions") String instructions,
        @JsonProperty("created_at") OffsetDateTime createdAt
) {
    public static FormRecordResponse from(MedicalRecord record) {
        return new FormRecordResponse(record.getMedicalRecordId(), record.getPatientId(),
                record.getMedicalRecordType(), record.getTemplateId(), record.getAssignedDoctorId(),
                record.getCreatedByAccountId(), record.getStatus(), record.getInstructions(), record.getCreatedAt());
    }
}
