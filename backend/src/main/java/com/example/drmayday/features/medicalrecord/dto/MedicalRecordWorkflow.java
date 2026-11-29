package com.example.drmayday.features.medicalrecord.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

import java.time.OffsetDateTime;

public interface MedicalRecordWorkflow {
    record Summary(@JsonProperty("medical_record_id") Long recordId, String status,
                   @JsonProperty("patient_name") String patientName,
                   @JsonProperty("created_at") OffsetDateTime createdAt) {}

    record Assignment(@JsonProperty("record_id") String recordId,
                      @JsonProperty("assigned_doctor_id") String doctorId,
                      @JsonProperty("trang_thai") String status) {}

    record CompleteRequest(@NotBlank(message = "2003") String instructions) {}

    record Completion(@JsonProperty("record_id") String recordId, @JsonProperty("trang_thai") String status,
                      @JsonProperty("completed_at") OffsetDateTime completedAt, String instructions) {}
}
