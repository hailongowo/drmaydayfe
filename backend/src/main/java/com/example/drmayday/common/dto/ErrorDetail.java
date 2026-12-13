package com.example.drmayday.common.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/**
 * Optional, safe context that helps clients act on a public error code.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorDetail(
        @JsonProperty("field_errors") List<FieldViolation> fieldErrors,
        @JsonProperty("retry_after_seconds") Long retryAfterSeconds,
        @JsonProperty("max_bytes") Long maxBytes,
        @JsonProperty("allowed_types") List<String> allowedTypes,
        @JsonProperty("trace_id") String traceId
) {
    public record FieldViolation(String field, String reason) {
    }

    public static ErrorDetail fieldErrors(List<FieldViolation> fieldErrors) {
        return new ErrorDetail(List.copyOf(fieldErrors), null, null, null, null);
    }

    public static ErrorDetail traceId(String traceId) {
        return new ErrorDetail(null, null, null, null, traceId);
    }
}
