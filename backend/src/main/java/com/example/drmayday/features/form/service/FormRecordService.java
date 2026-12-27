package com.example.drmayday.features.form.service;

import com.example.drmayday.features.medicalrecord.service.MedicalRecordWriteGuard;
import com.example.drmayday.features.form.dto.AnswerCountResponse;
import com.example.drmayday.features.form.dto.AnswerResponse;
import com.example.drmayday.features.form.dto.CreateFormRecordRequest;
import com.example.drmayday.features.form.dto.FormRecordResponse;
import com.example.drmayday.features.form.dto.UpsertAnswersRequest;
import com.example.drmayday.features.form.service.FormAnswerWriter.ResolvedAnswer;

import java.util.List;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.FormTemplate;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.form.dto.AnswerItemRequest;
import com.example.drmayday.features.medicalrecord.service.MedicalRecordCreationService;
import com.example.drmayday.features.medicalrecord.service.MedicalRecordCreationService.NewMedicalRecord;
import com.example.drmayday.repository.EmployeeRepository;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.FormTemplateRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Set;

@Service
public class FormRecordService {


    private static final Logger log = LoggerFactory.getLogger(FormRecordService.class);
    private static final Set<String> RECORD_TYPES = Set.of("CAP", "MAN");
    private static final String WAITING_STATUS = "pending";
    private static final String IN_CHARGE_STATUS = "in_progress";

    private final MedicalRecordRepository recordRepository;
    private final PatientRepository patientRepository;
    private final EmployeeRepository employeeRepository;
    private final UserAccountRepository accountRepository;
    private final FormTemplateRepository templateRepository;
    private final FormAnswerRepository answerRepository;
    private final MedicalRecordCreationService creationService;
    private final FormAnswerWriter answerWriter;
    private final MedicalRecordWriteGuard writeGuard;

    public FormRecordService(MedicalRecordRepository recordRepository,
                                 PatientRepository patientRepository,
                                 EmployeeRepository employeeRepository,
                                 UserAccountRepository accountRepository,
                                 FormTemplateRepository templateRepository,
                                 FormAnswerRepository answerRepository,
                                 MedicalRecordCreationService creationService,
                                 FormAnswerWriter answerWriter,
                                 MedicalRecordWriteGuard writeGuard) {
        this.recordRepository = recordRepository;
        this.patientRepository = patientRepository;
        this.employeeRepository = employeeRepository;
        this.accountRepository = accountRepository;
        this.templateRepository = templateRepository;
        this.answerRepository = answerRepository;
        this.creationService = creationService;
        this.answerWriter = answerWriter;
        this.writeGuard = writeGuard;
    }

    /** MEDICAL_RECORDS_CREATE_FORM_RECORD - Creates a form record with its subtype and optional first answers. */
    @Transactional
    public FormRecordResponse createFormRecord(CreateFormRecordRequest request) {
        if (!RECORD_TYPES.contains(request.recordType())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Loại bệnh án phải là CAP hoặc MAN");
        }

        Long accountId = SecurityUtils.getCurrentUserId();
        UserAccount account = accountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND));
        Long callerPersonId = account.getPerson().getPersonId();
        boolean callerIsPatient = SecurityUtils.hasRole("BENH_NHAN");

        Long patientId;
        if (callerIsPatient) {
            // The body's patient_id is ignored: a patient only ever creates a record for themself.
            patientId = callerPersonId;
            if (!patientRepository.existsById(patientId)) {
                throw new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND);
            }
        } else {
            patientId = request.patientId();
            if (patientId == null) {
                throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu patient_id của bệnh nhân");
            }
            if (!patientRepository.existsById(patientId)) {
                throw new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND);
            }
        }

        // No template: a plain record (chronic records have no template yet), which takes no answers.
        String templateId = request.templateId() == null || request.templateId().isBlank()
                ? null : request.templateId().trim();
        if (templateId == null && request.answers() != null && !request.answers().isEmpty()) {
            throw new AppException(ErrorCode.ANSWER_INVALID, "Hồ sơ không theo mẫu phiếu nên không gửi kèm câu trả lời");
        }
        if (templateId != null) {
            FormTemplate template = templateRepository.findById(templateId)
                    .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_NOT_FOUND));
            if (!Boolean.TRUE.equals(template.getActive())) {
                throw new AppException(ErrorCode.TEMPLATE_INACTIVE);
            }
        }

        Long assignedDoctorId = null;
        if (SecurityUtils.hasRole("BAC_SI")) {
            if (!employeeRepository.existsById(callerPersonId)) {
                throw new AppException(ErrorCode.EMPLOYEE_PROFILE_NOT_FOUND);
            }
            assignedDoctorId = callerPersonId;
        }

        // Validate before inserting: a bad answer is a 400 even when the patient also has an open record.
        List<ResolvedAnswer> answers = templateId == null
                ? List.of()
                : answerWriter.validate(templateId, request.answers(), callerIsPatient);

        MedicalRecord record = creationService.create(NewMedicalRecord.builder()
                .patientId(patientId)
                .type(request.recordType())
                .status(assignedDoctorId == null ? WAITING_STATUS : IN_CHARGE_STATUS)
                .templateId(templateId)
                .assignedDoctorId(assignedDoctorId)
                .createdByAccountId(accountId)
                .build());
        answerWriter.write(record, answers, accountId);

        log.info("Created form record recordId={} byAccount={} template={} answerCount={}",
                record.getMedicalRecordId(), accountId, templateId, answers.size());
        return FormRecordResponse.from(record);
    }

    /** MEDICAL_RECORDS_UPSERT_ANSWERS - Per question upsert; an item with no value deletes the answer. */
    @Transactional
    public AnswerCountResponse upsertAnswers(String recordIdText, UpsertAnswersRequest request) {
        Long recordId = parseRecordId(recordIdText);
        // The lock must be the first read of the record, so writes to one record queue up.
        MedicalRecord record = recordRepository.findByIdForUpdate(recordId)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        Long accountId = SecurityUtils.getCurrentUserId();
        boolean callerIsPatient = SecurityUtils.hasRole("BENH_NHAN");
        checkOwner(record, callerIsPatient);
        writeGuard.requireWriteAccess(record);

        if (record.getTemplateId() == null) {
            throw new AppException(ErrorCode.ANSWER_INVALID, "Hồ sơ này không theo mẫu phiếu nên không nhận câu trả lời");
        }
        if ("completed".equals(record.getStatus())) {
            throw new AppException(ErrorCode.MEDICAL_RECORD_ALREADY_COMPLETED);
        }
        if ("cancelled".equals(record.getStatus())) {
            throw new AppException(ErrorCode.ACTIVE_MEDICAL_RECORD_REQUIRED);
        }

        List<AnswerItemRequest> items = request.answers();
        List<ResolvedAnswer> resolved = answerWriter.validate(record.getTemplateId(), items, callerIsPatient);
        answerWriter.write(record, resolved, accountId);

        log.info("Upserted answers recordId={} byAccount={} itemCount={}", recordId, accountId, items.size());
        return new AnswerCountResponse(items.size());
    }

    /** MEDICAL_RECORDS_GET_ANSWERS - Returns the stored answers; a fixed form record has none. */
    @Transactional(readOnly = true)
    public List<AnswerResponse> getAnswers(String recordIdText) {
        Long recordId = parseRecordId(recordIdText);
        MedicalRecord record = recordRepository.findById(recordId)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        checkOwner(record, SecurityUtils.hasRole("BENH_NHAN"));
        if (record.getTemplateId() == null) {
            return List.of();
        }
        return answerRepository.findByMedicalRecordIdOrderByAnswerIdAsc(recordId).stream()
                .map(AnswerResponse::from)
                .toList();
    }

    /** A patient may touch only their own record. The caller's person id always comes from their account. */
    private void checkOwner(MedicalRecord record, boolean callerIsPatient) {
        if (!callerIsPatient) {
            return;
        }
        Long callerPersonId = accountRepository.findById(SecurityUtils.getCurrentUserId())
                .map(account -> account.getPerson().getPersonId())
                .orElseThrow(() -> new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
        if (!callerPersonId.equals(record.getPatientId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

    private static Long parseRecordId(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException ex) {
            throw new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND);
        }
    }

}
