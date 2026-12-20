package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/**
 * One answer choice inside the TEMPLATES_UPDATE_QUESTION {@code options} list. With {@code id} it updates that
 * choice, without it a new choice is inserted. Unlike question fields, an element is a full description: the flags
 * {@code has_text_input} and {@code trigger_image_upload} left out become {@code false}, and
 * {@code image_upload_label} left out becomes NULL (spec 0010 D31).
 */
public record UpdateOptionRequest(
        @JsonProperty("id")
        Long id,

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
