package com.example.drmayday.features.media.service.impl;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LocalFileUrlSignerTest {

    private static final Instant NOW = Instant.parse("2026-12-13T05:00:00Z");

    private static LocalFileUrlSigner signerAt(Instant instant) {
        return new LocalFileUrlSigner("test-secret", 15, Clock.fixed(instant, ZoneOffset.UTC));
    }

    private static String expires(String query) {
        return query.substring("expires=".length(), query.indexOf('&'));
    }

    private static String signature(String query) {
        return query.substring(query.indexOf("signature=") + "signature=".length());
    }

    @Nested
    @DisplayName("signQuery / isValid")
    class SignAndVerify {

        @Test
        @DisplayName("[Happy Path] Link vừa ký hợp lệ, hết hạn sau đúng 15 phút")
        void freshlySignedQuery_isValid() {
            LocalFileUrlSigner signer = signerAt(NOW);
            String query = signer.signQuery("a.png");

            assertEquals(String.valueOf(NOW.plusSeconds(900).getEpochSecond()), expires(query));
            assertTrue(signer.isValid("a.png", expires(query), signature(query)));
        }

        @Test
        @DisplayName("[Alternate Path] Vẫn hợp lệ tại đúng thời điểm hết hạn")
        void atExpiryInstant_isStillValid() {
            String query = signerAt(NOW).signQuery("a.png");

            assertTrue(signerAt(NOW.plusSeconds(900)).isValid("a.png", expires(query), signature(query)));
        }

        @Test
        @DisplayName("[Unhappy Path] Quá hạn 1 giây thì bị từ chối")
        void afterExpiry_isRejected() {
            String query = signerAt(NOW).signQuery("a.png");

            assertFalse(signerAt(NOW.plusSeconds(901)).isValid("a.png", expires(query), signature(query)));
        }

        @Test
        @DisplayName("[Unhappy Path] Tự kéo dài expires làm chữ ký không còn khớp")
        void extendedExpires_isRejected() {
            LocalFileUrlSigner signer = signerAt(NOW);
            String query = signer.signQuery("a.png");
            String extended = String.valueOf(Long.parseLong(expires(query)) + 3600);

            assertFalse(signer.isValid("a.png", extended, signature(query)));
        }

        @Test
        @DisplayName("[Unhappy Path] Chữ ký của tệp khác, chữ ký sai, hoặc ký bằng secret khác đều bị từ chối")
        void wrongFileOrSignatureOrSecret_isRejected() {
            LocalFileUrlSigner signer = signerAt(NOW);
            String query = signer.signQuery("a.png");
            LocalFileUrlSigner otherSecret = new LocalFileUrlSigner("other", 15, Clock.fixed(NOW, ZoneOffset.UTC));

            assertFalse(signer.isValid("b.png", expires(query), signature(query)));
            assertFalse(signer.isValid("a.png", expires(query), signature(query) + "x"));
            assertFalse(otherSecret.isValid("a.png", expires(query), signature(query)));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu tham số hoặc expires không phải số thì bị từ chối")
        void missingOrMalformedParameters_areRejected() {
            LocalFileUrlSigner signer = signerAt(NOW);
            String query = signer.signQuery("a.png");

            assertFalse(signer.isValid("a.png", null, signature(query)));
            assertFalse(signer.isValid("a.png", expires(query), null));
            assertFalse(signer.isValid(null, expires(query), signature(query)));
            assertFalse(signer.isValid("a.png", "soon", signature(query)));
        }
    }

    @Nested
    @DisplayName("Configuration")
    class Configuration {

        @Test
        @DisplayName("[Exception Path] Secret rỗng hoặc thời hạn ngoài 1 phút..7 ngày thì không khởi tạo được")
        void invalidConfiguration_throws() {
            Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);

            assertThrows(IllegalStateException.class, () -> new LocalFileUrlSigner(" ", 15, clock));
            assertThrows(IllegalStateException.class, () -> new LocalFileUrlSigner("s", 0, clock));
            assertThrows(IllegalStateException.class, () -> new LocalFileUrlSigner("s", 7 * 24 * 60 + 1, clock));
        }
    }
}
