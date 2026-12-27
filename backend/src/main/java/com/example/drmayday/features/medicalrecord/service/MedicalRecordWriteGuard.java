package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.repository.EmployeeRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.UserAccountRepository;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Lets a doctor write a medical record, or data that belongs to it, only when they are in charge of it.
 * The first doctor to write a record nobody is in charge of takes charge of it, which also moves a pending
 * record to in_progress.
 *
 * <p>Other roles pass: what admins, nurses and patients may do is decided by the endpoint and its service.
 * Call it inside the transaction of the write, so a failed write does not leave the doctor in charge.
 */
@Component
@RequiredArgsConstructor
public class MedicalRecordWriteGuard {

    private final MedicalRecordRepository recordRepository;
    private final MedicalVisitRepository visitRepository;
    private final EmployeeRepository employeeRepository;
    private final UserAccountRepository accountRepository;
    private final EntityManager entityManager;

    /** Call it before changing the record: taking charge reloads it, which drops unsaved changes. */
    public void requireWriteAccess(MedicalRecord record) {
        Long doctorId = currentDoctorId();
        if (doctorId == null || doctorId.equals(record.getAssignedDoctorId())) {
            return;
        }
        if (record.getAssignedDoctorId() != null || !takeCharge(record.getMedicalRecordId(), doctorId)) {
            throw new AppException(ErrorCode.DOCTOR_NOT_ASSIGNED);
        }
        // The update bypassed the loaded entity; saving that stale copy would bring the old status back.
        entityManager.refresh(record);
    }

    public void requireWriteAccess(Long recordId) {
        if (!isDoctor()) {
            return;
        }
        if (recordId == null) {
            throw new AppException(ErrorCode.DOCTOR_NOT_ASSIGNED);
        }
        requireWriteAccess(recordRepository.findById(recordId)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND)));
    }

    public void requireWriteAccessToExam(Long examId) {
        if (!isDoctor()) {
            return;
        }
        MedicalVisit visit = visitRepository.findById(examId)
                .orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
        requireWriteAccess(visit.getMedicalRecordId());
    }

    /** The calling doctor's employee id, or null when the caller is not a doctor. */
    public Long currentDoctorId() {
        if (!isDoctor()) {
            return null;
        }
        // Not SecurityUtils.getCurrentPersonId(): it falls back to the account id, which may be another doctor's id.
        UserPrincipal caller = SecurityUtils.getCurrentUser();
        Long personId = caller.getPersonId() != null ? caller.getPersonId()
                : accountRepository.findById(caller.getUserId())
                        .map(account -> account.getPerson() != null ? account.getPerson().getPersonId() : null)
                        .orElse(null);
        if (personId == null || !employeeRepository.existsById(personId)) {
            throw new AppException(ErrorCode.EMPLOYEE_PROFILE_NOT_FOUND);
        }
        return personId;
    }

    /** False when another doctor took charge first; true when an earlier request of the same doctor did. */
    private boolean takeCharge(Long recordId, Long doctorId) {
        return recordRepository.assignDoctorIfUnassigned(recordId, doctorId) == 1
                || recordRepository.existsByMedicalRecordIdAndAssignedDoctorId(recordId, doctorId);
    }

    private static boolean isDoctor() {
        return SecurityUtils.hasRole("BAC_SI") || SecurityUtils.hasRole("DOCTOR");
    }
}
