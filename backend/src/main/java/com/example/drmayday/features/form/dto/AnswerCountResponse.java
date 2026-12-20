package com.example.drmayday.features.form.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Response of MEDICAL_RECORDS_UPSERT_ANSWERS: the number of items in the request. */
public record AnswerCountResponse(@JsonProperty("count") int count) {
}
