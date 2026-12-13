package com.example.drmayday.features.media.service.impl;

import com.example.drmayday.features.media.config.StorageProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;

/**
 * Signs and verifies download links for files kept on the local disk, the local counterpart of MinIO presigned URLs:
 * {@code signature = base64url(HMAC-SHA256(secret, "local-file:" + fileName + ":" + expires))}.
 */
@Component
@ConditionalOnProperty(prefix = "app.storage", name = "provider", havingValue = "local", matchIfMissing = true)
public class LocalFileUrlSigner {

    private static final String ALGORITHM = "HmacSHA256";
    private static final Duration MAX_EXPIRY = Duration.ofDays(7);

    private final SecretKeySpec key;
    private final Duration expiry;
    private final Clock clock;

    @Autowired
    public LocalFileUrlSigner(StorageProperties storageProperties) {
        this(storageProperties.local().signingSecret(),
                storageProperties.local().signedUrlExpiryMinutes(),
                Clock.systemUTC());
    }

    public LocalFileUrlSigner(String secret, long expiryMinutes, Clock clock) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("app.storage.local.signing-secret must not be blank");
        }
        Duration duration = Duration.ofMinutes(expiryMinutes);
        if (duration.isNegative() || duration.isZero() || duration.compareTo(MAX_EXPIRY) > 0) {
            throw new IllegalStateException("app.storage.local.signed-url-expiry-minutes must be between 1 and 10080");
        }
        this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), ALGORITHM);
        this.expiry = duration;
        this.clock = clock;
    }

    /** Query string ({@code expires=...&signature=...}) granting read access to {@code fileName} until expiry. */
    public String signQuery(String fileName) {
        long expires = clock.instant().plus(expiry).getEpochSecond();
        return "expires=" + expires + "&signature=" + signature(fileName, expires);
    }

    /** True when the signature matches {@code fileName} and {@code expires}, and the link has not expired yet. */
    public boolean isValid(String fileName, String expires, String signature) {
        if (fileName == null || expires == null || signature == null) {
            return false;
        }
        long expiresAt;
        try {
            expiresAt = Long.parseLong(expires);
        } catch (NumberFormatException ex) {
            return false;
        }
        if (clock.instant().getEpochSecond() > expiresAt) {
            return false;
        }
        byte[] expected = signature(fileName, expiresAt).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, signature.getBytes(StandardCharsets.US_ASCII));
    }

    private String signature(String fileName, long expires) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(key);
            byte[] digest = mac.doFinal(("local-file:" + fileName + ":" + expires).getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("HmacSHA256 is not available", ex);
        }
    }
}
