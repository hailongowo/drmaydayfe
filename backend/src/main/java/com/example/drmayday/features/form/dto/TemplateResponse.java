package com.example.drmayday.features.form.dto;

import com.example.drmayday.entity.FormTemplate;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

/** Response of TEMPLATES_CREATE_TEMPLATE. */
public record TemplateResponse(
        @JsonProperty("code_template") String codeTemplate,
        @JsonProperty("name") String name,
        @JsonProperty("description") String description,
        @JsonProperty("version") String version,
        @JsonProperty("is_active") Boolean active,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("updated_at") OffsetDateTime updatedAt
) {
    public static TemplateResponse from(FormTemplate template) {
        return new TemplateResponse(template.getTemplateId(), template.getName(), template.getDescription(),
                template.getVersion(), template.getActive(), template.getCreatedAt(), template.getUpdatedAt());
    }
}
