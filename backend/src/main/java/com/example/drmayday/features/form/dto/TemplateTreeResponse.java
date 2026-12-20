package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;
import java.util.List;

/** Response of TEMPLATES_GET_TEMPLATE_DETAIL: the template with its sections, questions and options. */
public record TemplateTreeResponse(
        @JsonProperty("code_template") String codeTemplate,
        @JsonProperty("name") String name,
        @JsonProperty("description") String description,
        @JsonProperty("version") String version,
        @JsonProperty("is_active") Boolean active,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("updated_at") OffsetDateTime updatedAt,
        @JsonProperty("sections") List<SectionTreeResponse> sections
) {
    public static TemplateTreeResponse of(TemplateResponse template, List<SectionTreeResponse> sections) {
        return new TemplateTreeResponse(template.codeTemplate(), template.name(), template.description(),
                template.version(), template.active(), template.createdAt(), template.updatedAt(), sections);
    }
}
