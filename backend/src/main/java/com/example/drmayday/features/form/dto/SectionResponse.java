package com.example.drmayday.features.form.dto;

import com.example.drmayday.entity.FormSection;
import com.fasterxml.jackson.annotation.JsonProperty;

/** A template section, as returned by TEMPLATES_CREATE_SECTION. */
public record SectionResponse(
        @JsonProperty("section_id") Long sectionId,
        @JsonProperty("template_id") String templateId,
        @JsonProperty("title") String title,
        @JsonProperty("order") Integer order,
        @JsonProperty("is_required") Boolean required,
        @JsonProperty("filled_by") String filledBy
) {
    public static SectionResponse from(FormSection section) {
        return new SectionResponse(section.getSectionId(), section.getTemplateId(), section.getTitle(),
                section.getDisplayOrder(), section.getRequired(), section.getFilledBy());
    }
}
