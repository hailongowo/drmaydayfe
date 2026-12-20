package com.example.drmayday.features.doctorpatient.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.AcuteUrticariaRecord;
import com.example.drmayday.entity.ChronicUrticariaRecord;
import com.example.drmayday.entity.ChronicVisit;
import com.example.drmayday.entity.DiseaseActivityAssessment;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.PromsResult;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientCurrentRecordResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientCurrentRecordResponse.LatestExamSummary;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientCurrentRecordResponse.LatestUas7Summary;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientCurrentRecordResponse.LatestUctSummary;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientDetailResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientPageResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientSummaryResponse;
import com.example.drmayday.features.doctorpatient.service.DoctorPatientService;
import com.example.drmayday.features.media.service.StorageService;
import com.example.drmayday.repository.AcuteUrticariaRecordRepository;
import com.example.drmayday.repository.ChronicUrticariaRecordRepository;
import com.example.drmayday.repository.ChronicVisitRepository;
import com.example.drmayday.repository.DiseaseActivityAssessmentRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PromsResultRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
public class DoctorPatientServiceImpl implements DoctorPatientService {

    private static final List<String> CLOSED_RECORD_STATUSES = List.of("completed", "cancelled");

    private final PatientRepository patientRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final AcuteUrticariaRecordRepository acuteUrticariaRecordRepository;
    private final ChronicUrticariaRecordRepository chronicUrticariaRecordRepository;
    private final MedicalVisitRepository medicalVisitRepository;
    private final ChronicVisitRepository chronicVisitRepository;
    private final DiseaseActivityAssessmentRepository diseaseActivityAssessmentRepository;
    private final PromsResultRepository promsResultRepository;
    private final StorageService storageService;

    public DoctorPatientServiceImpl(
            PatientRepository patientRepository,
            MedicalRecordRepository medicalRecordRepository,
            AcuteUrticariaRecordRepository acuteUrticariaRecordRepository,
            ChronicUrticariaRecordRepository chronicUrticariaRecordRepository,
            MedicalVisitRepository medicalVisitRepository,
            ChronicVisitRepository chronicVisitRepository,
            DiseaseActivityAssessmentRepository diseaseActivityAssessmentRepository,
            PromsResultRepository promsResultRepository,
            StorageService storageService) {
        this.patientRepository = patientRepository;
        this.medicalRecordRepository = medicalRecordRepository;
        this.acuteUrticariaRecordRepository = acuteUrticariaRecordRepository;
        this.chronicUrticariaRecordRepository = chronicUrticariaRecordRepository;
        this.medicalVisitRepository = medicalVisitRepository;
        this.chronicVisitRepository = chronicVisitRepository;
        this.diseaseActivityAssessmentRepository = diseaseActivityAssessmentRepository;
        this.promsResultRepository = promsResultRepository;
        this.storageService = storageService;
    }

    /**
     * DOCPAT_SEARCH_PATIENTS - Reuses the admin patient keyword search query with one-based pagination.
     */
    @Override
    @Transactional(readOnly = true)
    public DoctorPatientPageResponse searchPatients(String query, int page, int pageSize) {
        if (query == null || query.isBlank()) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số tìm kiếm q");
        }
        if (page < 1 || pageSize < 1 || pageSize > 100) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "page phải >= 1 và page_size phải nằm trong khoảng 1 đến 100");
        }

        Page<Patient> patients = patientRepository.searchAdminPatients(
                query.trim(),
                null,
                PageRequest.of(page - 1, pageSize, Sort.by(Sort.Direction.ASC, "patientId")));

        return new DoctorPatientPageResponse(
                patients.map(DoctorPatientSummaryResponse::from).getContent(),
                page,
                pageSize,
                patients.getTotalElements(),
                patients.getTotalPages());
    }

    /**
     * DOCPAT_GET_PATIENT - Loads clinician-visible patient details, avatar link, and current medical record summary.
     */
    @Override
    @Transactional(readOnly = true)
    public DoctorPatientDetailResponse getPatientDetail(Long patientId) {
        if (patientId == null || patientId <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "patient_id phải là số nguyên dương");
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND));

        String avatarUrl = resolveAvatarUrl(patient.getPerson());
        MedicalRecord currentRecord = resolveCurrentRecord(patientId);
        DoctorPatientCurrentRecordResponse currentRecordSummary =
                currentRecord != null ? buildCurrentRecordSummary(currentRecord) : null;

        return DoctorPatientDetailResponse.from(patient, avatarUrl, currentRecordSummary);
    }

    private String resolveAvatarUrl(Person person) {
        if (person == null || person.getAvatarPath() == null || person.getAvatarPath().isBlank()) {
            return null;
        }
        return storageService.accessUrl(person.getAvatarPath(), null);
    }

    private MedicalRecord resolveCurrentRecord(Long patientId) {
        return medicalRecordRepository
                .findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(patientId, CLOSED_RECORD_STATUSES)
                .or(() -> medicalRecordRepository.findFirstByPatientIdOrderByMedicalRecordIdDesc(patientId))
                .orElse(null);
    }

    private DoctorPatientCurrentRecordResponse buildCurrentRecordSummary(MedicalRecord record) {
        Long recordId = record.getMedicalRecordId();
        boolean isChronic = "MAN".equals(record.getMedicalRecordType());

        String primaryDiagnosis;
        String csuSubtype = null;
        if (isChronic) {
            ChronicUrticariaRecord chronic = chronicUrticariaRecordRepository.findById(recordId).orElse(null);
            primaryDiagnosis = chronic != null ? chronic.getPrimaryDiagnosis() : null;
            csuSubtype = chronic != null ? chronic.getCsuSubtype() : null;
        } else {
            AcuteUrticariaRecord acute = acuteUrticariaRecordRepository.findById(recordId).orElse(null);
            primaryDiagnosis = resolveAcutePrimaryDiagnosis(acute, record.getInitialClinicDiagnosis());
        }

        LatestExamSummary latestExam = buildLatestExamSummary(recordId, isChronic);
        LatestUas7Summary latestUas7 = null;
        LatestUctSummary latestUct = null;
        if (isChronic) {
            List<Long> visitIds = medicalVisitRepository.findVisitIdsByMedicalRecordId(recordId);
            if (visitIds != null && !visitIds.isEmpty()) {
                latestUas7 = findLatestUas7Summary(visitIds);
                latestUct = findLatestUctSummary(visitIds);
            }
        }

        return new DoctorPatientCurrentRecordResponse(
                recordId,
                record.getMedicalRecordType(),
                record.getStatus(),
                record.getFirstVisitAt(),
                record.getOutpatientTreatmentStartDate(),
                record.getOutpatientTreatmentEndDate(),
                record.getInitialClinicDiagnosis(),
                primaryDiagnosis,
                csuSubtype,
                latestExam,
                latestUas7,
                latestUct);
    }

    private String resolveAcutePrimaryDiagnosis(AcuteUrticariaRecord acute, String fallbackDiagnosis) {
        if (acute == null) {
            return fallbackDiagnosis;
        }
        List<String> diagnoses = new ArrayList<>();
        if (Boolean.TRUE.equals(acute.getDiagnosedAnaphylacticShock())) {
            diagnoses.add("Sốc phản vệ");
        }
        if (Boolean.TRUE.equals(acute.getDiagnosedAnaphylaxis())) {
            diagnoses.add("Phản vệ");
        }
        if (Boolean.TRUE.equals(acute.getDiagnosedSevereAcuteUrticaria())) {
            diagnoses.add("Mày đay cấp nặng");
        }
        if (Boolean.TRUE.equals(acute.getDiagnosedTypicalAcuteUrticaria())) {
            diagnoses.add("Mày đay cấp thông thường");
        }
        return diagnoses.isEmpty() ? fallbackDiagnosis : String.join(", ", diagnoses);
    }

    private LatestExamSummary buildLatestExamSummary(Long recordId, boolean isChronic) {
        MedicalVisit latestVisit = medicalVisitRepository
                .findFirstByMedicalRecordIdOrderByVisitDateDescVisitNumberDescMedicalVisitIdDesc(recordId)
                .orElse(null);
        if (latestVisit == null) {
            return null;
        }
        String followUpDiagnosis = null;
        Integer aas7Score = null;
        if (isChronic) {
            ChronicVisit chronicVisit = chronicVisitRepository.findById(latestVisit.getMedicalVisitId()).orElse(null);
            if (chronicVisit != null) {
                followUpDiagnosis = chronicVisit.getFollowUpDiagnosis();
                aas7Score = toInt(chronicVisit.getAas7Score());
            }
        }
        return new LatestExamSummary(
                latestVisit.getMedicalVisitId(),
                latestVisit.getVisitNumber(),
                latestVisit.getVisitDate(),
                latestVisit.getStatus(),
                followUpDiagnosis,
                aas7Score);
    }

    private LatestUas7Summary findLatestUas7Summary(List<Long> visitIds) {
        List<DiseaseActivityAssessment> assessments = diseaseActivityAssessmentRepository
                .findByChronicVisitIdInOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(visitIds);
        if (assessments == null) {
            return null;
        }
        return assessments.stream()
                .filter(a -> a.getUas7TotalWithRegularMedication() != null
                        || a.getUas7TotalWithIrregularMedication() != null
                        || a.getUas7TotalWithoutMedication() != null)
                .findFirst()
                .map(a -> {
                    Integer regular = toInt(a.getUas7TotalWithRegularMedication());
                    Integer irregular = toInt(a.getUas7TotalWithIrregularMedication());
                    Integer withoutMed = toInt(a.getUas7TotalWithoutMedication());
                    Integer latestScore = regular != null ? regular : (irregular != null ? irregular : withoutMed);
                    return new LatestUas7Summary(
                            a.getChronicVisitId(),
                            a.getAssessedAt(),
                            withoutMed,
                            regular,
                            irregular,
                            latestScore);
                })
                .orElse(null);
    }

    private LatestUctSummary findLatestUctSummary(List<Long> visitIds) {
        List<PromsResult> results = promsResultRepository
                .findByChronicVisitIdInOrderByUpdatedAtDescPromsResultIdDesc(visitIds);
        if (results == null) {
            return null;
        }
        return results.stream()
                .filter(r -> r.getUctScore() != null)
                .findFirst()
                .map(r -> new LatestUctSummary(
                        r.getChronicVisitId(),
                        r.getUpdatedAt(),
                        toInt(r.getUctScore()),
                        toInt(r.getAectScore()),
                        toInt(r.getDlqiScore())))
                .orElse(null);
    }

    private Integer toInt(Short value) {
        return value != null ? value.intValue() : null;
    }
}
