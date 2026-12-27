package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.ChronicVisit;
import com.example.drmayday.entity.DiseaseActivityAssessment;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.medicalrecord.dto.ActivityAssessmentResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertActivityAssessmentRequest;
import com.example.drmayday.repository.ChronicVisitRepository;
import com.example.drmayday.repository.DiseaseActivityAssessmentRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ActivityAssessmentServiceTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-18T08:00:00Z"), ZoneOffset.UTC);

    @Mock
    private MedicalVisitRepository medicalVisitRepository;
    @Mock
    private MedicalRecordRepository medicalRecordRepository;
    @Mock
    private ChronicVisitRepository chronicVisitRepository;
    @Mock
    private DiseaseActivityAssessmentRepository assessmentRepository;
    @Mock
    private UserAccountRepository userAccountRepository;
    @Mock
    private PersonRepository personRepository;
    @Mock private MedicalRecordWriteGuard writeGuard;

    private ActivityAssessmentService service;

    @BeforeEach
    void setUp() {
        service = new ActivityAssessmentService(
                medicalVisitRepository,
                medicalRecordRepository,
                chronicVisitRepository,
                assessmentRepository,
                userAccountRepository,
                personRepository,
                FIXED_CLOCK, writeGuard);
        authenticate(UserPrincipal.create(100L, 10L, "0900000010", "bac_si"));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticate(UserPrincipal principal) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private MedicalVisit manVisit(Long examId, Long recordId) {
        return MedicalVisit.builder()
                .medicalVisitId(examId)
                .medicalRecordId(recordId)
                .medicalRecordType("MAN")
                .build();
    }

    private MedicalVisit capVisit(Long examId, Long recordId) {
        return MedicalVisit.builder()
                .medicalVisitId(examId)
                .medicalRecordId(recordId)
                .medicalRecordType("CAP")
                .build();
    }

    @Nested
    @DisplayName("CHRONIC_UPSERT_ACTIVITY_ASSESSMENT")
    class UpsertActivityAssessmentTests {

        @Test
        @DisplayName("[Happy Path] Tạo mới đánh giá mức độ hoạt động và tự cộng UAS7 khi thiếu tổng nhưng có HSS7+ISS7")
        void upsertActivityAssessment_createAndAutoComputeUas7_succeeds() {
            MedicalVisit visit = manVisit(20L, 5L);
            Person doctorPerson = Person.builder().personId(10L).fullName("BS. Trần Văn A").build();
            UserAccount doctorAccount = UserAccount.builder().accountId(100L).person(doctorPerson).build();

            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(visit));
            when(chronicVisitRepository.existsById(20L)).thenReturn(false);
            when(userAccountRepository.findById(100L)).thenReturn(Optional.of(doctorAccount));
            when(assessmentRepository.findFirstByChronicVisitIdOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(20L))
                    .thenReturn(Optional.empty());
            when(assessmentRepository.saveAndFlush(any(DiseaseActivityAssessment.class))).thenAnswer(inv -> {
                DiseaseActivityAssessment a = inv.getArgument(0);
                a.setDiseaseActivityAssessmentId(99L);
                return a;
            });
            when(personRepository.findById(10L)).thenReturn(Optional.of(doctorPerson));

            UpsertActivityAssessmentRequest req = UpsertActivityAssessmentRequest.builder()
                    .examId(20L)
                    .hss7WhealWithRegularMedication(7)
                    .iss7ItchWithRegularMedication(8)
                    .hss7WhealWithoutMedication(14)
                    .iss7ItchWithoutMedication(12)
                    .uas7TotalWithoutMedication(30)
                    .notes("  Kiểm soát khá  ")
                    .build();

            ActivityAssessmentResponse res = service.upsertActivityAssessment(req);

            assertThat(res.getAssessmentId()).isEqualTo(99L);
            assertThat(res.getExamId()).isEqualTo(20L);
            assertThat(res.getRecordId()).isEqualTo(5L);
            assertThat(res.getRecordType()).isEqualTo("MAN");
            assertThat(res.getHasSevenDaysData()).isTrue();
            assertThat(res.getAssessorId()).isEqualTo(10L);
            assertThat(res.getAssessorName()).isEqualTo("BS. Trần Văn A");
            assertThat(res.getUas7TotalWithRegularMedication()).isEqualTo(15);
            assertThat(res.getUas7TotalWithoutMedication()).isEqualTo(30);
            assertThat(res.getNotes()).isEqualTo("Kiểm soát khá");
            assertThat(res.getAssessedAt()).isEqualTo(OffsetDateTime.now(FIXED_CLOCK));

            ArgumentCaptor<ChronicVisit> cvCaptor = ArgumentCaptor.forClass(ChronicVisit.class);
            verify(chronicVisitRepository).saveAndFlush(cvCaptor.capture());
            assertThat(cvCaptor.getValue().getMedicalVisitId()).isEqualTo(20L);
        }

        @Test
        @DisplayName("[Happy Path] Cập nhật bản ghi đánh giá đã tồn tại và cho phép lưu nháp một phần trường")
        void upsertActivityAssessment_updateExistingDraftFields_succeeds() {
            MedicalVisit visit = manVisit(20L, 5L);
            DiseaseActivityAssessment existing = DiseaseActivityAssessment.builder()
                    .diseaseActivityAssessmentId(99L)
                    .chronicVisitId(20L)
                    .hasSevenDaysData(false)
                    .assessorId(10L)
                    .build();

            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(visit));
            when(chronicVisitRepository.existsById(20L)).thenReturn(true);
            when(userAccountRepository.findById(100L)).thenReturn(Optional.empty());
            when(assessmentRepository.findFirstByChronicVisitIdOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(20L))
                    .thenReturn(Optional.of(existing));
            when(assessmentRepository.saveAndFlush(any(DiseaseActivityAssessment.class)))
                    .thenAnswer(inv -> inv.getArgument(0));
            when(personRepository.findById(10L)).thenReturn(Optional.empty());

            UpsertActivityAssessmentRequest req = UpsertActivityAssessmentRequest.builder()
                    .examId(20L)
                    .uas7TotalWithIrregularMedication(21)
                    .build();

            ActivityAssessmentResponse res = service.upsertActivityAssessment(req);

            assertThat(res.getAssessmentId()).isEqualTo(99L);
            assertThat(res.getHasSevenDaysData()).isFalse();
            assertThat(res.getUas7TotalWithIrregularMedication()).isEqualTo(21);
            assertThat(res.getHss7WhealWithoutMedication()).isNull();
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu exam_id hoặc exam_id không dương báo lỗi tương ứng")
        void upsertActivityAssessment_missingOrInvalidExamId_throws() {
            assertThatThrownBy(() -> service.upsertActivityAssessment(
                    UpsertActivityAssessmentRequest.builder().examId(null).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.MISSING_REQUIRED_PARAMETER));
            assertThatThrownBy(() -> service.upsertActivityAssessment(UpsertActivityAssessmentRequest.builder().examId(0L).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
            verifyNoInteractions(medicalVisitRepository);
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy phiên khám báo EXAM_NOT_FOUND")
        void upsertActivityAssessment_examNotFound_throws() {
            when(medicalVisitRepository.findById(999L)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.upsertActivityAssessment(
                    UpsertActivityAssessmentRequest.builder().examId(999L).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.EXAM_NOT_FOUND));
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên khám loại CAP báo RECORD_TYPE_MISMATCH")
        void upsertActivityAssessment_capExam_throwsTypeMismatch() {
            when(medicalVisitRepository.findById(30L)).thenReturn(Optional.of(capVisit(30L, 6L)));

            assertThatThrownBy(() -> service.upsertActivityAssessment(
                    UpsertActivityAssessmentRequest.builder().examId(30L).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.RECORD_TYPE_MISMATCH));
        }

        @Test
        @DisplayName("[Unhappy Path] Điểm HSS7/ISS7/UAS7 ngoài khoảng hợp lệ báo INVALID_PARAMETER_VALUE")
        void upsertActivityAssessment_outOfRangeScores_throwsInvalidParameter() {
            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));

            assertThatThrownBy(() -> service.upsertActivityAssessment(
                    UpsertActivityAssessmentRequest.builder().examId(20L).hss7WhealWithoutMedication(22).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            assertThatThrownBy(() -> service.upsertActivityAssessment(
                    UpsertActivityAssessmentRequest.builder().examId(20L).iss7ItchWithRegularMedication(-1).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            assertThatThrownBy(() -> service.upsertActivityAssessment(
                    UpsertActivityAssessmentRequest.builder().examId(20L).uas7TotalWithIrregularMedication(43).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
        }
    }

    @Nested
    @DisplayName("CHRONIC_GET_ACTIVITY_ASSESSMENT")
    class GetActivityAssessmentTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân xem đánh giá hoạt động bệnh của chính hồ sơ mình")
        void getActivityAssessment_patientOwner_returnsAssessment() {
            authenticate(UserPrincipal.create(200L, 9L, "0912345678", "benh_nhan"));
            Person patientPerson = Person.builder().personId(9L).build();
            UserAccount patientAccount = UserAccount.builder().accountId(200L).person(patientPerson).build();
            MedicalRecord record = MedicalRecord.builder().medicalRecordId(5L).patientId(9L).build();
            DiseaseActivityAssessment assessment = DiseaseActivityAssessment.builder()
                    .diseaseActivityAssessmentId(99L)
                    .chronicVisitId(20L)
                    .hasSevenDaysData(true)
                    .assessorId(10L)
                    .assessedAt(OffsetDateTime.now(FIXED_CLOCK))
                    .uas7TotalWithRegularMedication((short) 12)
                    .build();

            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(medicalRecordRepository.findById(5L)).thenReturn(Optional.of(record));
            when(userAccountRepository.findById(200L)).thenReturn(Optional.of(patientAccount));
            when(assessmentRepository.findFirstByChronicVisitIdOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(20L))
                    .thenReturn(Optional.of(assessment));
            when(personRepository.findById(10L)).thenReturn(Optional.of(Person.builder().personId(10L).fullName("BS. A").build()));

            ActivityAssessmentResponse res = service.getActivityAssessment(20L);

            assertThat(res.getAssessmentId()).isEqualTo(99L);
            assertThat(res.getUas7TotalWithRegularMedication()).isEqualTo(12);
            assertThat(res.getAssessorName()).isEqualTo("BS. A");
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân xem phiên khám của bệnh nhân khác bị chặn 403")
        void getActivityAssessment_otherPatient_throwsForbidden() {
            authenticate(UserPrincipal.create(201L, 999L, "0999999999", "benh_nhan"));
            Person callerPerson = Person.builder().personId(999L).build();
            UserAccount callerAccount = UserAccount.builder().accountId(201L).person(callerPerson).build();
            MedicalRecord otherRecord = MedicalRecord.builder().medicalRecordId(5L).patientId(9L).build();

            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(medicalRecordRepository.findById(5L)).thenReturn(Optional.of(otherRecord));
            when(userAccountRepository.findById(201L)).thenReturn(Optional.of(callerAccount));

            assertThatThrownBy(() -> service.getActivityAssessment(20L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên khám chưa có đánh giá hoạt động bệnh báo RESOURCE_NOT_FOUND")
        void getActivityAssessment_missingAssessment_throwsNotFound() {
            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(assessmentRepository.findFirstByChronicVisitIdOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(20L))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.getActivityAssessment(20L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu exam_id báo MISSING_REQUIRED_PARAMETER")
        void getActivityAssessment_missingExamId_throwsMissingParam() {
            assertThatThrownBy(() -> service.getActivityAssessment(null))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.MISSING_REQUIRED_PARAMETER));
        }
    }
}
