package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.HashSet;
import java.util.Set;

/**
 * Request body of TEMPLATES_UPDATE_SECTION. Every field is optional. The setters remember which fields the body
 * carried, so the service can tell an absent field (keep) from an explicit {@code null} (refused on all four
 * fields, spec 0010 D9). {@code section_id} and {@code template_id} in the body are ignored.
 */
public class UpdateSectionRequest {

    @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
    private String title;

    @PositiveOrZero(message = "INVALID_PARAMETER_VALUE")
    private Integer order;

    private Boolean required;

    private String filledBy;

    @JsonIgnore
    private final Set<String> present = new HashSet<>();

    public String getTitle() {
        return title;
    }

    @JsonProperty("title")
    public void setTitle(String title) {
        this.title = title;
        present.add("title");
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

    public String getFilledBy() {
        return filledBy;
    }

    @JsonProperty("filled_by")
    public void setFilledBy(String filledBy) {
        this.filledBy = filledBy;
        present.add("filled_by");
    }

    /** True when the body carried the JSON field, whatever its value. */
    public boolean has(String jsonField) {
        return present.contains(jsonField);
    }
}
