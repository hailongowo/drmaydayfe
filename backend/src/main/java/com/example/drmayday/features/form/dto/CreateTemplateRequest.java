package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request body of TEMPLATES_CREATE_TEMPLATE. The id format is checked by the service after trimming. */
public record CreateTemplateRequest(
        @JsonProperty("code_template")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        String codeTemplate,

        @JsonProperty("name")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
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
