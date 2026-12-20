package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/** One answer choice inside the TEMPLATES_CREATE_QUESTION request. */
public record CreateOptionRequest(
        @JsonProperty("option_text")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
        String optionText,

        @JsonProperty("option_value")
        @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
        @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
        String optionValue,

        @JsonProperty("order")
        @NotNull(message = "MISSING_REQUIRED_PARAMETER")
        @PositiveOrZero(message = "INVALID_PARAMETER_VALUE")
        Integer order,

        @JsonProperty("has_text_input")
        Boolean hasTextInput,

        @JsonProperty("trigger_image_upload")
        Boolean triggerImageUpload,

        @JsonProperty("image_upload_label")
        @Size(max = 255, message = "INVALID_PARAMETER_VALUE")
        String imageUploadLabel
) {
}
