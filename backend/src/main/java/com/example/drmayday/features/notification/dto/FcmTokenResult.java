package com.example.drmayday.features.notification.dto;

/** Outcome of a token registration: the saved row, and whether it was newly inserted (HTTP 201) or refreshed (HTTP 200). */
public record FcmTokenResult(FcmTokenResponse token, boolean created) {
}
