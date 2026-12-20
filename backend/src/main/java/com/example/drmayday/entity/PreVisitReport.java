package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * B.9: the patient's self-report on adherence, side effects and response, sent before a follow-up visit.
 * One row per chronic exam that scheduled the follow-up (the previous visit).
 */
@Entity
@Table(name = "baocaotruoctaikham")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PreVisitReport {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ma_bao_cao", nullable = false) private Long preVisitReportId;
    @Column(name = "ma_phien_kham", nullable = false, updatable = false) private Long medicalVisitId;
    @Column(name = "tinh_trang_dung_thuoc", nullable = false, length = 30) private String medicationAdherence;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "ly_do_khong_tuan_thu", columnDefinition = "jsonb") private List<String> nonAdherenceReasons;
    @Column(name = "ly_do_khong_tuan_thu_khac") private String nonAdherenceOtherReason;
    @Column(name = "co_tac_dung_phu", nullable = false) private Boolean hasSideEffects;
    @Column(name = "tac_dung_phu_ghi_ro") private String sideEffectsDescription;
    @Column(name = "muc_do_dap_ung", nullable = false, length = 30) private String treatmentResponse;
    @Column(name = "cau_hoi_cho_bac_si") private String questionForDoctor;
    @Column(name = "ma_tai_khoan_cap_nhat", nullable = false) private Long updatedByAccountId;
    @Column(name = "thoi_diem_tao", nullable = false, updatable = false) private OffsetDateTime createdAt;
    @Column(name = "thoi_diem_cap_nhat", nullable = false) private OffsetDateTime updatedAt;
}
