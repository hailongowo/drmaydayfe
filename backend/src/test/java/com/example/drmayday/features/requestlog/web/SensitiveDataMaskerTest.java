package com.example.drmayday.features.requestlog.web;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SensitiveDataMaskerTest {

    private final ObjectMapper mapper = JsonMapper.builder().build();

    @Test
    void masksSensitiveJsonFieldsAtAnyDepth() {
        String body = "{\"phone\":\"0912\",\"password\":\"s3cret\",\"nested\":{\"refresh_token\":\"abc\"},"
                + "\"items\":[{\"otp\":\"123456\",\"name\":\"x\"}]}";

        String masked = SensitiveDataMasker.maskJson(mapper, body);

        assertFalse(masked.contains("s3cret"));
        assertFalse(masked.contains("abc"));
        assertFalse(masked.contains("123456"));
        assertTrue(masked.contains("\"phone\":\"0912\""));
        assertTrue(masked.contains("\"name\":\"x\""));
    }

    @Test
    void leavesNonJsonAndInvalidJsonUnchanged() {
        assertEquals("plain text", SensitiveDataMasker.maskJson(mapper, "plain text"));
        assertEquals("{broken", SensitiveDataMasker.maskJson(mapper, "{broken"));
    }

    @Test
    void keepsAuthorizationSchemeButHidesCredentials() {
        assertEquals("Bearer ***", SensitiveDataMasker.maskHeader("Authorization", "Bearer eyJabc"));
        assertEquals("***", SensitiveDataMasker.maskHeader("Cookie", "SESSION=1"));
        assertEquals("application/json", SensitiveDataMasker.maskHeader("Content-Type", "application/json"));
    }

    @Test
    void masksSensitiveQueryParameters() {
        assertEquals("page=1&signature=***&X-Amz-Credential=c",
                SensitiveDataMasker.maskQuery("page=1&signature=abc&X-Amz-Credential=c"));
    }
}
