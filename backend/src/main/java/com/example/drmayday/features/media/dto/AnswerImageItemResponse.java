package com.example.drmayday.features.media.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class AnswerImageItemResponse {

    @JsonProperty("id")
    private Long id;

    @JsonProperty("option_value")
    private String optionValue;

    @JsonProperty("attachment")
    private AttachmentDetail attachment;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class AttachmentDetail {

        @JsonProperty("attachment_id")
        private Long attachmentId;

        @JsonProperty("file_url")
        private String fileUrl;

        @JsonProperty("file_name")
        private String fileName;
    }
}
