package com.example.drmayday.features.medicalrecord.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.PreVisitReport;
import com.example.drmayday.features.medicalrecord.dto.PreVisitReportResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPreVisitReportRequest;
import com.example.drmayday.features.medicalrecord.service.PreVisitReportService;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PreVisitReportRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class PreVisitReportServiceImpl implements PreVisitReportService {

    private static final Logger log = LoggerFactory.getLogger(PreVisitReportServiceImpl.class);

    static final Set<String> ADHERENCE = Set.of("dung_deu", "dung_khong_deu", "tu_dung_thuoc", "khong_duoc_ke_don");
    static final Set<String> NEEDS_REASON = Set.of("dung_khong_deu", "tu_dung_thuoc");
    static final Set<String> REASONS = Set.of(
            "quen_uong", "tu_dung_giam_lieu", "tac_dung_phu", "dung_khong_do", "khong_mua_duoc", "khac");
    static final String OTHER_REASON = "khac";
    static final Set<String> RESPONSES = Set.of("het_trieu_chung", "do_nhieu", "do_mot_phan", "khong_do", "nang_hon");
    static final int SIDE_EFFECTS_MAX = 1000;
    static final int QUESTION_MAX = 2000;

    private static final Set<String> TERMINAL_RECORD_STATUSES = Set.of("completed", "cancelled");
    private static final String COMPLETED_EXAM = "completed";
    private static final String MISMATCH_MESSAGE = "Báo cáo trước tái khám chỉ áp dụng cho phiên khám mạn tính";

    private final MedicalVisitRepository medicalVisitRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final PreVisitReportRepository preVisitReportRepository;
    private final UserAccountRepository userAccountRepository;
    private final Clock clock;

    @Override
    @Transactional
    public PreVisitReportResponse upsertReport(Long examId, UpsertPreVisitReportRequest request) {
        ChronicExamSupport.requireValidExamId(examId);
        MedicalVisit visit = ChronicExamSupport.requireChronicVisit(medicalVisitRepository, examId, MISMATCH_MESSAGE);
        ChronicExamSupport.enforcePatientOwnershipIfPatient(
                medicalRecordRepository, userAccountRepository, visit.getMedicalRecordId());

        MedicalRecord record = medicalRecordRepository.findById(visit.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        if (TERMINAL_RECORD_STATUSES.contains(record.getStatus())) {
            throw new AppException(ErrorCode.ACTIVE_MEDICAL_RECORD_REQUIRED);
        }
        if (!COMPLETED_EXAM.equals(visit.getStatus()) || visit.getFollowUpDate() == null) {
            throw new AppException(ErrorCode.EXAM_FOLLOW_UP_NOT_SCHEDULED);
        }
        if (isLocked(visit)) {
            throw new AppException(ErrorCode.PRE_VISIT_REPORT_LOCKED);
        }

        Validated v = validate(request);
        OffsetDateTime now = OffsetDateTime.now(clock);
        PreVisitReport report = preVisitReportRepository.findByMedicalVisitId(examId)
                .orElseGet(() -> PreVisitReport.builder().medicalVisitId(examId).createdAt(now).build());
        report.setMedicationAdherence(v.adherence());
        report.setNonAdherenceReasons(v.reasons());
        report.setNonAdherenceOtherReason(v.otherReason());
        report.setHasSideEffects(v.hasSideEffects());
        report.setSideEffectsDescription(v.sideEffects());
        report.setTreatmentResponse(v.response());
        report.setQuestionForDoctor(v.question());
        report.setUpdatedByAccountId(SecurityUtils.getCurrentUserId());
        report.setUpdatedAt(now);

        PreVisitReport saved = preVisitReportRepository.saveAndFlush(report);
        log.info("Upserted pre-visit report {} for exam {}", saved.getPreVisitReportId(), examId);
        return PreVisitReportResponse.from(saved, visit, false);
    }

    @Override
    @Transactional(readOnly = true)
    public PreVisitReportResponse getReport(Long examId) {
        ChronicExamSupport.requireValidExamId(examId);
        MedicalVisit visit = ChronicExamSupport.requireExistingVisit(medicalVisitRepository, examId);
        ChronicExamSupport.enforcePatientOwnershipIfPatient(
                medicalRecordRepository, userAccountRepository, visit.getMedicalRecordId());
        if (!"MAN".equals(visit.getMedicalRecordType())) {
            throw new AppException(ErrorCode.RECORD_TYPE_MISMATCH, MISMATCH_MESSAGE);
        }
        PreVisitReport report = preVisitReportRepository.findByMedicalVisitId(examId)
                .orElseThrow(() -> new AppException(ErrorCode.PRE_VISIT_REPORT_NOT_FOUND));
        return PreVisitReportResponse.from(report, visit, isLocked(visit));
    }

    /** The report of exam N is frozen once the doctor opens exam N+1 in the same record. */
    private boolean isLocked(MedicalVisit visit) {
        return medicalVisitRepository.existsByMedicalRecordIdAndVisitNumberGreaterThan(
                visit.getMedicalRecordId(), visit.getVisitNumber());
    }

    // The same rules as the CHECK constraints of baocaotruoctaikham, checked first for a clear 400.
    static Validated validate(UpsertPreVisitReportRequest request) {
        if (request == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu nội dung báo cáo trước tái khám");
        }
        String adherence = requireCode(request.getMedicationAdherence(), ADHERENCE, "medication_adherence");

        List<String> reasons = normalizeReasons(request.getNonAdherenceReasons());
        if (NEEDS_REASON.contains(adherence) && reasons == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    "Thiếu non_adherence_reasons khi dùng thuốc không đều hoặc đã tự dừng thuốc");
        }
        if (!NEEDS_REASON.contains(adherence) && reasons != null) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "non_adherence_reasons chỉ gửi khi dùng thuốc không đều hoặc đã tự dừng thuốc");
        }

        String otherReason = trimToNull(request.getNonAdherenceOtherReason());
        boolean hasOther = reasons != null && reasons.contains(OTHER_REASON);
        if (hasOther && otherReason == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    "Thiếu non_adherence_other_reason khi chọn lý do khác");
        }
        if (!hasOther && otherReason != null) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "non_adherence_other_reason chỉ gửi khi chọn lý do khác");
        }

        Boolean hasSideEffects = request.getHasSideEffects();
        if (hasSideEffects == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số bắt buộc: has_side_effects");
        }
        String sideEffects = trimToNull(request.getSideEffectsDescription());
        if (hasSideEffects && sideEffects == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    "Thiếu side_effects_description khi có tác dụng phụ");
        }
        if (!hasSideEffects && sideEffects != null) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "side_effects_description chỉ gửi khi có tác dụng phụ");
        }
        requireMaxLength(sideEffects, SIDE_EFFECTS_MAX, "side_effects_description");

        String response = requireCode(request.getTreatmentResponse(), RESPONSES, "treatment_response");
        String question = trimToNull(request.getQuestionForDoctor());
        requireMaxLength(question, QUESTION_MAX, "question_for_doctor");

        return new Validated(adherence, reasons, otherReason, hasSideEffects, sideEffects, response, question);
    }

    private static String requireCode(String value, Set<String> allowed, String field) {
        String code = trimToNull(value);
        if (code == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số bắt buộc: " + field);
        }
        if (!allowed.contains(code)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, field + " không hợp lệ: " + code);
        }
        return code;
    }

    /** null or an empty list means "no reason"; codes must be known and not repeated. */
    private static List<String> normalizeReasons(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return null;
        }
        Set<String> seen = new LinkedHashSet<>();
        for (String item : raw) {
            String code = trimToNull(item);
            if (code == null || !REASONS.contains(code)) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "non_adherence_reasons có giá trị không hợp lệ: " + item);
            }
            if (!seen.add(code)) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "non_adherence_reasons bị lặp giá trị: " + code);
            }
        }
        return new ArrayList<>(seen);
    }

    private static void requireMaxLength(String value, int max, String field) {
        if (value != null && value.length() > max) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, field + " dài tối đa " + max + " ký tự");
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    record Validated(String adherence, List<String> reasons, String otherReason, boolean hasSideEffects,
                     String sideEffects, String response, String question) {
    }
}
