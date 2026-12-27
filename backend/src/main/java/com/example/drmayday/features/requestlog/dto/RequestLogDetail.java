package com.example.drmayday.features.requestlog.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Map;

/**
 * Everything recorded about one request. Secrets are masked before storing: the Authorization
 * header and cookies, and JSON fields such as password or token. Bodies are cut to a size limit.
 */
public record RequestLogDetail(
        @JsonProperty("summary") RequestLogSummary summary,
        @JsonProperty("request_headers") Map<String, String> requestHeaders,
        @JsonProperty("request_content_type") String requestContentType,
        @JsonProperty("request_body") String requestBody,
        @JsonProperty("response_content_type") String responseContentType,
        @JsonProperty("response_body") String responseBody,
        @JsonProperty("stack_trace") String stackTrace) {
}
