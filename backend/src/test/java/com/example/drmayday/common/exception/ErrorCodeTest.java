package com.example.drmayday.common.exception;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.dto.ErrorDetail;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ErrorCodeTest {

    private static final Map<String, String> EXPECTED_CODES = Map.ofEntries(
            Map.entry("1000", "OK"),
            Map.entry("1001", "Request contains invalid fields"),
            Map.entry("1002", "Authentication is required"),
            Map.entry("1003", "Access is denied"),
            Map.entry("1004", "Resource was not found"),
            Map.entry("1005", "Request conflicts with the current resource state"),
            Map.entry("1006", "Too many requests"),
            Map.entry("1007", "Invalid username/phone number or password"),
            Map.entry("1008", "Verification failed or expired"),
            Map.entry("1009", "File exceeds the allowed size"),
            Map.entry("1010", "Media type is not supported"),
            Map.entry("1011", "Service is temporarily unavailable"),
            Map.entry("1012", "An unexpected error occurred")
    );

    @Nested
    @DisplayName("Public response code catalog")
    class PublicCodeTests {

        @Test
        @DisplayName("[Happy Path] Publishes exactly thirteen four-digit codes")
        void standardResponseCode_containsExactlyThirteenCodes() {
            assertEquals(EXPECTED_CODES.size(), StandardResponseCode.values().length);
            assertEquals(StandardResponseCode.values().length, StandardResponseCode.class.getFields().length);
            for (StandardResponseCode code : StandardResponseCode.values()) {
                assertTrue(code.getCode().matches("\\d{4}"));
                assertEquals(EXPECTED_CODES.get(code.getCode()), code.getMessage());
            }
        }

        @Test
        @DisplayName("[Happy Path] Every domain error maps to a public code and HTTP status")
        void everyErrorCode_mapsToPublicCodeAndHttpStatus() {
            for (ErrorCode errorCode : ErrorCode.values()) {
                assertNotNull(errorCode.getStandardCode());
                assertTrue(EXPECTED_CODES.containsKey(errorCode.getCode()),
                        errorCode.name() + " mapped to unknown code " + errorCode.getCode());
                assertEquals(EXPECTED_CODES.get(errorCode.getCode()), errorCode.getStandardMessage());
                assertNotNull(errorCode.getMessage());
                assertFalse(errorCode.getMessage().isBlank());
                assertNotNull(errorCode.getHttpStatus());
            }
        }

        @Test
        @DisplayName("[Happy Path] Login credentials and refresh verification map to distinct client actions")
        void authenticationErrors_mapToDistinctCodes() {
            assertEquals("1007", ErrorCode.PASSWORD_INCORRECT.getCode());
            assertEquals("1008", ErrorCode.REFRESH_TOKEN_INVALID.getCode());
            assertEquals("1002", ErrorCode.TOKEN_INVALID.getCode());
            assertEquals("1006", ErrorCode.PASSWORD_RESET_RATE_LIMIT_EXCEEDED.getCode());
        }

        @Test
        @DisplayName("[Happy Path] Signed-file access and storage failures use public codes")
        void mediaErrors_mapToPublicCodes() {
            assertEquals("1003", ErrorCode.FILE_URL_SIGNATURE_INVALID.getCode());
            assertEquals("1012", ErrorCode.UPLOAD_FILE_FAILED.getCode());
        }

        @Test
        @DisplayName("[Happy Path] Missing resources and unmet state preconditions use distinct codes")
        void resourceAndStateErrors_mapToDifferentCodes() {
            assertEquals("1004", ErrorCode.NO_DATA_OR_END_OF_LIST.getCode());
            assertEquals("1005", ErrorCode.ACTIVE_MEDICAL_RECORD_REQUIRED.getCode());
            assertEquals("1005", ErrorCode.UAS7_NO_ACTIVE_RECORD.getCode());
        }
    }

    @Nested
    @DisplayName("BaseResponse factories")
    class BaseResponseFactoryTests {

        @Test
        @DisplayName("[Happy Path] Created responses use success code 1000")
        void baseResponseCreated_returnsCode1000() {
            BaseResponse<String> response = BaseResponse.created("payload");
            assertEquals("1000", response.getCode());
            assertEquals("Tạo thành công", response.getMessage());
            assertEquals("payload", response.getData());
        }

        @Test
        @DisplayName("[Happy Path] Errors omit internal error keys and exception details")
        void baseResponseError_doesNotExposeInternalDetails() {
            BaseResponse<ErrorDetail> response = BaseResponse.error(ErrorCode.MEDICAL_RECORD_NOT_FOUND);

            assertEquals("1004", response.getCode());
            assertEquals("Resource was not found", response.getMessage());
            assertNull(response.getData());
        }

        @Test
        @DisplayName("[Alternate Path] Empty later pages remain successful")
        void baseResponsePaged_returnsSuccessForEmptyPages() {
            BaseResponse<String> emptyPage1 = BaseResponse.paged("empty-page-1", 1, true);
            BaseResponse<String> nonEmptyPage2 = BaseResponse.paged("items-page-2", 2, false);
            BaseResponse<String> emptyPage2 = BaseResponse.paged("empty-page-2", 2, true);

            assertEquals("1000", emptyPage1.getCode());
            assertEquals("1000", nonEmptyPage2.getCode());
            assertEquals("1000", emptyPage2.getCode());
            assertEquals("empty-page-2", emptyPage2.getData());
        }
    }
}
