package com.example.drmayday.features.lesion.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.SkinLesionEpisode;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.Set;

/**
 * Resolves the calling user and checks lesion episode ownership or assigned-doctor edit access.
 * Shared by the lesion episode, location, and photo APIs.
 */
@Component
public class LesionOwnerCheck {

    private static final Set<String> TERMINAL_STATUSES = Set.of("completed", "cancelled");

    private final UserAccountRepository userAccountRepository;
    private final MedicalRecordRepository medicalRecordRepository;

    public LesionOwnerCheck(UserAccountRepository userAccountRepository,
                            MedicalRecordRepository medicalRecordRepository) {
        this.userAccountRepository = userAccountRepository;
        this.medicalRecordRepository = medicalRecordRepository;
    }

    // The token carries the account id, which differs from the person id. Never fall back to it.
    public Long requireCurrentPersonId() {
        UserAccount account = userAccountRepository.findById(SecurityUtils.getCurrentUserId())
                .orElseThrow(() -> new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
        Person person = account.getPerson();
        if (person == null || person.getPersonId() == null) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        return person.getPersonId();
    }

    private Long requireCurrentDoctorPersonId() {
        UserAccount account = userAccountRepository.findById(SecurityUtils.getCurrentUserId())
                .orElseThrow(() -> new AppException(ErrorCode.DOCTOR_NOT_ASSIGNED));
        Person person = account.getPerson();
        if (person == null || person.getPersonId() == null) {
            throw new AppException(ErrorCode.DOCTOR_NOT_ASSIGNED);
        }
        return person.getPersonId();
    }

    public void assertCurrentPatientOwns(SkinLesionEpisode episode) {
        assertCurrentPatientIs(episode.getPatientId());
    }

    // Repeated calls in one transaction hit the persistence context, not the database again
    public void assertCurrentPatientIs(Long patientId) {
        if (!requireCurrentPersonId().equals(patientId)) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

    public void assertCanEditRecord(MedicalRecord record) {
        if (isDoctor()) {
            if (record == null) {
                throw new AppException(ErrorCode.DOCTOR_NOT_ASSIGNED);
            }
            Long doctorId = requireCurrentDoctorPersonId();
            if (!doctorId.equals(record.getAssignedDoctorId())) {
                throw new AppException(ErrorCode.DOCTOR_NOT_ASSIGNED);
            }
            return;
        }
        if (record == null) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        assertCurrentPatientIs(record.getPatientId());
    }

    public void assertCanEditEpisode(SkinLesionEpisode episode) {
        if (isDoctor()) {
            Long doctorId = requireCurrentDoctorPersonId();
            Optional<MedicalRecord> record = episode.getChronicMedicalRecordId() != null
                    ? medicalRecordRepository.findById(episode.getChronicMedicalRecordId())
                    : medicalRecordRepository.findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(
                            episode.getPatientId(), TERMINAL_STATUSES);
            if (record.isEmpty() || !doctorId.equals(record.get().getAssignedDoctorId())) {
                throw new AppException(ErrorCode.DOCTOR_NOT_ASSIGNED);
            }
            return;
        }
        assertCurrentPatientOwns(episode);
    }

    public boolean isDoctor() {
        return SecurityUtils.hasRole("DOCTOR") || SecurityUtils.hasRole("BAC_SI");
    }

    public boolean isDoctorOrAdmin() {
        return SecurityUtils.hasRole("DOCTOR") || SecurityUtils.hasRole("ADMIN");
    }
}
