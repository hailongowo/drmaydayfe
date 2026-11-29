package com.example.drmayday.features.screening.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import tools.jackson.databind.JsonNode;

import java.util.UUID;

public record RedFlagScreeningRequest(
        @JsonProperty("ma_phien_ung_dung") UUID applicationSessionId,
        @JsonProperty("phien_ban_bo_cau_hoi") String questionnaireVersion,
        @JsonProperty("co_kho_tho_kho_khe_nghen_hong") JsonNode breathingDifficulty,
        @JsonProperty("co_chong_mat_tuc_nguc_sap_ngat") JsonNode dizziness,
        @JsonProperty("co_sung_moi_luoi_co_hong") JsonNode swelling,
        @JsonProperty("co_dau_bung_non_lien_tuc") JsonNode abdominalSymptoms
) {}
