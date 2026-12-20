package com.example.drmayday.features.form.dto;

import com.example.drmayday.entity.FormQuestion;
import com.example.drmayday.entity.QuestionOption;
import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.JsonNode;

import java.util.List;

/** A question with its options; the same shape in the template tree and in TEMPLATES_CREATE_QUESTION. */
public record QuestionResponse(
        @JsonProperty("question_id") String questionId,
        @JsonProperty("section_id") Long sectionId,
        @JsonProperty("question_text") String questionText,
        @JsonProperty("type_question") String typeQuestion,
        @JsonProperty("placeholder") String placeholder,
        @JsonProperty("order") Integer order,
        @JsonProperty("is_required") Boolean required,
        @JsonProperty("parent_question_id") String parentQuestionId,
        @JsonProperty("show_if_answer") JsonNode showIfAnswer,
        @JsonProperty("condition_rules") JsonNode conditionRules,
        @JsonProperty("help_text") String helpText,
        @JsonProperty("allow_image") Boolean allowImage,
        @JsonProperty("options") List<OptionResponse> options
) {
    /** Builds the response; options must already be sorted. Never leaves {@code options} null. */
    public static QuestionResponse from(FormQuestion question, List<QuestionOption> sortedOptions) {
        List<OptionResponse> options = sortedOptions == null ? List.of()
                : sortedOptions.stream().map(OptionResponse::from).toList();
        return new QuestionResponse(question.getQuestionId(), question.getSectionId(), question.getContent(),
                question.getQuestionType(), question.getPlaceholder(), question.getDisplayOrder(),
                question.getRequired(), question.getParentQuestionId(), question.getDisplayCondition(),
                question.getConditionRule(), question.getHelpText(), question.getAllowPhoto(), options);
    }
}
