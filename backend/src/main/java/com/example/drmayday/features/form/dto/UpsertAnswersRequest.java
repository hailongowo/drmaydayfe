package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Request body of MEDICAL_RECORDS_UPSERT_ANSWERS: one to 200 answers. */
public record UpsertAnswersRequest(
        @JsonProperty("answers")
        @Valid
        @NotEmpty(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 200, message = "INVALID_PARAMETER_VALUE")
        List<@NotNull(message = "MISSING_REQUIRED_PARAMETER") @Valid AnswerItemRequest> answers
) {
}
