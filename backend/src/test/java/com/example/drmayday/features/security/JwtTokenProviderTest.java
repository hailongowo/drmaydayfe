package com.example.drmayday.features.security;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtTokenProviderTest {

    private static final String SECRET = "test-secret-key-with-more-than-32-characters-for-hmac";
    private static final long USER_ID = 42L;
    private static final long PERSON_ID = 9L;
    private static final String VERSION_KEY = "jwt:user-version:42";

    @Mock
    private StringRedisTemplate redisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    private JwtTokenProvider jwtTokenProvider;

    @BeforeEach
    void setUp() {
        jwtTokenProvider = new JwtTokenProvider(
                new JwtProperties(SECRET, 3_600_000L, 604_800_000L),
                redisTemplate
        );
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOperations);
    }

    @Nested
    @DisplayName("rotateUserTokenVersion")
    class RotateUserTokenVersionTests {

        @Test
        @DisplayName("[Happy Path] Tăng version trong Redis nguyên tử và trả về version mới")
        void rotateUserTokenVersion_incrementsAndReturnsNewVersion() {
            when(valueOperations.increment(VERSION_KEY)).thenReturn(3L);

            assertEquals(3L, jwtTokenProvider.rotateUserTokenVersion(USER_ID));
        }

        @Test
        @DisplayName("[Unhappy Path] userId null ném USER_NOT_AUTHENTICATED")
        void rotateUserTokenVersion_nullUserId_throwsUnauthenticated() {
            AppException ex = assertThrows(AppException.class,
                    () -> jwtTokenProvider.rotateUserTokenVersion(null));
            assertEquals(ErrorCode.USER_NOT_AUTHENTICATED, ex.getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Redis trả null hoặc lỗi ném INTERNAL_SERVER_ERROR")
        void rotateUserTokenVersion_redisFailure_throwsInternalError() {
            when(valueOperations.increment(VERSION_KEY)).thenReturn(null);
            assertEquals(ErrorCode.INTERNAL_SERVER_ERROR,
                    assertThrows(AppException.class, () -> jwtTokenProvider.rotateUserTokenVersion(USER_ID)).getErrorCode());

            when(valueOperations.increment(VERSION_KEY)).thenThrow(new RuntimeException("redis down"));
            assertEquals(ErrorCode.INTERNAL_SERVER_ERROR,
                    assertThrows(AppException.class, () -> jwtTokenProvider.rotateUserTokenVersion(USER_ID)).getErrorCode());
        }
    }

    @Nested
    @DisplayName("parseAndValidateClaims")
    class ValidateTokenVersionTests {

        @Test
        @DisplayName("[Happy Path] Chấp nhận token có đúng tokenVersion hiện tại trong Redis")
        void parseAndValidateClaims_matchingVersion_succeeds() {
            String token = jwtTokenProvider.generateToken(USER_ID, PERSON_ID, "user", "0912345678", "benh_nhan", 2L);
            when(valueOperations.get(VERSION_KEY)).thenReturn("2");
            when(redisTemplate.hasKey(org.mockito.ArgumentMatchers.anyString())).thenReturn(false);

            Claims claims = jwtTokenProvider.parseAndValidateClaims(token);

            assertEquals("42", claims.getSubject());
            assertEquals(2, ((Number) claims.get("tokenVersion")).intValue());
        }

        @Test
        @DisplayName("[Unhappy Path] Từ chối token có tokenVersion khác version hiện tại kèm thông báo rõ ràng")
        void parseAndValidateClaims_mismatchedVersion_throwsTokenInvalidWithMessage() {
            String oldToken = jwtTokenProvider.generateToken(USER_ID, PERSON_ID, "user", "0912345678", "benh_nhan", 1L);
            when(valueOperations.get(VERSION_KEY)).thenReturn("2");

            AppException older = assertThrows(AppException.class,
                    () -> jwtTokenProvider.parseAndValidateClaims(oldToken));
            assertEquals(ErrorCode.TOKEN_INVALID, older.getErrorCode());
            assertEquals(
                    "Phiên đăng nhập đã hết hiệu lực do tài khoản được đăng nhập trên thiết bị khác hoặc mật khẩu đã thay đổi",
                    older.getCustomMessage());

            String futureToken = jwtTokenProvider.generateToken(USER_ID, PERSON_ID, "user", "0912345678", "benh_nhan", 5L);
            AppException mismatched = assertThrows(AppException.class,
                    () -> jwtTokenProvider.parseAndValidateClaims(futureToken));
            assertEquals(ErrorCode.TOKEN_INVALID, mismatched.getErrorCode());
        }
    }
}
