package com.example.drmayday.features.auth.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.auth.service.RefreshTokenService.RefreshTokenSession;
import com.example.drmayday.features.security.JwtProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.time.Duration;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RedisRefreshTokenServiceTest {

    private static final long SEVEN_DAYS_MS = 604_800_000L;
    private static final String TOKEN = "refresh-token-1";

    @Mock private StringRedisTemplate redisTemplate;
    @Mock private ValueOperations<String, String> valueOperations;

    private RedisRefreshTokenService service;

    @BeforeEach
    void setUp() {
        service = new RedisRefreshTokenService(redisTemplate,
                new JwtProperties("test-secret", 3_600_000L, SEVEN_DAYS_MS));
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOperations);
    }

    @Nested
    @DisplayName("AUTH_LOGIN / AUTH_REFRESH_TOKEN - issue")
    class IssueTests {

        @Test
        @DisplayName("[Happy Path] Issues a random token and stores only its hash with the configured TTL")
        void issue_storesHashedKeyWithTtl() {
            String token = service.issue(42L, 3L);

            ArgumentCaptor<String> key = ArgumentCaptor.forClass(String.class);
            verify(valueOperations).set(key.capture(), eq("42:3"), eq(Duration.ofMillis(SEVEN_DAYS_MS)));
            assertThat(token).hasSizeGreaterThanOrEqualTo(43); // 32 random bytes, base64url without padding
            assertThat(key.getValue()).startsWith(RedisRefreshTokenService.KEY_PREFIX).doesNotContain(token);
            assertThat(key.getValue().substring(RedisRefreshTokenService.KEY_PREFIX.length())).hasSize(64);
            assertThat(service.getExpirationSeconds()).isEqualTo(604_800L);
        }

        @Test
        @DisplayName("[Alternate Path] Two issued tokens are different")
        void issue_returnsUniqueTokens() {
            assertThat(service.issue(42L, 0L)).isNotEqualTo(service.issue(42L, 0L));
        }

        @Test
        @DisplayName("[Exception Path] Redis unavailable — fails with an internal error")
        void issue_redisDown_throwsInternalError() {
            org.mockito.Mockito.doThrow(new RedisConnectionFailureException("down"))
                    .when(valueOperations).set(anyString(), anyString(), any(Duration.class));

            assertThatThrownBy(() -> service.issue(42L, 0L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INTERNAL_SERVER_ERROR));
        }
    }

    @Nested
    @DisplayName("AUTH_REFRESH_TOKEN - consume")
    class ConsumeTests {

        @Test
        @DisplayName("[Happy Path] Known token — atomically deleted and its session returned")
        void consume_knownToken_returnsSessionAndDeletes() {
            when(valueOperations.getAndDelete(anyString())).thenReturn("42:3");

            Optional<RefreshTokenSession> session = service.consume(TOKEN);

            assertThat(session).contains(new RefreshTokenSession(42L, 3L));
            verify(valueOperations).getAndDelete(org.mockito.ArgumentMatchers.startsWith(RedisRefreshTokenService.KEY_PREFIX));
        }

        @Test
        @DisplayName("[Unhappy Path] Unknown, expired or already used token — empty")
        void consume_unknownToken_returnsEmpty() {
            when(valueOperations.getAndDelete(anyString())).thenReturn(null);

            assertThat(service.consume(TOKEN)).isEmpty();
        }

        @Test
        @DisplayName("[Unhappy Path] Blank token — empty without calling Redis")
        void consume_blankToken_returnsEmpty() {
            assertThat(service.consume(" ")).isEmpty();
            assertThat(service.consume(null)).isEmpty();
            verifyNoInteractions(redisTemplate);
        }

        @Test
        @DisplayName("[Exception Path] Malformed stored value — treated as invalid")
        void consume_malformedValue_returnsEmpty() {
            when(valueOperations.getAndDelete(anyString())).thenReturn("garbage");

            assertThat(service.consume(TOKEN)).isEmpty();
        }

        @Test
        @DisplayName("[Alternate Path] Same token hashes to the same key, so issue and consume match")
        void consume_usesSameKeyAsIssue() {
            String token = service.issue(42L, 0L);
            ArgumentCaptor<String> issuedKey = ArgumentCaptor.forClass(String.class);
            verify(valueOperations).set(issuedKey.capture(), anyString(), any(Duration.class));
            when(valueOperations.getAndDelete(issuedKey.getValue())).thenReturn("42:0");

            assertThat(service.consume(token)).contains(new RefreshTokenSession(42L, 0L));
        }
    }

    @Nested
    @DisplayName("AUTH_LOGOUT - revoke")
    class RevokeTests {

        @Test
        @DisplayName("[Happy Path] Token of the same user — deleted")
        void revoke_ownToken_deletes() {
            when(valueOperations.get(anyString())).thenReturn("42:0");

            service.revoke(TOKEN, 42L);

            verify(redisTemplate).delete(org.mockito.ArgumentMatchers.startsWith(RedisRefreshTokenService.KEY_PREFIX));
        }

        @Test
        @DisplayName("[Unhappy Path] Token of another user — left untouched")
        void revoke_otherUsersToken_keeps() {
            when(valueOperations.get(anyString())).thenReturn("99:0");

            service.revoke(TOKEN, 42L);

            verify(redisTemplate, never()).delete(anyString());
        }

        @Test
        @DisplayName("[Alternate Path] Already expired token — nothing to delete")
        void revoke_missingToken_noop() {
            when(valueOperations.get(anyString())).thenReturn(null);

            service.revoke(TOKEN, 42L);

            verify(redisTemplate, never()).delete(anyString());
        }
    }
}
