package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Request body of TEMPLATES_UPDATE_QUESTION. Every field is optional. The setters remember which fields the body
 * carried, so the service can tell an absent field (keep) from an explicit {@code null} (clears the optional
 * fields, refused on the others, spec 0010 D9). {@code question_id}, {@code section_id} and unknown fields such as
 * {@code draft_response} in the body are ignored. {@code options} absent or null keeps every choice; a list is the
 * complete new list of choices.
 */
public class UpdateQuestionRequest {

    private String questionText;

    private String typeQuestion;

    @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
    private String placeholder;

    @PositiveOrZero(message = "INVALID_PARAMETER_VALUE")
    private Integer order;

    private Boolean required;

    private String parentQuestionId;

    private JsonNode showIfAnswer;

    private JsonNode conditionRules;

    private String helpText;

    private Boolean allowImage;

    @Valid
    @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
    private List<@NotNull(message = "MISSING_REQUIRED_PARAMETER") @Valid UpdateOptionRequest> options;

    @JsonIgnore
    private final Set<String> present = new HashSet<>();

    public String getQuestionText() {
        return questionText;
    }

    @JsonProperty("question_text")
    public void setQuestionText(String questionText) {
        this.questionText = questionText;
        present.add("question_text");
    }

    public String getTypeQuestion() {
        return typeQuestion;
    }

    @JsonProperty("type_question")
    public void setTypeQuestion(String typeQuestion) {
        this.typeQuestion = typeQuestion;
        present.add("type_question");
    }

    public String getPlaceholder() {
        return placeholder;
    }

    @JsonProperty("placeholder")
    public void setPlaceholder(String placeholder) {
        this.placeholder = placeholder;
        present.add("placeholder");
    }

    public Integer getOrder() {
        return order;
    }

    @JsonProperty("order")
    public void setOrder(Integer order) {
        this.order = order;
        present.add("order");
    }

    public Boolean getRequired() {
        return required;
    }

    @JsonProperty("is_required")
    public void setRequired(Boolean required) {
        this.required = required;
        present.add("is_required");
    }

    public String getParentQuestionId() {
        return parentQuestionId;
    }

    @JsonProperty("parent_question_id")
    public void setParentQuestionId(String parentQuestionId) {
        this.parentQuestionId = parentQuestionId;
        present.add("parent_question_id");
    }

    public JsonNode getShowIfAnswer() {
        return showIfAnswer;
    }

    /** A JSON null reaches this setter as a {@code NullNode}; it is stored as Java null, so the column gets SQL NULL. */
    @JsonProperty("show_if_answer")
    public void setShowIfAnswer(JsonNode showIfAnswer) {
        this.showIfAnswer = nullNodeToNull(showIfAnswer);
        present.add("show_if_answer");
    }

    public JsonNode getConditionRules() {
        return conditionRules;
    }

    /** Same as {@link #setShowIfAnswer}: JSON null becomes Java null. */
    @JsonProperty("condition_rules")
    public void setConditionRules(JsonNode conditionRules) {
        this.conditionRules = nullNodeToNull(conditionRules);
        present.add("condition_rules");
    }

    public String getHelpText() {
        return helpText;
    }

    @JsonProperty("help_text")
    public void setHelpText(String helpText) {
        this.helpText = helpText;
        present.add("help_text");
    }

    public Boolean getAllowImage() {
        return allowImage;
    }

    @JsonProperty("allow_image")
    public void setAllowImage(Boolean allowImage) {
        this.allowImage = allowImage;
        present.add("allow_image");
    }

    public List<UpdateOptionRequest> getOptions() {
        return options;
    }

    @JsonProperty("options")
    public void setOptions(List<UpdateOptionRequest> options) {
        this.options = options;
        present.add("options");
    }

    /** True when the body carried the JSON field, whatever its value. */
    public boolean has(String jsonField) {
        return present.contains(jsonField);
    }

    private static JsonNode nullNodeToNull(JsonNode node) {
        return node == null || node.isNull() || node.isMissingNode() ? null : node;
    }
}
