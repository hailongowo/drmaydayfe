package com.example.drmayday.common.security;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ClinicalAccess {
    private final UserAccountRepository accounts;

    public void requireExam(MedicalVisit visit, MedicalRecord record, boolean write) {
        if (SecurityUtils.hasRole("ADMIN")) return;
        Long accountId = SecurityUtils.getCurrentUserId();
        Long personId = accounts.findActivePersonId(accountId).orElseThrow(ClinicalAccess::forbidden);
        if (SecurityUtils.hasRole("BAC_SI") && (personId.equals(visit.getPhysicianId())
                || !write && accountId.equals(record.getAssignedDoctorId()))) return;
        if (!write && SecurityUtils.hasRole("BENH_NHAN") && personId.equals(record.getPatientId())) return;
        throw forbidden();
    }

    public void requireRecordRead(MedicalRecord record) {
        Long accountId = SecurityUtils.getCurrentUserId();
        if (SecurityUtils.hasRole("ADMIN")
                || SecurityUtils.hasRole("BAC_SI") && accountId.equals(record.getAssignedDoctorId())
                || SecurityUtils.hasRole("BENH_NHAN")
                && accounts.findActivePersonId(accountId).filter(record.getPatientId()::equals).isPresent()) return;
        throw forbidden();
    }

    public void requireRecordWrite(MedicalRecord record) {
        if (record.getCompletedAt() != null) throw forbidden();
        if (SecurityUtils.hasRole("ADMIN")) return;
        if (SecurityUtils.hasRole("BAC_SI") && (record.getAssignedDoctorId() == null
                || record.getAssignedDoctorId().equals(SecurityUtils.getCurrentUserId()))) return;
        throw forbidden();
    }

    private static AppException forbidden() {
        return new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
    }
}
