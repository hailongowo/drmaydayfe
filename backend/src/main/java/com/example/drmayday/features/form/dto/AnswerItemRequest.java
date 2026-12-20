package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import tools.jackson.databind.JsonNode;

/**
 * One answer in MEDICAL_RECORDS_CREATE_FORM_RECORD and MEDICAL_RECORDS_UPSERT_ANSWERS. The three value fields are raw
 * JSON on purpose: the answer writer decides, per question type, which of them may be present and what JSON type
 * each must have, so a wrong type becomes {@code ANSWER_INVALID} naming the question and never a parse failure.
 */
public record AnswerItemRequest(
        @JsonProperty("question_id")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String questionId,

        @JsonProperty("question_option_id")
        JsonNode questionOptionId,

        @JsonProperty("answer_text")
        JsonNode answerText,

        @JsonProperty("answer_value")
        JsonNode answerValue
) {
}
