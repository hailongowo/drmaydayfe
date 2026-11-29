package com.example.drmayday.features.screening.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record RedFlagScreeningResponse(
        @JsonProperty("ma_luot_sang_loc") Long screeningId,
        @JsonProperty("co_nguy_co_phan_ve") boolean anaphylaxisRisk
) {}
