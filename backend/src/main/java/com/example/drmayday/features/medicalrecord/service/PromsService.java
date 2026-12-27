package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.features.medicalrecord.dto.PromsResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPromsRequest;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.PromsResult;
import com.example.drmayday.repository.ChronicVisitRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PromsResultRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;

@Service
@RequiredArgsConstructor
public class PromsService {


    private static final Logger log = LoggerFactory.getLogger(PromsService.class);
    private static final BigDecimal CU_Q2OL_MAX = new BigDecimal("999.99");
    private static final String MISMATCH_MESSAGE = "Kết quả PROMs chỉ áp dụng cho phiên khám mạn tính";

    private final MedicalVisitRepository medicalVisitRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final ChronicVisitRepository chronicVisitRepository;
    private final PromsResultRepository promsResultRepository;
    private final UserAccountRepository userAccountRepository;
    private final Clock clock;
    private final MedicalRecordWriteGuard writeGuard;

    /**
     * CHRONIC_UPSERT_PROMS - Creates or updates UCT/AECT/ACT/DLQI/CU-Q2oL scores for a chronic exam.
     */
    @Transactional
    public PromsResponse upsertProms(UpsertPromsRequest req) {
        if (req == null) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Yêu cầu cập nhật PROMs không được để trống");
        }

        Long examId = ChronicExamSupport.requireValidExamId(req.getExamId());
        MedicalVisit visit = ChronicExamSupport.requireChronicVisit(
                medicalVisitRepository, examId, MISMATCH_MESSAGE);
        writeGuard.requireWriteAccess(visit.getMedicalRecordId());

        Short uct = ChronicExamSupport.validateRange(req.getUctScore(), 0, 16, "uct_score");
        Short aect = ChronicExamSupport.validateRange(req.getAectScore(), 0, 16, "aect_score");
        Short actLegacy = ChronicExamSupport.validateRange(req.getActLegacyScore(), 0, 16, "act_legacy_score");
        Short dlqi = ChronicExamSupport.validateRange(req.getDlqiScore(), 0, 30, "dlqi_score");
        BigDecimal cuQ2ol = validateCuQ2ol(req.getCuQ2olScore());

        ChronicExamSupport.ensureChronicVisitRowExists(chronicVisitRepository, examId);

        PromsResult existing = promsResultRepository
                .findFirstByChronicVisitIdOrderByUpdatedAtDescPromsResultIdDesc(examId)
                .orElse(null);

        PromsResult entity = existing != null
                ? existing
                : PromsResult.builder().chronicVisitId(examId).build();

        entity.setUctScore(uct);
        entity.setAectScore(aect);
        entity.setActLegacyScore(actLegacy);
        entity.setDlqiScore(dlqi);
        entity.setCuQ2olScore(cuQ2ol);
        entity.setUpdatedAt(OffsetDateTime.now(clock));

        PromsResult saved = promsResultRepository.saveAndFlush(entity);
        log.info("Upserted PROMs result {} for exam {}", saved.getPromsResultId(), examId);
        return PromsResponse.from(saved, visit.getMedicalRecordId());
    }

    /**
     * CHRONIC_GET_PROMS - Retrieves the PROMs scores associated with a chronic exam.
     */
    @Transactional(readOnly = true)
    public PromsResponse getProms(Long examId) {
        ChronicExamSupport.requireValidExamId(examId);
        MedicalVisit visit = ChronicExamSupport.requireExistingVisit(medicalVisitRepository, examId);
        ChronicExamSupport.enforcePatientOwnershipIfPatient(
                medicalRecordRepository, userAccountRepository, visit.getMedicalRecordId());
        if (!"MAN".equals(visit.getMedicalRecordType())) {
            throw new AppException(ErrorCode.RECORD_TYPE_MISMATCH, MISMATCH_MESSAGE);
        }

        PromsResult result = promsResultRepository
                .findFirstByChronicVisitIdOrderByUpdatedAtDescPromsResultIdDesc(examId)
                .orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND,
                        "Phiên khám " + examId + " chưa có kết quả PROMs"));

        return PromsResponse.from(result, visit.getMedicalRecordId());
    }

    private BigDecimal validateCuQ2ol(BigDecimal cuQ2olScore) {
        if (cuQ2olScore == null) {
            return null;
        }
        if (cuQ2olScore.compareTo(BigDecimal.ZERO) < 0 || cuQ2olScore.compareTo(CU_Q2OL_MAX) > 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "cu_q2ol_score phải nằm trong khoảng 0 đến 999.99");
        }
        return cuQ2olScore;
    }

}
