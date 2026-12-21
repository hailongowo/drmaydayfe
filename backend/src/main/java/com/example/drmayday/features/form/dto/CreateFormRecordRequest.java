package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Request body of MEDICAL_RECORDS_CREATE_FORM_RECORD. Doctors and admins must send {@code patient_id}; patients' value is ignored.
 * {@code template_id} is optional: without it a plain record is created (e.g. a chronic record, which has no template yet)
 * and {@code answers} must then be left out.
 */
public record CreateFormRecordRequest(
        @JsonProperty("template_id")
        @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
        String templateId,

        @JsonProperty("loai_benh_an")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String recordType,

        @JsonProperty("patient_id")
        Long patientId,

        @JsonProperty("answers")
        @Valid
        @Size(max = 200, message = "INVALID_PARAMETER_VALUE")
        List<@NotNull(message = "MISSING_REQUIRED_PARAMETER") @Valid AnswerItemRequest> answers
) {
}
