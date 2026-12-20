package com.example.drmayday.features.media.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateAnswerImageRequest {

    @NotNull(message = "answer_id là bắt buộc")
    @Positive(message = "answer_id phải là số nguyên dương")
    @JsonProperty("answer_id")
    private Long answerId;

    @NotNull(message = "attachment_id là bắt buộc")
    @Positive(message = "attachment_id phải là số nguyên dương")
    @JsonProperty("attachment_id")
    private Long attachmentId;

    @Size(max = 255, message = "option_value không được vượt quá 255 ký tự")
    @JsonProperty("option_value")
    private String optionValue;
}
