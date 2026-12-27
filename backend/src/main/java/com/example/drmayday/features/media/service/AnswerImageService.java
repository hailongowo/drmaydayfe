package com.example.drmayday.features.media.service;

import com.example.drmayday.features.medicalrecord.service.MedicalRecordWriteGuard;
import com.example.drmayday.features.media.dto.AnswerImageItemResponse;
import com.example.drmayday.features.media.dto.AnswerImageResponse;
import com.example.drmayday.features.media.dto.CreateAnswerImageRequest;
import java.util.List;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.AnswerImage;
import com.example.drmayday.entity.Attachment;
import com.example.drmayday.entity.FormAnswer;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.repository.AnswerImageRepository;
import com.example.drmayday.repository.AttachmentRepository;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.OffsetDateTime;
import java.util.Locale;

@Service
public class AnswerImageService {


    private static final String IMAGE_MEDIA_TYPE = "IMAGE";
    private static final String REQUIRED_PURPOSE = "answer_image";
    private static final int MAX_OPTION_VALUE_LENGTH = 255;

    private final AnswerImageRepository answerImageRepository;
    private final FormAnswerRepository formAnswerRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final AttachmentRepository attachmentRepository;
    private final UserAccountRepository userAccountRepository;
    private final StorageService storageService;
    private final MedicalRecordWriteGuard writeGuard;

    public AnswerImageService(AnswerImageRepository answerImageRepository,
                                FormAnswerRepository formAnswerRepository,
                                MedicalRecordRepository medicalRecordRepository,
                                AttachmentRepository attachmentRepository,
                                UserAccountRepository userAccountRepository,
                                StorageService storageService,
                                MedicalRecordWriteGuard writeGuard) {
        this.answerImageRepository = answerImageRepository;
        this.formAnswerRepository = formAnswerRepository;
        this.medicalRecordRepository = medicalRecordRepository;
        this.attachmentRepository = attachmentRepository;
        this.userAccountRepository = userAccountRepository;
        this.storageService = storageService;
        this.writeGuard = writeGuard;
    }

    /**
     * MEDIA_CREATE_ANSWER_IMAGE - Attaches an uploaded image attachment with purpose {@code answer_image}
     * to a form answer belonging to the same medical record.
     */
    @Transactional
    public AnswerImageResponse createAnswerImage(CreateAnswerImageRequest request) {
        if (request == null || request.getAnswerId() == null || request.getAttachmentId() == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }
        if (request.getAnswerId() <= 0 || request.getAttachmentId() <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "answer_id và attachment_id phải là số nguyên dương");
        }
        String optionValue = normalizeOptionValue(request.getOptionValue());

        FormAnswer answer = formAnswerRepository.findById(request.getAnswerId())
                .orElseThrow(() -> new AppException(ErrorCode.ANSWER_NOT_FOUND));
        MedicalRecord record = medicalRecordRepository.findById(answer.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        checkRecordAccess(record);
        writeGuard.requireWriteAccess(record);

        Attachment attachment = attachmentRepository.findById(request.getAttachmentId())
                .orElseThrow(() -> new AppException(ErrorCode.ATTACHMENT_NOT_FOUND));
        if (attachment.getMedicalRecordId() == null
                || !attachment.getMedicalRecordId().equals(answer.getMedicalRecordId())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "Tệp đính kèm không thuộc cùng hồ sơ bệnh án với câu trả lời");
        }
        if (!IMAGE_MEDIA_TYPE.equalsIgnoreCase(attachment.getMediaType())) {
            throw new AppException(ErrorCode.IMAGE_FILE_REQUIRED, "Tệp đính kèm phải là hình ảnh");
        }
        if (!REQUIRED_PURPOSE.equals(attachment.getPurposeCategory())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "Tệp đính kèm phải có phân loại mục đích là answer_image");
        }
        if (answerImageRepository.existsByAnswerIdAndAttachmentId(request.getAnswerId(), request.getAttachmentId())) {
            throw new AppException(ErrorCode.ANSWER_IMAGE_ALREADY_EXISTS);
        }

        OffsetDateTime now = OffsetDateTime.now();
        AnswerImage entity = AnswerImage.builder()
                .answerId(request.getAnswerId())
                .attachmentId(request.getAttachmentId())
                .optionValue(optionValue)
                .createdAt(now)
                .updatedAt(now)
                .build();

        try {
            AnswerImage saved = answerImageRepository.saveAndFlush(entity);
            return AnswerImageResponse.builder()
                    .answerImageId(saved.getAnswerImageId())
                    .answerId(saved.getAnswerId())
                    .attachmentId(saved.getAttachmentId())
                    .optionValue(saved.getOptionValue())
                    .fileUrl(storageService.accessUrl(attachment.getStoragePath(), attachment.getUrl()))
                    .createdAt(saved.getCreatedAt())
                    .build();
        } catch (DataIntegrityViolationException ex) {
            if (isDuplicateConstraint(ex)) {
                throw new AppException(ErrorCode.ANSWER_IMAGE_ALREADY_EXISTS);
            }
            throw ex;
        }
    }

    /**
     * MEDIA_GET_ANSWER_IMAGES - Lists images linked to a form answer along with resolved attachment URLs.
     */
    @Transactional(readOnly = true)
    public List<AnswerImageItemResponse> getAnswerImages(Long answerId) {
        if (answerId == null || answerId <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "answer_id phải là số nguyên dương");
        }

        FormAnswer answer = formAnswerRepository.findById(answerId)
                .orElseThrow(() -> new AppException(ErrorCode.ANSWER_NOT_FOUND));
        MedicalRecord record = medicalRecordRepository.findById(answer.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        checkRecordAccess(record);

        return answerImageRepository.findWithAttachmentByAnswerIdOrderByCreatedAtAsc(answerId)
                .stream()
                .map(row -> AnswerImageItemResponse.builder()
                        .id(row.getAnswerImageId())
                        .optionValue(row.getOptionValue())
                        .attachment(AnswerImageItemResponse.AttachmentDetail.builder()
                                .attachmentId(row.getAttachmentId())
                                .fileUrl(storageService.accessUrl(row.getStoragePath(), row.getUrl()))
                                .fileName(row.getOriginalFileName())
                                .build())
                        .build())
                .toList();
    }

    /**
     * MEDIA_DELETE_ANSWER_IMAGE - Removes only the answer-image link row, keeping the shared attachment and file intact.
     */
    @Transactional
    public void deleteAnswerImage(Long answerImageId) {
        if (answerImageId == null || answerImageId <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "id phải là số nguyên dương");
        }

        AnswerImage link = answerImageRepository.findById(answerImageId)
                .orElseThrow(() -> new AppException(ErrorCode.ANSWER_IMAGE_NOT_FOUND));
        FormAnswer answer = formAnswerRepository.findById(link.getAnswerId())
                .orElseThrow(() -> new AppException(ErrorCode.ANSWER_NOT_FOUND));
        MedicalRecord record = medicalRecordRepository.findById(answer.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        checkRecordAccess(record);
        writeGuard.requireWriteAccess(record);

        answerImageRepository.delete(link);
        answerImageRepository.flush();
    }

    private String normalizeOptionValue(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_OPTION_VALUE_LENGTH) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "option_value không được vượt quá " + MAX_OPTION_VALUE_LENGTH + " ký tự");
        }
        return trimmed;
    }

    private void checkRecordAccess(MedicalRecord record) {
        boolean isPrivileged = SecurityUtils.hasRole("DOCTOR") || SecurityUtils.hasRole("BAC_SI")
                || SecurityUtils.hasRole("ADMIN") || SecurityUtils.hasRole("QUAN_TRI");
        if (isPrivileged) {
            return;
        }

        Long currentUserId = SecurityUtils.getCurrentUserId();
        UserAccount account = userAccountRepository.findById(currentUserId)
                .orElseThrow(() -> new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
        Person person = account.getPerson();
        if (person == null || person.getPersonId() == null || !person.getPersonId().equals(record.getPatientId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

    private static boolean isDuplicateConstraint(Throwable throwable) {
        for (Throwable cause = throwable; cause != null; cause = cause.getCause()) {
            String message = cause.getMessage();
            if (message != null && message.toLowerCase(Locale.ROOT).contains("uq_anhcautraloi_cautraloi_tep")) {
                return true;
            }
        }
        return false;
    }

}
