package com.example.drmayday.features.prescription.dto;

import com.example.drmayday.entity.PrescriptionItem;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PrescriptionItemResponse {

    @JsonProperty("prescription_item_id")
    private String chiTietId;

    @JsonProperty("medicine_id")
    private String maThuoc;

    @JsonProperty("medicine_name")
    private String tenThuoc;

    @JsonProperty("custom_medicine_name")
    private String tenThuocBoSung;

    @JsonProperty("dosage")
    private String lieuDung;

    @JsonProperty("duration")
    private String thoiGianDung;

    @JsonProperty("treatment_plan_id")
    private String maKeHoachDieuTri;

    public static PrescriptionItemResponse from(PrescriptionItem item) {
        return from(item, null);
    }

    /** Builds an item response with the catalog medicine name already resolved by the caller. */
    public static PrescriptionItemResponse from(PrescriptionItem item, String medicineName) {
        return PrescriptionItemResponse.builder()
                .chiTietId(item.getPrescriptionItemId() == null ? null : String.valueOf(item.getPrescriptionItemId()))
                .maThuoc(item.getMedicationId())
                .tenThuoc(medicineName)
                .tenThuocBoSung(item.getAdditionalMedicationName())
                .lieuDung(item.getDosage())
                .thoiGianDung(item.getUsageDuration())
                .maKeHoachDieuTri(item.getTreatmentPlanId())
                .build();
    }
}
