package com.example.drmayday.common.exception;

import lombok.Getter;

/** Public response codes returned by the API. */
@Getter
public enum StandardResponseCode {

    OK("1000", "OK"),
    INVALID_REQUEST("1001", "Request contains invalid fields"),
    AUTHENTICATION_REQUIRED("1002", "Authentication is required"),
    ACCESS_DENIED("1003", "Access is denied"),
    RESOURCE_NOT_FOUND("1004", "Resource was not found"),
    CONFLICT("1005", "Request conflicts with the current resource state"),
    RATE_LIMITED("1006", "Too many requests"),
    INVALID_CREDENTIALS("1007", "Invalid username/phone number or password"),
    VERIFICATION_FAILED("1008", "Verification failed or expired"),
    FILE_TOO_LARGE("1009", "File exceeds the allowed size"),
    UNSUPPORTED_MEDIA_TYPE("1010", "Media type is not supported"),
    SERVICE_UNAVAILABLE("1011", "Service is temporarily unavailable"),
    INTERNAL_ERROR("1012", "An unexpected error occurred");

    private final String code;
    private final String message;

    StandardResponseCode(String code, String message) {
        this.code = code;
        this.message = message;
    }
}
