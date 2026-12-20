package com.example.drmayday.features.medicine.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.ALWAYS)
public class MedicineResponse {

    @JsonProperty("medicine_id")
    private String medicineId;

    @JsonProperty("medicine_name")
    private String medicineName;

    @JsonProperty("active_ingredient")
    private String activeIngredient;

    @Schema(
            description = "Treatment group of the medicine",
            allowableValues = {
                    "Khang histamine H1 TH2",
                    "Sinh hoc/dich",
                    "Uc che mien dich",
                    "Corticosteroid toan than",
                    "Khac"
            })
    @JsonProperty("treatment_group")
    private String treatmentGroup;

    @JsonProperty("created_at")
    private OffsetDateTime createdAt;

    @JsonProperty("updated_at")
    private OffsetDateTime updatedAt;
}
