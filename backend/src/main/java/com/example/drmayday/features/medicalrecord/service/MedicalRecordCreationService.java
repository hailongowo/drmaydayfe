package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.entity.MedicalRecord;
import lombok.Builder;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.AcuteUrticariaRecord;
import com.example.drmayday.entity.ChronicUrticariaRecord;
import com.example.drmayday.repository.AcuteUrticariaRecordRepository;
import com.example.drmayday.repository.ChronicUrticariaRecordRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.PatientRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Set;

@Service
public class MedicalRecordCreationService {
    @Builder
    public record NewMedicalRecord(
            Long patientId,
            String type,
            String status,
            String templateId,
            Long assignedDoctorId,
            Long createdByAccountId,
            String referringFacilityDiagnosis,
            String initialClinicDiagnosis,
            BigDecimal onsetDurationWeeks,
            OffsetDateTime firstVisitAt,
            LocalDate outpatientTreatmentStartDate,
            LocalDate outpatientTreatmentEndDate,
            String insuranceTreatmentOutcome,
            String familyHistory,
            String familyHistoryDescription,
            Boolean treatedBeforeVisit) {
    }



    private static final Logger log = LoggerFactory.getLogger(MedicalRecordCreationService.class);
    private static final Set<String> TERMINAL_STATUSES = Set.of("completed", "cancelled");

    private final MedicalRecordRepository medicalRecordRepo;
    private final AcuteUrticariaRecordRepository acuteRepo;
    private final ChronicUrticariaRecordRepository chronicRepo;
    private final PatientRepository patientRepo;

    public MedicalRecordCreationService(MedicalRecordRepository medicalRecordRepo,
                                            AcuteUrticariaRecordRepository acuteRepo,
                                            ChronicUrticariaRecordRepository chronicRepo,
                                            PatientRepository patientRepo) {
        this.medicalRecordRepo = medicalRecordRepo;
        this.acuteRepo = acuteRepo;
        this.chronicRepo = chronicRepo;
        this.patientRepo = patientRepo;
    }
    @Transactional
    public MedicalRecord create(NewMedicalRecord command) {
        // Lock order is always benhnhan first, then hosobenhan.
        patientRepo.findByIdForUpdate(command.patientId())
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND));
        if (medicalRecordRepo.existsByPatientIdAndStatusNotIn(command.patientId(), TERMINAL_STATUSES)) {
            throw new AppException(ErrorCode.PATIENT_ALREADY_HAS_ACTIVE_RECORD);
        }

        MedicalRecord record = MedicalRecord.builder()
                .patientId(command.patientId())
                .medicalRecordType(command.type())
                .status(command.status())
                .templateId(command.templateId())
                .assignedDoctorId(command.assignedDoctorId())
                .createdByAccountId(command.createdByAccountId())
                .referringFacilityDiagnosis(command.referringFacilityDiagnosis())
                .initialClinicDiagnosis(command.initialClinicDiagnosis())
                .onsetDurationWeeks(command.onsetDurationWeeks())
                .firstVisitAt(command.firstVisitAt())
                .outpatientTreatmentStartDate(command.outpatientTreatmentStartDate())
                .outpatientTreatmentEndDate(command.outpatientTreatmentEndDate())
                .insuranceTreatmentOutcome(command.insuranceTreatmentOutcome())
                .familyHistory(command.familyHistory())
                .familyHistoryDescription(command.familyHistoryDescription())
                .treatedBeforeVisit(command.treatedBeforeVisit())
                .build();
        record = medicalRecordRepo.saveAndFlush(record);

        if ("CAP".equals(command.type())) {
            acuteRepo.saveAndFlush(AcuteUrticariaRecord.builder()
                    .medicalRecordId(record.getMedicalRecordId())
                    .updatedAt(OffsetDateTime.now())
                    .build());
        } else {
            chronicRepo.saveAndFlush(ChronicUrticariaRecord.builder()
                    .medicalRecordId(record.getMedicalRecordId())
                    .build());
        }

        log.info("Created medical record {} type={} for patient={}",
                record.getMedicalRecordId(), command.type(), command.patientId());
        return record;
    }

}
