package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/** Request body of TEMPLATES_CREATE_SECTION. */
public record CreateSectionRequest(
        @JsonProperty("title")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
        String title,

        @JsonProperty("order")
        @NotNull(message = "MISSING_REQUIRED_PARAMETER")
        @PositiveOrZero(message = "INVALID_PARAMETER_VALUE")
        Integer order,

        @JsonProperty("is_required")
        Boolean required,

        @JsonProperty("filled_by")
        String filledBy
) {
}
