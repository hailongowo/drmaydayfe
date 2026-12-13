package com.example.drmayday.features.auth.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.auth.service.RefreshTokenService;
import com.example.drmayday.features.security.JwtProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Stores refresh tokens as {@code auth:refresh-token:{sha256(token)} -> "userId:tokenVersion"} with a TTL.
 * The raw token is never persisted, so a Redis dump cannot be replayed.
 */
@Service
public class RedisRefreshTokenService implements RefreshTokenService {

    private static final Logger log = LoggerFactory.getLogger(RedisRefreshTokenService.class);
    static final String KEY_PREFIX = "auth:refresh-token:";
    private static final int TOKEN_BYTES = 32; // 256-bit random value
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final StringRedisTemplate redisTemplate;
    private final Duration ttl;

    public RedisRefreshTokenService(StringRedisTemplate redisTemplate, JwtProperties jwtProperties) {
        this.redisTemplate = redisTemplate;
        this.ttl = Duration.ofMillis(jwtProperties.refreshTokenExpirationMs());
    }

    @Override
    public String issue(Long userId, long tokenVersion) {
        byte[] randomBytes = new byte[TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(randomBytes);
        String refreshToken = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        try {
            redisTemplate.opsForValue().set(key(refreshToken), userId + ":" + tokenVersion, ttl);
        } catch (Exception ex) {
            log.error("Unable to store the refresh token in Redis for userId={}", userId, ex);
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR);
        }
        return refreshToken;
    }

    @Override
    public Optional<RefreshTokenSession> consume(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            return Optional.empty();
        }
        String value;
        try {
            value = redisTemplate.opsForValue().getAndDelete(key(refreshToken.trim()));
        } catch (Exception ex) {
            log.error("Unable to read the refresh token from Redis", ex);
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR);
        }
        return parse(value);
    }

    @Override
    public void revoke(String refreshToken, Long userId) {
        if (refreshToken == null || refreshToken.isBlank() || userId == null) {
            return;
        }
        String key = key(refreshToken.trim());
        try {
            Optional<RefreshTokenSession> session = parse(redisTemplate.opsForValue().get(key));
            if (session.isPresent() && userId.equals(session.get().userId())) {
                redisTemplate.delete(key);
            }
        } catch (Exception ex) {
            log.error("Unable to revoke the refresh token in Redis for userId={}", userId, ex);
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR);
        }
    }

    @Override
    public long getExpirationSeconds() {
        return ttl.toSeconds();
    }

    private static Optional<RefreshTokenSession> parse(String value) {
        if (value == null) {
            return Optional.empty();
        }
        int separator = value.indexOf(':');
        try {
            return Optional.of(new RefreshTokenSession(
                    Long.parseLong(value.substring(0, separator)),
                    Long.parseLong(value.substring(separator + 1))));
        } catch (RuntimeException ex) {
            log.warn("Ignoring a malformed refresh-token entry in Redis");
            return Optional.empty();
        }
    }

    private static String key(String refreshToken) {
        return KEY_PREFIX + sha256(refreshToken);
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }
}
