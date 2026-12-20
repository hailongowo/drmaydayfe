package com.example.drmayday.common.util;

import java.util.Locale;

/**
 * Helpers for building escaped SQL LIKE patterns without passing null String parameters into LOWER().
 */
public final class LikePatternUtils {

    public static final char ESCAPE_CHAR = '\\';

    private LikePatternUtils() {
    }

    /**
     * Converts a search keyword into a lowercase contains pattern ({@code %keyword%}) with wildcard characters escaped.
     *
     * @param keyword raw search keyword
     * @return escaped lowercase pattern, or {@code null} when the keyword is null or blank
     */
    public static String toLowerContainsPattern(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return null;
        }
        String normalized = keyword.trim().toLowerCase(Locale.ROOT);
        StringBuilder escaped = new StringBuilder(normalized.length() + 4);
        escaped.append('%');
        for (int i = 0; i < normalized.length(); i++) {
            char ch = normalized.charAt(i);
            if (ch == ESCAPE_CHAR || ch == '%' || ch == '_') {
                escaped.append(ESCAPE_CHAR);
            }
            escaped.append(ch);
        }
        escaped.append('%');
        return escaped.toString();
    }
}
