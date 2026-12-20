package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Size;

/** Request body of TEMPLATES_UPDATE_TEMPLATE. Every field is optional; an omitted or null field stays unchanged. */
public record UpdateTemplateRequest(
        @JsonProperty("name")
        @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
        String name,

        @JsonProperty("description")
        String description,

        @JsonProperty("version")
        @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
        String version,

        @JsonProperty("is_active")
        Boolean active
) {
}
