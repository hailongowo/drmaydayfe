package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.features.medicalrecord.dto.ActivityAssessmentResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertActivityAssessmentRequest;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.DiseaseActivityAssessment;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.Person;
import com.example.drmayday.repository.ChronicVisitRepository;
import com.example.drmayday.repository.DiseaseActivityAssessmentRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.OffsetDateTime;

@Service
@RequiredArgsConstructor
public class ActivityAssessmentService {


    private static final Logger log = LoggerFactory.getLogger(ActivityAssessmentService.class);
    private static final String MISMATCH_MESSAGE = "Đánh giá mức độ hoạt động bệnh chỉ áp dụng cho phiên khám mạn tính";

    private final MedicalVisitRepository medicalVisitRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final ChronicVisitRepository chronicVisitRepository;
    private final DiseaseActivityAssessmentRepository assessmentRepository;
    private final UserAccountRepository userAccountRepository;
    private final PersonRepository personRepository;
    private final Clock clock;
    private final MedicalRecordWriteGuard writeGuard;

    /**
     * CHRONIC_UPSERT_ACTIVITY_ASSESSMENT - Creates or updates the disease activity assessment for a chronic exam.
     */
    @Transactional
    public ActivityAssessmentResponse upsertActivityAssessment(UpsertActivityAssessmentRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Dữ liệu đánh giá mức độ hoạt động bệnh không được để trống");
        }
        Long examId = ChronicExamSupport.requireValidExamId(req.getExamId());
        MedicalVisit visit = ChronicExamSupport.requireChronicVisit(
                medicalVisitRepository, examId, MISMATCH_MESSAGE);
        writeGuard.requireWriteAccess(visit.getMedicalRecordId());

        Short hssWithout = ChronicExamSupport.validateRange(
                req.getHss7WhealWithoutMedication(), 0, 21, "hss7_wheal_without_medication");
        Short hssRegular = ChronicExamSupport.validateRange(
                req.getHss7WhealWithRegularMedication(), 0, 21, "hss7_wheal_with_regular_medication");
        Short hssIrregular = ChronicExamSupport.validateRange(
                req.getHss7WhealWithIrregularMedication(), 0, 21, "hss7_wheal_with_irregular_medication");

        Short issWithout = ChronicExamSupport.validateRange(
                req.getIss7ItchWithoutMedication(), 0, 21, "iss7_itch_without_medication");
        Short issRegular = ChronicExamSupport.validateRange(
                req.getIss7ItchWithRegularMedication(), 0, 21, "iss7_itch_with_regular_medication");
        Short issIrregular = ChronicExamSupport.validateRange(
                req.getIss7ItchWithIrregularMedication(), 0, 21, "iss7_itch_with_irregular_medication");

        Short uasWithout = resolveTotal(
                ChronicExamSupport.validateRange(
                        req.getUas7TotalWithoutMedication(), 0, 42, "uas7_total_without_medication"),
                hssWithout, issWithout);
        Short uasRegular = resolveTotal(
                ChronicExamSupport.validateRange(
                        req.getUas7TotalWithRegularMedication(), 0, 42, "uas7_total_with_regular_medication"),
                hssRegular, issRegular);
        Short uasIrregular = resolveTotal(
                ChronicExamSupport.validateRange(
                        req.getUas7TotalWithIrregularMedication(), 0, 42, "uas7_total_with_irregular_medication"),
                hssIrregular, issIrregular);

        ChronicExamSupport.ensureChronicVisitRowExists(chronicVisitRepository, examId);

        Long assessorId = resolveCurrentPersonId();
        DiseaseActivityAssessment existing = assessmentRepository
                .findFirstByChronicVisitIdOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(examId)
                .orElse(null);

        DiseaseActivityAssessment entity = existing != null
                ? existing
                : DiseaseActivityAssessment.builder().chronicVisitId(examId).build();

        Boolean hasSevenDaysData = req.getHasSevenDaysData() != null
                ? req.getHasSevenDaysData()
                : (existing != null && existing.getHasSevenDaysData() != null
                        ? existing.getHasSevenDaysData()
                        : Boolean.TRUE);

        entity.setHasSevenDaysData(hasSevenDaysData);
        if (assessorId != null) {
            entity.setAssessorId(assessorId);
        }
        entity.setAssessedAt(req.getAssessedAt() != null ? req.getAssessedAt() : OffsetDateTime.now(clock));
        entity.setHss7WhealWithoutMedication(hssWithout);
        entity.setHss7WhealWithRegularMedication(hssRegular);
        entity.setHss7WhealWithIrregularMedication(hssIrregular);
        entity.setIss7ItchWithoutMedication(issWithout);
        entity.setIss7ItchWithRegularMedication(issRegular);
        entity.setIss7ItchWithIrregularMedication(issIrregular);
        entity.setUas7TotalWithoutMedication(uasWithout);
        entity.setUas7TotalWithRegularMedication(uasRegular);
        entity.setUas7TotalWithIrregularMedication(uasIrregular);
        entity.setNotes(trimToNull(req.getNotes()));

        DiseaseActivityAssessment saved = assessmentRepository.saveAndFlush(entity);
        log.info("Upserted disease activity assessment {} for exam {}",
                saved.getDiseaseActivityAssessmentId(), examId);
        return ActivityAssessmentResponse.from(
                saved, visit.getMedicalRecordId(), resolveAssessorName(saved.getAssessorId()));
    }

    /**
     * CHRONIC_GET_ACTIVITY_ASSESSMENT - Retrieves the disease activity assessment for a chronic exam.
     */
    @Transactional(readOnly = true)
    public ActivityAssessmentResponse getActivityAssessment(Long examId) {
        ChronicExamSupport.requireValidExamId(examId);
        MedicalVisit visit = ChronicExamSupport.requireExistingVisit(medicalVisitRepository, examId);
        ChronicExamSupport.enforcePatientOwnershipIfPatient(
                medicalRecordRepository, userAccountRepository, visit.getMedicalRecordId());
        if (!"MAN".equals(visit.getMedicalRecordType())) {
            throw new AppException(ErrorCode.RECORD_TYPE_MISMATCH, MISMATCH_MESSAGE);
        }

        DiseaseActivityAssessment assessment = assessmentRepository
                .findFirstByChronicVisitIdOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(examId)
                .orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND,
                        "Phiên khám " + examId + " chưa có đánh giá mức độ hoạt động bệnh"));

        return ActivityAssessmentResponse.from(
                assessment, visit.getMedicalRecordId(), resolveAssessorName(assessment.getAssessorId()));
    }

    private Short resolveTotal(Short explicitTotal, Short hss, Short iss) {
        if (explicitTotal != null) {
            return explicitTotal;
        }
        if (hss != null && iss != null) {
            return (short) (hss + iss);
        }
        return null;
    }

    private Long resolveCurrentPersonId() {
        Person person = userAccountRepository.findById(SecurityUtils.getCurrentUserId())
                .map(account -> account.getPerson())
                .orElse(null);
        return person != null ? person.getPersonId() : null;
    }

    private String resolveAssessorName(Long assessorId) {
        if (assessorId == null) {
            return null;
        }
        Person person = personRepository.findById(assessorId).orElse(null);
        return person != null ? person.getFullName() : null;
    }

    private String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

}
