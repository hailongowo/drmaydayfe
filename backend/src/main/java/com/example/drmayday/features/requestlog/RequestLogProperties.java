package com.example.drmayday.features.requestlog;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Request log settings (app.request-log.*). Logs live in Redis: the newest {@code maxEntries}
 * summaries in one list, each detail under its own key that expires after {@code detailTtlHours}.
 */
@ConfigurationProperties(prefix = "app.request-log")
public record RequestLogProperties(Boolean enabled, Integer maxEntries, Integer maxBodyChars, Integer detailTtlHours) {

    public RequestLogProperties {
        enabled = enabled == null || enabled;
        maxEntries = maxEntries == null || maxEntries < 1 ? 2000 : maxEntries;
        maxBodyChars = maxBodyChars == null || maxBodyChars < 0 ? 4000 : maxBodyChars;
        detailTtlHours = detailTtlHours == null || detailTtlHours < 1 ? 72 : detailTtlHours;
    }
}
