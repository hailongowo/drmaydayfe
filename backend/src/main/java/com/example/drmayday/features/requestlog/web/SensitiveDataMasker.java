package com.example.drmayday.features.requestlog.web;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** Hides secrets (passwords, tokens, OTPs, signatures) before a request is logged. */
public final class SensitiveDataMasker {

    static final String MASK = "***";
    private static final Pattern SENSITIVE_KEY = Pattern.compile(
            "(?i).*(password|passwd|secret|token|otp|signature|authorization|cookie|api_key|apikey).*");
    private static final Set<String> SENSITIVE_HEADERS = Set.of("authorization", "cookie", "set-cookie", "x-api-key");

    private SensitiveDataMasker() {
    }

    static boolean isSensitiveKey(String key) {
        return key != null && SENSITIVE_KEY.matcher(key).matches();
    }

    /** Masks the value of a sensitive header, keeping the scheme of an Authorization header visible. */
    public static String maskHeader(String name, String value) {
        if (value == null || !SENSITIVE_HEADERS.contains(name.toLowerCase(Locale.ROOT))) {
            return value;
        }
        String trimmed = value.trim();
        int space = trimmed.indexOf(' ');
        return "authorization".equalsIgnoreCase(name) && space > 0 ? trimmed.substring(0, space) + " " + MASK : MASK;
    }

    /** Masks sensitive query parameters, e.g. {@code signature=abc} becomes {@code signature=***}. */
    public static String maskQuery(String query) {
        if (query == null || query.isEmpty()) {
            return query;
        }
        List<String> parts = new ArrayList<>();
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            String key = eq < 0 ? pair : pair.substring(0, eq);
            parts.add(eq >= 0 && isSensitiveKey(key) ? key + "=" + MASK : pair);
        }
        return String.join("&", parts);
    }

    /** Masks sensitive fields at any depth of a JSON text; text that is not JSON is returned unchanged. */
    public static String maskJson(ObjectMapper mapper, String body) {
        if (body == null || body.isBlank()) {
            return body;
        }
        String trimmed = body.trim();
        if (!(trimmed.startsWith("{") || trimmed.startsWith("["))) {
            return body;
        }
        try {
            JsonNode root = mapper.readTree(trimmed);
            mask(root);
            return mapper.writeValueAsString(root);
        } catch (RuntimeException ex) {
            return body;
        }
    }

    private static void mask(JsonNode node) {
        if (node instanceof ObjectNode object) {
            for (String name : new ArrayList<>(object.propertyNames())) {
                JsonNode child = object.get(name);
                if (isSensitiveKey(name) && child != null && !child.isNull() && !child.isContainer()) {
                    object.put(name, MASK);
                } else {
                    mask(child);
                }
            }
        } else if (node instanceof ArrayNode array) {
            array.forEach(SensitiveDataMasker::mask);
        }
    }
}
