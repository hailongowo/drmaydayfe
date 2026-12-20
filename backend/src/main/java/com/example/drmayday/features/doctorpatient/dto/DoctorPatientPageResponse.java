package com.example.drmayday.features.doctorpatient.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record DoctorPatientPageResponse(
        @JsonProperty("items") List<DoctorPatientSummaryResponse> items,
        @JsonProperty("page") int page,
        @JsonProperty("page_size") int pageSize,
        @JsonProperty("total_items") long totalItems,
        @JsonProperty("total_pages") int totalPages) {
}
