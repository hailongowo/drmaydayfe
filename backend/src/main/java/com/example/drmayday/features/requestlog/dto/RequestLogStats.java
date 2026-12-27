package com.example.drmayday.features.requestlog.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/** Counts over the requests currently kept in the log. */
public record RequestLogStats(
        @JsonProperty("total") long total,
        @JsonProperty("success") long success,
        @JsonProperty("client_errors") long clientErrors,
        @JsonProperty("server_errors") long serverErrors,
        @JsonProperty("average_duration_ms") long averageDurationMs,
        @JsonProperty("top_failing_paths") List<PathCount> topFailingPaths) {

    public record PathCount(@JsonProperty("path") String path, @JsonProperty("count") long count) {
    }
}
