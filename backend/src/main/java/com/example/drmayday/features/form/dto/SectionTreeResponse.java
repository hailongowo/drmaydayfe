package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/** A section with its questions, inside the template tree of TEMPLATES_GET_TEMPLATE_DETAIL. */
public record SectionTreeResponse(
        @JsonProperty("section_id") Long sectionId,
        @JsonProperty("template_id") String templateId,
        @JsonProperty("title") String title,
        @JsonProperty("order") Integer order,
        @JsonProperty("is_required") Boolean required,
        @JsonProperty("filled_by") String filledBy,
        @JsonProperty("questions") List<QuestionResponse> questions
) {
    public static SectionTreeResponse of(SectionResponse section, List<QuestionResponse> questions) {
        return new SectionTreeResponse(section.sectionId(), section.templateId(), section.title(),
                section.order(), section.required(), section.filledBy(), questions);
    }
}
