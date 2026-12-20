package com.example.drmayday.features.medicalrecord.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * B.9 answers. The whole report is replaced on every call: a field left out is stored as null.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpsertPreVisitReportRequest {

    /** dung_deu | dung_khong_deu | tu_dung_thuoc | khong_duoc_ke_don */
    @JsonProperty("medication_adherence")
    @JsonAlias({"medicationAdherence", "tinh_trang_dung_thuoc"})
    private String medicationAdherence;

    /** quen_uong | tu_dung_giam_lieu | tac_dung_phu | dung_khong_do | khong_mua_duoc | khac */
    @JsonProperty("non_adherence_reasons")
    @JsonAlias({"nonAdherenceReasons", "ly_do_khong_tuan_thu"})
    private List<String> nonAdherenceReasons;

    @JsonProperty("non_adherence_other_reason")
    @JsonAlias({"nonAdherenceOtherReason", "ly_do_khong_tuan_thu_khac"})
    private String nonAdherenceOtherReason;

    @JsonProperty("has_side_effects")
    @JsonAlias({"hasSideEffects", "co_tac_dung_phu"})
    private Boolean hasSideEffects;

    @JsonProperty("side_effects_description")
    @JsonAlias({"sideEffectsDescription", "tac_dung_phu_ghi_ro"})
    private String sideEffectsDescription;

    /** het_trieu_chung | do_nhieu | do_mot_phan | khong_do | nang_hon */
    @JsonProperty("treatment_response")
    @JsonAlias({"treatmentResponse", "muc_do_dap_ung"})
    private String treatmentResponse;

    @JsonProperty("question_for_doctor")
    @JsonAlias({"questionForDoctor", "cau_hoi_cho_bac_si"})
    private String questionForDoctor;
}
