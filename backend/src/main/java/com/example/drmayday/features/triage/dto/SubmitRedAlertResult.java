package com.example.drmayday.features.triage.dto;

/**
 * Wraps the screening response with a flag indicating whether a new record was created or an existing one updated.
 */
public record SubmitRedAlertResult(RedAlertScreeningResponse screening, boolean created) {
}
