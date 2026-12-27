package com.example.drmayday.features.media.service;

import com.example.drmayday.features.medicalrecord.service.MedicalRecordWriteGuard;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.AnswerImage;
import com.example.drmayday.entity.Attachment;
import com.example.drmayday.entity.FormAnswer;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.media.dto.AnswerImageItemResponse;
import com.example.drmayday.features.media.dto.AnswerImageResponse;
import com.example.drmayday.features.media.dto.CreateAnswerImageRequest;
import com.example.drmayday.repository.AnswerImageRepository;
import com.example.drmayday.repository.AttachmentRepository;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnswerImageServiceTest {

    private static final Long PATIENT_ID = 9L;
    private static final Long OTHER_PATIENT_ID = 99L;
    private static final Long ACCOUNT_ID = 42L;
    private static final Long RECORD_ID = 100L;
    private static final Long ANSWER_ID = 200L;
    private static final Long ATTACHMENT_ID = 300L;
    private static final Long ANSWER_IMAGE_ID = 400L;

    @Mock private AnswerImageRepository answerImageRepository;
    @Mock private FormAnswerRepository formAnswerRepository;
    @Mock private MedicalRecordRepository medicalRecordRepository;
    @Mock private AttachmentRepository attachmentRepository;
    @Mock private UserAccountRepository userAccountRepository;
    @Mock private StorageService storageService;
    @Mock private MedicalRecordWriteGuard writeGuard;

    @InjectMocks
    private AnswerImageService service;

    @BeforeEach
    void setUp() {
        setUser(ACCOUNT_ID, "0912345678", "benh_nhan");
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void setUser(Long accountId, String phone, String role) {
        UserPrincipal principal = UserPrincipal.create(accountId, phone, role);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private void givenCallerPerson(Long personId) {
        Person person = Person.builder().personId(personId).build();
        when(userAccountRepository.findById(ACCOUNT_ID))
                .thenReturn(Optional.of(UserAccount.builder().accountId(ACCOUNT_ID).person(person).build()));
    }

    private static FormAnswer answer() {
        return FormAnswer.builder()
                .answerId(ANSWER_ID)
                .medicalRecordId(RECORD_ID)
                .questionId("Q_LESION")
                .createdAt(OffsetDateTime.now())
                .updatedAt(OffsetDateTime.now())
                .build();
    }

    private static MedicalRecord record(Long patientId) {
        return MedicalRecord.builder()
                .medicalRecordId(RECORD_ID)
                .patientId(patientId)
                .medicalRecordType("CAP")
                .status("draft")
                .build();
    }

    private static Attachment validAttachment(Long medicalRecordId) {
        return Attachment.builder()
                .attachmentId(ATTACHMENT_ID)
                .medicalRecordId(medicalRecordId)
                .storagePath("attachments/img.png")
                .url("http://localhost:9000/drmayday/attachments/img.png")
                .mediaType("IMAGE")
                .purposeCategory("answer_image")
                .build();
    }

    @Nested
    @DisplayName("MEDIA_CREATE_ANSWER_IMAGE")
    class CreateAnswerImageTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân gắn ảnh hợp lệ vào câu trả lời của hồ sơ mình")
        void createAnswerImage_validPatientRequest_returnsCreatedLink() {
            givenCallerPerson(PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));
            Attachment att = validAttachment(RECORD_ID);
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.of(att));
            when(answerImageRepository.existsByAnswerIdAndAttachmentId(ANSWER_ID, ATTACHMENT_ID)).thenReturn(false);
            when(storageService.accessUrl("attachments/img.png", "http://localhost:9000/drmayday/attachments/img.png"))
                    .thenReturn("https://signed.example/img.png");
            when(answerImageRepository.saveAndFlush(any(AnswerImage.class))).thenAnswer(inv -> {
                AnswerImage entity = inv.getArgument(0);
                entity.setAnswerImageId(ANSWER_IMAGE_ID);
                return entity;
            });

            CreateAnswerImageRequest req = CreateAnswerImageRequest.builder()
                    .answerId(ANSWER_ID)
                    .attachmentId(ATTACHMENT_ID)
                    .optionValue("  YES ")
                    .build();

            AnswerImageResponse response = service.createAnswerImage(req);

            assertThat(response.getAnswerImageId()).isEqualTo(ANSWER_IMAGE_ID);
            assertThat(response.getAnswerId()).isEqualTo(ANSWER_ID);
            assertThat(response.getAttachmentId()).isEqualTo(ATTACHMENT_ID);
            assertThat(response.getOptionValue()).isEqualTo("YES");
            assertThat(response.getFileUrl()).isEqualTo("https://signed.example/img.png");
            assertThat(response.getCreatedAt()).isNotNull();
        }

        @Test
        @DisplayName("[Alternate Path] Bác sĩ gắn ảnh vào câu trả lời của bệnh nhân thành công")
        void createAnswerImage_doctorAccess_succeeds() {
            setUser(3L, "0900000003", "bac_si");
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.of(validAttachment(RECORD_ID)));
            when(answerImageRepository.existsByAnswerIdAndAttachmentId(ANSWER_ID, ATTACHMENT_ID)).thenReturn(false);
            when(storageService.accessUrl(any(), any())).thenReturn("https://signed.example/img.png");
            when(answerImageRepository.saveAndFlush(any(AnswerImage.class))).thenAnswer(inv -> {
                AnswerImage entity = inv.getArgument(0);
                entity.setAnswerImageId(ANSWER_IMAGE_ID);
                return entity;
            });

            AnswerImageResponse response = service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null));

            assertThat(response.getAnswerImageId()).isEqualTo(ANSWER_IMAGE_ID);
            verifyNoInteractions(userAccountRepository);
        }

        @Test
        @DisplayName("[Unhappy Path] Ảnh đã gắn vào câu trả lời này rồi trả về 409 CONFLICT")
        void createAnswerImage_duplicateAttachment_throwsConflict() {
            givenCallerPerson(PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.of(validAttachment(RECORD_ID)));
            when(answerImageRepository.existsByAnswerIdAndAttachmentId(ANSWER_ID, ATTACHMENT_ID)).thenReturn(true);

            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.ANSWER_IMAGE_ALREADY_EXISTS));
            verify(answerImageRepository, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("[Exception Path] Trùng ràng buộc DB uq_anhcautraloi_cautraloi_tep ánh xạ sang 409")
        void createAnswerImage_concurrentDuplicateConstraint_throwsConflict() {
            givenCallerPerson(PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.of(validAttachment(RECORD_ID)));
            when(answerImageRepository.existsByAnswerIdAndAttachmentId(ANSWER_ID, ATTACHMENT_ID)).thenReturn(false);
            when(answerImageRepository.saveAndFlush(any(AnswerImage.class)))
                    .thenThrow(new DataIntegrityViolationException("uq_anhcautraloi_cautraloi_tep"));

            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.ANSWER_IMAGE_ALREADY_EXISTS));
        }

        @Test
        @DisplayName("[Unhappy Path] Tệp đính kèm khác mục đích answer_image hoặc khác hồ sơ bị từ chối")
        void createAnswerImage_wrongPurposeOrRecord_throwsInvalidParameter() {
            givenCallerPerson(PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));

            Attachment wrongRecord = validAttachment(999L);
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.of(wrongRecord));
            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            Attachment wrongPurpose = validAttachment(RECORD_ID);
            wrongPurpose.setPurposeCategory("lesion_photo");
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.of(wrongPurpose));
            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            Attachment notImage = validAttachment(RECORD_ID);
            notImage.setMediaType("DOCUMENT");
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.of(notImage));
            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.IMAGE_FILE_REQUIRED));
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân khác không được gắn ảnh vào hồ sơ không thuộc quyền")
        void createAnswerImage_otherPatient_throwsForbidden() {
            givenCallerPerson(OTHER_PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));

            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
            verifyNoInteractions(attachmentRepository, answerImageRepository);
        }

        @Test
        @DisplayName("[Unhappy Path] Câu trả lời hoặc tệp không tồn tại trả 404")
        void createAnswerImage_missingAnswerOrAttachment_throwsNotFound() {
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.ANSWER_NOT_FOUND));

            givenCallerPerson(PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));
            when(attachmentRepository.findById(ATTACHMENT_ID)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.createAnswerImage(
                    new CreateAnswerImageRequest(ANSWER_ID, ATTACHMENT_ID, null)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.ATTACHMENT_NOT_FOUND));
        }
    }

    @Nested
    @DisplayName("MEDIA_DELETE_ANSWER_IMAGE")
    class DeleteAnswerImageTests {

        @Test
        @DisplayName("[Happy Path] Gỡ liên kết ảnh câu trả lời không xóa tệp dùng chung trong kho")
        void deleteAnswerImage_validOwner_deletesOnlyLinkRow() {
            givenCallerPerson(PATIENT_ID);
            AnswerImage link = AnswerImage.builder()
                    .answerImageId(ANSWER_IMAGE_ID)
                    .answerId(ANSWER_ID)
                    .attachmentId(ATTACHMENT_ID)
                    .build();
            when(answerImageRepository.findById(ANSWER_IMAGE_ID)).thenReturn(Optional.of(link));
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));

            service.deleteAnswerImage(ANSWER_IMAGE_ID);

            verify(answerImageRepository).delete(link);
            verify(answerImageRepository).flush();
            verifyNoInteractions(attachmentRepository, storageService);
        }

        @Test
        @DisplayName("[Unhappy Path] Ảnh câu trả lời không tồn tại trả 404")
        void deleteAnswerImage_notFound_throwsNotFound() {
            when(answerImageRepository.findById(ANSWER_IMAGE_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.deleteAnswerImage(ANSWER_IMAGE_ID))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.ANSWER_IMAGE_NOT_FOUND));
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân khác không được gỡ ảnh câu trả lời của người khác")
        void deleteAnswerImage_otherPatient_throwsForbidden() {
            givenCallerPerson(OTHER_PATIENT_ID);
            AnswerImage link = AnswerImage.builder()
                    .answerImageId(ANSWER_IMAGE_ID)
                    .answerId(ANSWER_ID)
                    .attachmentId(ATTACHMENT_ID)
                    .build();
            when(answerImageRepository.findById(ANSWER_IMAGE_ID)).thenReturn(Optional.of(link));
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));

            assertThatThrownBy(() -> service.deleteAnswerImage(ANSWER_IMAGE_ID))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
            verify(answerImageRepository, never()).delete(any());
        }
    }

    @Nested
    @DisplayName("MEDIA_GET_ANSWER_IMAGES")
    class GetAnswerImagesTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân lấy danh sách ảnh gắn vào câu trả lời kèm chi tiết attachment và file_url đã ký")
        void getAnswerImages_validOwner_returnsJoinedAttachments() {
            givenCallerPerson(PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));

            AnswerImageRepository.AnswerImageWithAttachment row = new AnswerImageRepository.AnswerImageWithAttachment() {
                @Override public Long getAnswerImageId() { return ANSWER_IMAGE_ID; }
                @Override public String getOptionValue() { return "YES"; }
                @Override public Long getAttachmentId() { return ATTACHMENT_ID; }
                @Override public String getStoragePath() { return "attachments/img.png"; }
                @Override public String getUrl() { return "http://localhost:9000/drmayday/attachments/img.png"; }
                @Override public String getOriginalFileName() { return "ton-thuong.png"; }
            };
            when(answerImageRepository.findWithAttachmentByAnswerIdOrderByCreatedAtAsc(ANSWER_ID))
                    .thenReturn(List.of(row));
            when(storageService.accessUrl("attachments/img.png", "http://localhost:9000/drmayday/attachments/img.png"))
                    .thenReturn("https://signed.example/img.png");

            List<AnswerImageItemResponse> result = service.getAnswerImages(ANSWER_ID);

            assertThat(result).hasSize(1);
            assertThat(result.get(0).getId()).isEqualTo(ANSWER_IMAGE_ID);
            assertThat(result.get(0).getOptionValue()).isEqualTo("YES");
            assertThat(result.get(0).getAttachment().getAttachmentId()).isEqualTo(ATTACHMENT_ID);
            assertThat(result.get(0).getAttachment().getFileUrl()).isEqualTo("https://signed.example/img.png");
            assertThat(result.get(0).getAttachment().getFileName()).isEqualTo("ton-thuong.png");
        }

        @Test
        @DisplayName("[Alternate Path] Bác sĩ xem câu trả lời chưa có ảnh trả về danh sách rỗng")
        void getAnswerImages_doctorAndNoImages_returnsEmptyList() {
            setUser(3L, "0900000003", "bac_si");
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));
            when(answerImageRepository.findWithAttachmentByAnswerIdOrderByCreatedAtAsc(ANSWER_ID))
                    .thenReturn(List.of());

            List<AnswerImageItemResponse> result = service.getAnswerImages(ANSWER_ID);

            assertThat(result).isEmpty();
            verifyNoInteractions(userAccountRepository);
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy câu trả lời trả ANSWER_NOT_FOUND, sai ID hoặc sai quyền bị chặn")
        void getAnswerImages_invalidOrUnauthorized_throwsExpectedError() {
            assertThatThrownBy(() -> service.getAnswerImages(0L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            when(formAnswerRepository.findById(999L)).thenReturn(Optional.empty());
            assertThatThrownBy(() -> service.getAnswerImages(999L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.ANSWER_NOT_FOUND));

            givenCallerPerson(OTHER_PATIENT_ID);
            when(formAnswerRepository.findById(ANSWER_ID)).thenReturn(Optional.of(answer()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID)));
            assertThatThrownBy(() -> service.getAnswerImages(ANSWER_ID))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
            verify(answerImageRepository, never()).findWithAttachmentByAnswerIdOrderByCreatedAtAsc(any());
        }
    }
}
