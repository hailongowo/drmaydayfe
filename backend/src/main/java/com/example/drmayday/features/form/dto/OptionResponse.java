package com.example.drmayday.features.form.dto;

import com.example.drmayday.entity.QuestionOption;
import com.fasterxml.jackson.annotation.JsonProperty;

/** One answer choice in a question. */
public record OptionResponse(
        @JsonProperty("id") Long id,
        @JsonProperty("option_text") String optionText,
        @JsonProperty("option_value") String optionValue,
        @JsonProperty("order") Integer order,
        @JsonProperty("has_text_input") Boolean hasTextInput,
        @JsonProperty("trigger_image_upload") Boolean triggerImageUpload,
        @JsonProperty("image_upload_label") String imageUploadLabel
) {
    public static OptionResponse from(QuestionOption option) {
        return new OptionResponse(option.getOptionId(), option.getLabel(), option.getValue(),
                option.getDisplayOrder(), option.getAllowExtraText(), option.getRequiresPhoto(),
                option.getPhotoLabel());
    }
}
