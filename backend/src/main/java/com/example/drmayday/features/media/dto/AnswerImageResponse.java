package com.example.drmayday.features.media.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class AnswerImageResponse {

    @JsonProperty("answer_image_id")
    private Long answerImageId;

    @JsonProperty("answer_id")
    private Long answerId;

    @JsonProperty("attachment_id")
    private Long attachmentId;

    @JsonProperty("option_value")
    private String optionValue;

    @JsonProperty("file_url")
    private String fileUrl;

    @JsonProperty("created_at")
    private OffsetDateTime createdAt;
}
