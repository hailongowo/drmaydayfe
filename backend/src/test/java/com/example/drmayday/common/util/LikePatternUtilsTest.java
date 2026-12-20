package com.example.drmayday.common.util;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class LikePatternUtilsTest {

    @Nested
    @DisplayName("toLowerContainsPattern")
    class ToLowerContainsPatternTests {

        @Test
        @DisplayName("[Happy Path] Chuẩn hóa chữ thường và bọc wildcard cho từ khóa thông thường")
        void toLowerContainsPattern_normalKeyword_lowercasesAndWraps() {
            assertThat(LikePatternUtils.toLowerContainsPattern("  Nguyen Van A "))
                    .isEqualTo("%nguyen van a%");
        }

        @Test
        @DisplayName("[Alternate Path] Trả về null khi từ khóa null hoặc chỉ có khoảng trắng")
        void toLowerContainsPattern_nullOrBlank_returnsNull() {
            assertThat(LikePatternUtils.toLowerContainsPattern(null)).isNull();
            assertThat(LikePatternUtils.toLowerContainsPattern("")).isNull();
            assertThat(LikePatternUtils.toLowerContainsPattern("   \t\n  ")).isNull();
        }

        @Test
        @DisplayName("[Happy Path] Escape các ký tự wildcard LIKE (%, _, \\)")
        void toLowerContainsPattern_wildcards_escapesSafely() {
            assertThat(LikePatternUtils.toLowerContainsPattern("%")).isEqualTo("%\\%%");
            assertThat(LikePatternUtils.toLowerContainsPattern("_")).isEqualTo("%\\_%");
            assertThat(LikePatternUtils.toLowerContainsPattern("\\")).isEqualTo("%\\\\%");
            assertThat(LikePatternUtils.toLowerContainsPattern("50%_test\\A"))
                    .isEqualTo("%50\\%\\_test\\\\a%");
        }
    }
}
