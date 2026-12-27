package com.example.drmayday.features.requestlog.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

/** One row of the request log list. */
public record RequestLogSummary(
        @JsonProperty("id") String id,
        @JsonProperty("timestamp") OffsetDateTime timestamp,
        @JsonProperty("method") String method,
        @JsonProperty("path") String path,
        @JsonProperty("query") String query,
        @JsonProperty("status") int status,
        @JsonProperty("response_code") String responseCode,
        @JsonProperty("duration_ms") long durationMs,
        @JsonProperty("user_id") Long userId,
        @JsonProperty("role") String role,
        @JsonProperty("client_ip") String clientIp,
        @JsonProperty("error_type") String errorType,
        @JsonProperty("error_message") String errorMessage) {
}
