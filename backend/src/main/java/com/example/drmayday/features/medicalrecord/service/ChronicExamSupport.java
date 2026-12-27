package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.ChronicVisit;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.repository.ChronicVisitRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.UserAccountRepository;

/**
 * Shared validation and authorization helpers for chronic-exam sub-resources.
 */
public final class ChronicExamSupport {

    private static final String CHRONIC_TYPE = "MAN";

    private ChronicExamSupport() {
    }

    public static Long requireValidExamId(Long examId) {
        if (examId == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số bắt buộc: exam_id");
        }
        if (examId <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "exam_id phải là số nguyên dương");
        }
        return examId;
    }

    public static MedicalVisit requireChronicVisit(
            MedicalVisitRepository visitRepository, Long examId, String mismatchMessage) {
        MedicalVisit visit = visitRepository.findById(examId)
                .orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
        if (!CHRONIC_TYPE.equals(visit.getMedicalRecordType())) {
            throw new AppException(ErrorCode.RECORD_TYPE_MISMATCH, mismatchMessage);
        }
        return visit;
    }

    public static MedicalVisit requireExistingVisit(MedicalVisitRepository visitRepository, Long examId) {
        return visitRepository.findById(examId)
                .orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
    }

    public static void enforcePatientOwnershipIfPatient(
            MedicalRecordRepository recordRepository,
            UserAccountRepository userAccountRepository,
            Long recordId) {
        boolean isPatient = SecurityUtils.hasRole("PATIENT") || SecurityUtils.hasRole("BENH_NHAN");
        boolean isClinicianOrAdmin = SecurityUtils.hasRole("DOCTOR")
                || SecurityUtils.hasRole("BAC_SI")
                || SecurityUtils.hasRole("NURSE")
                || SecurityUtils.hasRole("DIEU_DUONG")
                || SecurityUtils.hasRole("ADMIN");
        if (!isPatient || isClinicianOrAdmin) {
            return;
        }
        MedicalRecord record = recordRepository.findById(recordId)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        UserAccount caller = userAccountRepository.findById(SecurityUtils.getCurrentUserId())
                .orElseThrow(() -> new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND));
        Long callerPersonId = caller.getPerson() != null ? caller.getPerson().getPersonId() : null;
        if (callerPersonId == null || !callerPersonId.equals(record.getPatientId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

    public static void ensureChronicVisitRowExists(ChronicVisitRepository chronicVisitRepository, Long examId) {
        if (!chronicVisitRepository.existsById(examId)) {
            chronicVisitRepository.saveAndFlush(ChronicVisit.builder().medicalVisitId(examId).build());
        }
    }

    public static Short validateRange(Integer value, int min, int max, String fieldName) {
        if (value == null) {
            return null;
        }
        if (value < min || value > max) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    fieldName + " phải nằm trong khoảng " + min + " đến " + max);
        }
        return value.shortValue();
    }
}
