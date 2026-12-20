package com.example.drmayday.features.form.dto;

import com.example.drmayday.entity.FormAnswer;
import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.JsonNode;

import java.time.OffsetDateTime;

/** One stored answer in MEDICAL_RECORDS_GET_ANSWERS. Every field is always present, {@code null} when empty. */
public record AnswerResponse(
        @JsonProperty("id") Long id,
        @JsonProperty("medical_record_id") Long medicalRecordId,
        @JsonProperty("question_id") String questionId,
        @JsonProperty("question_option_id") Long questionOptionId,
        @JsonProperty("answer_text") String answerText,
        @JsonProperty("answer_value") JsonNode answerValue,
        @JsonProperty("answered_by") Long answeredBy,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("updated_at") OffsetDateTime updatedAt
) {
    public static AnswerResponse from(FormAnswer answer) {
        return new AnswerResponse(answer.getAnswerId(), answer.getMedicalRecordId(), answer.getQuestionId(),
                answer.getOptionId(), answer.getAnswerText(), answer.getAnswerValue(),
                answer.getAnsweredByAccountId(), answer.getCreatedAt(), answer.getUpdatedAt());
    }
}
