package com.example.drmayday.features.auth.service;

import java.util.Optional;

/**
 * Opaque, single-use refresh tokens kept in Redis (never in a database table).
 * Used by AUTH_LOGIN, AUTH_REFRESH_TOKEN and AUTH_LOGOUT.
 */
public interface RefreshTokenService {

    /** What a refresh token was issued for: the account and its token version at issue time. */
    record RefreshTokenSession(Long userId, long tokenVersion) {
    }

    /** Issues a new refresh token for the account; only its hash is stored. */
    String issue(Long userId, long tokenVersion);

    /**
     * Atomically removes the token and returns its session, so a token can be used only once even under
     * concurrent requests. Empty when the token is unknown, expired, already used or revoked.
     */
    Optional<RefreshTokenSession> consume(String refreshToken);

    /** Revokes the token if it belongs to {@code userId}; tokens of other users are left untouched. */
    void revoke(String refreshToken, Long userId);

    long getExpirationSeconds();
}
