package com.example.drmayday.features.profile.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record HisProfileResponse(
        @JsonProperty("ma_benh_nhan") String hisCode,
        @JsonProperty("ho_ten") String fullName,
        @JsonProperty("ngay_sinh") LocalDate birthDate,
        @JsonProperty("gioi_tinh") String gender,
        @JsonProperty("noi_lam_viec") String workplace) {
}
