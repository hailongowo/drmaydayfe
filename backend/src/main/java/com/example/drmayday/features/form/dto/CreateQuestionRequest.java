package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

import java.util.List;

/**
 * Request body of TEMPLATES_CREATE_QUESTION. The id format, question type, options per type and JSON
 * objects are checked by the service. Unknown fields such as draft_response are ignored.
 */
public record CreateQuestionRequest(
        @JsonProperty("question_id")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String questionId,

        @JsonProperty("question_text")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String questionText,

        @JsonProperty("type_question")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String typeQuestion,

        @JsonProperty("order")
        @NotNull(message = "MISSING_REQUIRED_PARAMETER")
        @PositiveOrZero(message = "INVALID_PARAMETER_VALUE")
        Integer order,

        @JsonProperty("placeholder")
        @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
        String placeholder,

        @JsonProperty("is_required")
        Boolean required,

        @JsonProperty("parent_question_id")
        String parentQuestionId,

        @JsonProperty("show_if_answer")
        JsonNode showIfAnswer,

        @JsonProperty("condition_rules")
        JsonNode conditionRules,

        @JsonProperty("help_text")
        String helpText,

        @JsonProperty("allow_image")
        Boolean allowImage,

        @JsonProperty("options")
        @Valid
        @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
        List<@NotNull(message = "MISSING_REQUIRED_PARAMETER") @Valid CreateOptionRequest> options
) {
}
