package com.example.drmayday.features.medicalrecord.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpsertActivityAssessmentRequest {

    @JsonProperty("exam_id")
    @JsonAlias({"examId", "ma_phien_kham", "ma_phien_kham_man"})
    private Long examId;

    @JsonProperty("has_seven_days_data")
    @JsonAlias({"hasSevenDaysData", "du_du_lieu_7_ngay"})
    private Boolean hasSevenDaysData;

    @JsonProperty("assessed_at")
    @JsonAlias({"assessedAt", "thoi_diem_danh_gia"})
    private OffsetDateTime assessedAt;

    @JsonProperty("hss7_wheal_without_medication")
    @JsonAlias({"hss7_san_phu_khong_dung_thuoc"})
    private Integer hss7WhealWithoutMedication;

    @JsonProperty("hss7_wheal_with_regular_medication")
    @JsonAlias({"hss7_san_phu_dung_thuoc_deu"})
    private Integer hss7WhealWithRegularMedication;

    @JsonProperty("hss7_wheal_with_irregular_medication")
    @JsonAlias({"hss7_san_phu_dung_thuoc_khong_deu"})
    private Integer hss7WhealWithIrregularMedication;

    @JsonProperty("iss7_itch_without_medication")
    @JsonAlias({"iss7_ngua_khong_dung_thuoc"})
    private Integer iss7ItchWithoutMedication;

    @JsonProperty("iss7_itch_with_regular_medication")
    @JsonAlias({"iss7_ngua_dung_thuoc_deu"})
    private Integer iss7ItchWithRegularMedication;

    @JsonProperty("iss7_itch_with_irregular_medication")
    @JsonAlias({"iss7_ngua_dung_thuoc_khong_deu"})
    private Integer iss7ItchWithIrregularMedication;

    @JsonProperty("uas7_total_without_medication")
    @JsonAlias({"uas7_tong_khong_dung_thuoc"})
    private Integer uas7TotalWithoutMedication;

    @JsonProperty("uas7_total_with_regular_medication")
    @JsonAlias({"uas7_tong_dung_thuoc_deu"})
    private Integer uas7TotalWithRegularMedication;

    @JsonProperty("uas7_total_with_irregular_medication")
    @JsonAlias({"uas7_tong_dung_thuoc_khong_deu"})
    private Integer uas7TotalWithIrregularMedication;

    @JsonProperty("notes")
    @JsonAlias({"ghi_chu"})
    private String notes;
}
