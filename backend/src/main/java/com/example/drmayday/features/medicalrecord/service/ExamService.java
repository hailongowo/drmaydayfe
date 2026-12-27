package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.features.medicalrecord.dto.CreateExamRequest;
import com.example.drmayday.features.medicalrecord.dto.ExamDetailResponse;
import com.example.drmayday.features.medicalrecord.dto.ExamResponse;
import com.example.drmayday.features.medicalrecord.dto.ExamSummaryResponse;
import com.example.drmayday.features.medicalrecord.dto.UpdateExamRequest;
import java.util.List;
import org.springframework.data.domain.Page;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.*;
import com.example.drmayday.features.medicalrecord.dto.*;
import com.example.drmayday.features.notification.event.PatientNotificationMessages;
import com.example.drmayday.repository.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.PageRequest;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

@Service
public class ExamService {

    private static final Set<String> VALID_EXAM_STATUSES = Set.of("draft", "completed");

    private final MedicalVisitRepository visitRepository;
    private final MedicalRecordRepository recordRepository;
    private final EmployeeRepository employeeRepository;
    private final ClinicRoomRepository clinicRoomRepository;
    private final ExamFindingsService examFindingsService;
    private final AcuteVisitRepository acuteVisitRepository;
    private final ChronicVisitRepository chronicVisitRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final MedicalRecordWriteGuard writeGuard;

    public ExamService(MedicalVisitRepository visitRepository,
                           MedicalRecordRepository recordRepository,
                           EmployeeRepository employeeRepository,
                           ClinicRoomRepository clinicRoomRepository,
                           ExamFindingsService examFindingsService,
                           AcuteVisitRepository acuteVisitRepository,
                           ChronicVisitRepository chronicVisitRepository,
                           ApplicationEventPublisher eventPublisher,
                           MedicalRecordWriteGuard writeGuard) {
        this.visitRepository = visitRepository;
        this.recordRepository = recordRepository;
        this.employeeRepository = employeeRepository;
        this.clinicRoomRepository = clinicRoomRepository;
        this.examFindingsService = examFindingsService;
        this.acuteVisitRepository = acuteVisitRepository;
        this.chronicVisitRepository = chronicVisitRepository;
        this.eventPublisher = eventPublisher;
        this.writeGuard = writeGuard;
    }

    /** MEDICAL_RECORDS_CREATE_EXAM - Creates an exam under a medical record and initializes the matching empty CAP or MAN exam subtype. */
    @Transactional
    public ExamResponse createExam(CreateExamRequest request) {
        MedicalRecord record = recordRepository.findById(request.getRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        writeGuard.requireWriteAccess(record);
        Long doctorId = SecurityUtils.getCurrentPersonId();
        if (!employeeRepository.existsById(doctorId)) {
            throw new AppException(ErrorCode.EMPLOYEE_PROFILE_NOT_FOUND);
        }
        validateClinic(request.getClinicId());

        LocalDate examDate = request.getExamDate() != null ? request.getExamDate() : LocalDate.now();
        Integer visitNumber = request.getVisitNumber() != null
                ? request.getVisitNumber()
                : visitRepository.findMaxVisitNumberByMedicalRecordId(record.getMedicalRecordId()) + 1;
        validateExamFields(examDate, request.getFollowUpDate(), request.getHasFever(),
                request.getFeverTemperatureC());
        validateExamStatus(request.getStatus());
        if (visitNumber < 1) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "visit_number must be at least 1");
        }
        if (visitRepository.existsByMedicalRecordIdAndVisitNumber(record.getMedicalRecordId(), visitNumber)) {
            throw new AppException(ErrorCode.DUPLICATE_EXAM_SEQUENCE);
        }

        MedicalVisit visit = MedicalVisit.builder()
                .medicalRecordId(record.getMedicalRecordId())
                .physicianId(doctorId)
                .clinicRoomId(request.getClinicId())
                .medicalRecordType(record.getMedicalRecordType())
                .status(request.getStatus() != null ? request.getStatus() : "draft")
                .visitDate(examDate)
                .visitNumber(visitNumber)
                .visitType(request.getExamSessionType())
                .serumSampleStored(request.getSerumSampleCollected())
                .fever(request.getHasFever())
                .feverTemperatureCelsius(request.getFeverTemperatureC())
                .followUpDate(request.getFollowUpDate())
                .visitSummary(request.getVisitSummary())
                .nextVisitManagement(request.getNextVisitPlan())
                .instructions(request.getInstructions())
                .build();
        visit = visitRepository.saveAndFlush(visit);
        createEmptySubtype(visit);
        if (visit.getFollowUpDate() != null) {
            eventPublisher.publishEvent(PatientNotificationMessages.followUpScheduled(
                    record.getPatientId(), visit.getMedicalVisitId(), visit.getFollowUpDate(), false));
        }

        return ExamResponse.from(visit);
    }

    /** MEDICAL_RECORDS_GET_LIST_EXAMS - Returns all exam summaries for a medical record, ordered by visit number or exam date. */
    @Transactional(readOnly = true)
    public List<ExamSummaryResponse> getListExams(Long recordId) {
        return getListExams(recordId, null);
    }

    /** MEDICAL_RECORDS_GET_LIST_EXAMS - Returns exam summaries for a medical record filtered by status. */
    @Transactional(readOnly = true)
    public List<ExamSummaryResponse> getListExams(Long recordId, String status) {
        MedicalRecord record = recordRepository.findById(recordId)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        checkPatientAccess(record);
        String normalizedStatus = normalizeAndValidateStatus(status);
        List<MedicalVisit> visits = normalizedStatus == null
                ? visitRepository.findByMedicalRecordIdOrderByVisitNumberAsc(recordId)
                : visitRepository.findByMedicalRecordIdAndStatusOrderByVisitNumberAsc(recordId, normalizedStatus);
        return visits.stream()
                .map(this::mapSummary)
                .toList();
    }

    /** MEDICAL_RECORDS_GET_LIST_EXAMS - Returns a page of exam summaries for a medical record, ordered by visit number or exam date. */
    @Transactional(readOnly = true)
    public Page<ExamSummaryResponse> getListExams(Long recordId, int page, int pageSize) {
        return getListExams(recordId, null, page, pageSize);
    }

    /** MEDICAL_RECORDS_GET_LIST_EXAMS - Returns a page of exam summaries for a medical record filtered by status. */
    @Transactional(readOnly = true)
    public Page<ExamSummaryResponse> getListExams(Long recordId, String status, int page, int pageSize) {
        MedicalRecord record = recordRepository.findById(recordId)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        checkPatientAccess(record);
        String normalizedStatus = normalizeAndValidateStatus(status);
        if (page < 1 || pageSize < 1 || pageSize > 100) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "page must be at least 1 and page_size must be between 1 and 100");
        }
        PageRequest pageable = PageRequest.of(page - 1, pageSize);
        Page<MedicalVisit> visits = normalizedStatus == null
                ? visitRepository.findByMedicalRecordIdOrderByVisitNumberAsc(recordId, pageable)
                : visitRepository.findByMedicalRecordIdAndStatusOrderByVisitNumberAsc(recordId, normalizedStatus, pageable);
        return visits.map(this::mapSummary);
    }

    /** MEDICAL_RECORDS_GET_EXAM_DETAILS - Returns general exam information together with the CAP or MAN subtype data for the requested exam. */
    @Transactional(readOnly = true)
    public ExamDetailResponse getExamDetails(Long examId) {
        MedicalVisit visit = requireVisit(examId);
        MedicalRecord record = recordRepository.findById(visit.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        checkPatientAccess(record);
        Object findings = "CAP".equals(visit.getMedicalRecordType())
                ? examFindingsService.getAcuteExamFindings(examId)
                : examFindingsService.getChronicExamFindings(examId);
        ExamResponse summary = mapResponse(visit);
        return ExamDetailResponse.builder()
                .examId(summary.getExamId())
                .recordId(summary.getRecordId())
                .recordType(summary.getRecordType())
                .status(summary.getStatus())
                .doctor(summary.getDoctor())
                .clinic(summary.getClinic())
                .visitNumber(summary.getVisitNumber())
                .examDate(summary.getExamDate())
                .examSessionType(summary.getExamSessionType())
                .serumSampleCollected(summary.getSerumSampleCollected())
                .hasFever(summary.getHasFever())
                .feverTemperatureC(summary.getFeverTemperatureC())
                .followUpDate(summary.getFollowUpDate())
                .visitSummary(summary.getVisitSummary())
                .nextVisitPlan(summary.getNextVisitPlan())
                .instructions(summary.getInstructions())
                .clinicalFindings(findings)
                .build();
    }

    /** MEDICAL_RECORDS_UPDATE_EXAM - Updates general exam fields such as fever, temperature, serum collection, follow-up date, visit summary, next-visit plan, and instructions. */
    @Transactional
    public ExamResponse updateExam(Long examId, UpdateExamRequest request) {
        MedicalVisit visit = requireVisit(examId);
        writeGuard.requireWriteAccess(visit.getMedicalRecordId());
        validateClinic(request.getClinicId());
        LocalDate examDate = request.getExamDate() != null ? request.getExamDate() : visit.getVisitDate();
        LocalDate followUpDate = request.getFollowUpDate() != null ? request.getFollowUpDate() : visit.getFollowUpDate();
        Boolean fever = request.getHasFever() != null ? request.getHasFever() : visit.getFever();
        BigDecimal feverTemperature = request.getFeverTemperatureC() != null
                ? request.getFeverTemperatureC() : visit.getFeverTemperatureCelsius();
        validateExamFields(examDate, followUpDate, fever, feverTemperature);
        validateExamStatus(request.getStatus());
        LocalDate previousFollowUpDate = visit.getFollowUpDate();

        if (request.getClinicId() != null) visit.setClinicRoomId(request.getClinicId());
        if (request.getExamDate() != null) visit.setVisitDate(examDate);
        if (request.getExamSessionType() != null) visit.setVisitType(request.getExamSessionType());
        if (request.getSerumSampleCollected() != null) visit.setSerumSampleStored(request.getSerumSampleCollected());
        if (request.getHasFever() != null) visit.setFever(request.getHasFever());
        if (request.getFeverTemperatureC() != null) visit.setFeverTemperatureCelsius(request.getFeverTemperatureC());
        if (request.getFollowUpDate() != null) visit.setFollowUpDate(request.getFollowUpDate());
        if (request.getVisitSummary() != null) visit.setVisitSummary(request.getVisitSummary());
        if (request.getNextVisitPlan() != null) visit.setNextVisitManagement(request.getNextVisitPlan());
        if (request.getInstructions() != null) visit.setInstructions(request.getInstructions());
        if (request.getStatus() != null) visit.setStatus(request.getStatus());
        MedicalVisit saved = visitRepository.saveAndFlush(visit);
        if (request.getFollowUpDate() != null && !request.getFollowUpDate().equals(previousFollowUpDate)) {
            recordRepository.findById(saved.getMedicalRecordId()).ifPresent(record ->
                    eventPublisher.publishEvent(PatientNotificationMessages.followUpScheduled(
                            record.getPatientId(), saved.getMedicalVisitId(), saved.getFollowUpDate(),
                            previousFollowUpDate != null)));
        }
        return ExamResponse.from(saved);
    }

    /** The foreign key from phienkham to its subtype row is checked at commit, so both rows need the same transaction. */
    private void createEmptySubtype(MedicalVisit visit) {
        if ("CAP".equals(visit.getMedicalRecordType())) {
            acuteVisitRepository.saveAndFlush(AcuteVisit.builder().medicalVisitId(visit.getMedicalVisitId()).build());
        } else {
            chronicVisitRepository.saveAndFlush(ChronicVisit.builder().medicalVisitId(visit.getMedicalVisitId()).build());
        }
    }

    private ExamSummaryResponse mapSummary(MedicalVisit visit) {
        ExamResponse response = mapResponse(visit);
        return ExamSummaryResponse.builder()
                .examId(response.getExamId())
                .recordId(response.getRecordId())
                .recordType(response.getRecordType())
                .status(response.getStatus())
                .doctor(response.getDoctor())
                .clinic(response.getClinic())
                .visitNumber(response.getVisitNumber())
                .examDate(response.getExamDate())
                .examSessionType(response.getExamSessionType())
                .serumSampleCollected(response.getSerumSampleCollected())
                .hasFever(response.getHasFever())
                .feverTemperatureC(response.getFeverTemperatureC())
                .followUpDate(response.getFollowUpDate())
                .visitSummary(response.getVisitSummary())
                .build();
    }

    private ExamResponse mapResponse(MedicalVisit visit) {
        Employee employee = employeeRepository.findById(visit.getPhysicianId()).orElse(null);
        String doctorName = employee != null && employee.getPerson() != null
                ? employee.getPerson().getFullName() : null;
        String clinicName = visit.getClinicRoomId() == null ? null
                : clinicRoomRepository.findById(visit.getClinicRoomId()).map(room -> room.getName()).orElse(null);
        return ExamResponse.summary(visit, doctorName, clinicName);
    }

    private MedicalVisit requireVisit(Long examId) {
        return visitRepository.findById(examId)
                .orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
    }

    private void validateClinic(Long clinicId) {
        if (clinicId != null && !clinicRoomRepository.existsById(clinicId)) {
            throw new AppException(ErrorCode.CLINIC_NOT_FOUND);
        }
    }

    private String normalizeAndValidateStatus(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        String trimmed = status.trim();
        validateExamStatus(trimmed);
        return trimmed;
    }

    private void validateExamStatus(String status) {
        if (status != null && !VALID_EXAM_STATUSES.contains(status)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "Trạng thái phiên khám không hợp lệ, chỉ chấp nhận: draft, completed");
        }
    }

    private void validateExamFields(LocalDate examDate, LocalDate followUpDate, Boolean hasFever,
                                    BigDecimal temperature) {
        if (followUpDate != null && followUpDate.isBefore(examDate)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "follow_up_date must not precede exam_date");
        }
        if (temperature != null && temperature.signum() <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "fever_temperature_c must be positive");
        }
        if (Boolean.TRUE.equals(hasFever) && temperature == null) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "fever_temperature_c is required when has_fever is true");
        }
    }

    private void checkPatientAccess(MedicalRecord record) {
        if ((SecurityUtils.hasRole("PATIENT") || SecurityUtils.hasRole("BENH_NHAN"))
                && !record.getPatientId().equals(SecurityUtils.getCurrentPersonId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

}
