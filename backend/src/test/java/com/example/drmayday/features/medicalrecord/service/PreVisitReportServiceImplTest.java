package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.PreVisitReport;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.medicalrecord.dto.PreVisitReportResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPreVisitReportRequest;
import com.example.drmayday.features.medicalrecord.service.impl.PreVisitReportServiceImpl;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PreVisitReportRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PreVisitReportServiceImplTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-20T09:00:00Z"), ZoneOffset.UTC);
    private static final long EXAM_ID = 20L;
    private static final long RECORD_ID = 5L;
    private static final long PATIENT_PERSON_ID = 9L;
    private static final long PATIENT_ACCOUNT_ID = 200L;

    @Mock private MedicalVisitRepository medicalVisitRepository;
    @Mock private MedicalRecordRepository medicalRecordRepository;
    @Mock private PreVisitReportRepository preVisitReportRepository;
    @Mock private UserAccountRepository userAccountRepository;

    private PreVisitReportServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new PreVisitReportServiceImpl(medicalVisitRepository, medicalRecordRepository,
                preVisitReportRepository, userAccountRepository, FIXED_CLOCK);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticate(UserPrincipal principal) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private void authenticateOwner() {
        authenticate(UserPrincipal.create(PATIENT_ACCOUNT_ID, PATIENT_PERSON_ID, "0912345678", "benh_nhan"));
        when(userAccountRepository.findById(PATIENT_ACCOUNT_ID)).thenReturn(Optional.of(UserAccount.builder()
                .accountId(PATIENT_ACCOUNT_ID).person(Person.builder().personId(PATIENT_PERSON_ID).build()).build()));
    }

    private static MedicalVisit visit(String type, String status, LocalDate followUp) {
        return MedicalVisit.builder()
                .medicalVisitId(EXAM_ID)
                .medicalRecordId(RECORD_ID)
                .medicalRecordType(type)
                .visitNumber(1)
                .status(status)
                .followUpDate(followUp)
                .build();
    }

    private static MedicalVisit completedChronicVisit() {
        return visit("MAN", "completed", LocalDate.of(2027, 1, 15));
    }

    private static MedicalRecord record(String status) {
        return MedicalRecord.builder().medicalRecordId(RECORD_ID).patientId(PATIENT_PERSON_ID).status(status).build();
    }

    private static UpsertPreVisitReportRequest.UpsertPreVisitReportRequestBuilder valid() {
        return UpsertPreVisitReportRequest.builder()
                .medicationAdherence("dung_khong_deu")
                .nonAdherenceReasons(List.of("quen_uong"))
                .hasSideEffects(true)
                .sideEffectsDescription("Buồn ngủ")
                .treatmentResponse("do_nhieu");
    }

    /** Owner, active record, completed exam with a follow-up date, no later exam. */
    private void givenWritableExam() {
        authenticateOwner();
        when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(completedChronicVisit()));
        when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record("pending")));
        when(medicalVisitRepository.existsByMedicalRecordIdAndVisitNumberGreaterThan(RECORD_ID, 1)).thenReturn(false);
    }

    private static void assertError(Runnable call, ErrorCode expected) {
        assertThatThrownBy(call::run).isInstanceOfSatisfying(AppException.class,
                ex -> assertThat(ex.getErrorCode()).isEqualTo(expected));
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_UPSERT_PRE_VISIT_REPORT")
    class UpsertTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân tạo báo cáo lần đầu, lưu đúng các trường và tài khoản ghi")
        void upsert_firstTime_createsReport() {
            givenWritableExam();
            when(preVisitReportRepository.findByMedicalVisitId(EXAM_ID)).thenReturn(Optional.empty());
            when(preVisitReportRepository.saveAndFlush(any(PreVisitReport.class))).thenAnswer(inv -> {
                PreVisitReport r = inv.getArgument(0);
                r.setPreVisitReportId(7L);
                return r;
            });

            PreVisitReportResponse res = service.upsertReport(EXAM_ID, valid()
                    .questionForDoctor("  Có cần giảm liều không?  ").build());

            ArgumentCaptor<PreVisitReport> saved = ArgumentCaptor.forClass(PreVisitReport.class);
            verify(preVisitReportRepository).saveAndFlush(saved.capture());
            assertThat(saved.getValue().getMedicalVisitId()).isEqualTo(EXAM_ID);
            assertThat(saved.getValue().getUpdatedByAccountId()).isEqualTo(PATIENT_ACCOUNT_ID);
            assertThat(saved.getValue().getCreatedAt()).isEqualTo(OffsetDateTime.now(FIXED_CLOCK));
            assertThat(res.getReportId()).isEqualTo(7L);
            assertThat(res.getRecordId()).isEqualTo(RECORD_ID);
            assertThat(res.getFollowUpDate()).isEqualTo(LocalDate.of(2027, 1, 15));
            assertThat(res.getNonAdherenceReasons()).containsExactly("quen_uong");
            assertThat(res.getQuestionForDoctor()).isEqualTo("Có cần giảm liều không?");
            assertThat(res.isLocked()).isFalse();
        }

        @Test
        @DisplayName("[Happy Path] Gửi lại ghi đè toàn bộ: dùng đều thì lý do và tác dụng phụ về null")
        void upsert_again_replacesWholeReport() {
            givenWritableExam();
            PreVisitReport existing = PreVisitReport.builder()
                    .preVisitReportId(7L).medicalVisitId(EXAM_ID)
                    .medicationAdherence("dung_khong_deu").nonAdherenceReasons(List.of("quen_uong"))
                    .hasSideEffects(true).sideEffectsDescription("Buồn ngủ").treatmentResponse("do_nhieu")
                    .questionForDoctor("cũ").createdAt(OffsetDateTime.parse("2026-12-01T00:00:00Z")).build();
            when(preVisitReportRepository.findByMedicalVisitId(EXAM_ID)).thenReturn(Optional.of(existing));
            when(preVisitReportRepository.saveAndFlush(existing)).thenReturn(existing);

            PreVisitReportResponse res = service.upsertReport(EXAM_ID, UpsertPreVisitReportRequest.builder()
                    .medicationAdherence("dung_deu").hasSideEffects(false).treatmentResponse("het_trieu_chung").build());

            assertThat(res.getMedicationAdherence()).isEqualTo("dung_deu");
            assertThat(res.getNonAdherenceReasons()).isNull();
            assertThat(res.getSideEffectsDescription()).isNull();
            assertThat(res.getQuestionForDoctor()).isNull();
            assertThat(existing.getCreatedAt()).isEqualTo(OffsetDateTime.parse("2026-12-01T00:00:00Z"));
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên khám CẤP trả RECORD_TYPE_MISMATCH")
        void upsert_acuteExam_rejected() {
            when(medicalVisitRepository.findById(EXAM_ID))
                    .thenReturn(Optional.of(visit("CAP", "completed", LocalDate.of(2027, 1, 15))));
            assertError(() -> service.upsertReport(EXAM_ID, valid().build()), ErrorCode.RECORD_TYPE_MISMATCH);
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên khám không tồn tại trả EXAM_NOT_FOUND")
        void upsert_missingExam_rejected() {
            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.empty());
            assertError(() -> service.upsertReport(EXAM_ID, valid().build()), ErrorCode.EXAM_NOT_FOUND);
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân khác ghi vào hồ sơ không phải của mình bị chặn")
        void upsert_otherPatient_rejected() {
            authenticate(UserPrincipal.create(201L, 999L, "0999999999", "benh_nhan"));
            when(userAccountRepository.findById(201L)).thenReturn(Optional.of(UserAccount.builder()
                    .accountId(201L).person(Person.builder().personId(999L).build()).build()));
            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(completedChronicVisit()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record("pending")));

            assertError(() -> service.upsertReport(EXAM_ID, valid().build()), ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
            verify(preVisitReportRepository, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ đã kết thúc trả ACTIVE_MEDICAL_RECORD_REQUIRED")
        void upsert_closedRecord_rejected() {
            authenticateOwner();
            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(completedChronicVisit()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record("completed")));
            assertError(() -> service.upsertReport(EXAM_ID, valid().build()), ErrorCode.ACTIVE_MEDICAL_RECORD_REQUIRED);
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên khám nháp hoặc chưa có ngày hẹn trả EXAM_FOLLOW_UP_NOT_SCHEDULED")
        void upsert_noFollowUp_rejected() {
            authenticateOwner();
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record("pending")));

            when(medicalVisitRepository.findById(EXAM_ID))
                    .thenReturn(Optional.of(visit("MAN", "draft", LocalDate.of(2027, 1, 15))));
            assertError(() -> service.upsertReport(EXAM_ID, valid().build()), ErrorCode.EXAM_FOLLOW_UP_NOT_SCHEDULED);

            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(visit("MAN", "completed", null)));
            assertError(() -> service.upsertReport(EXAM_ID, valid().build()), ErrorCode.EXAM_FOLLOW_UP_NOT_SCHEDULED);
        }

        @Test
        @DisplayName("[Unhappy Path] Đã có phiên khám sau phiên này thì báo cáo bị khoá")
        void upsert_laterExamExists_locked() {
            authenticateOwner();
            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(completedChronicVisit()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record("pending")));
            when(medicalVisitRepository.existsByMedicalRecordIdAndVisitNumberGreaterThan(RECORD_ID, 1)).thenReturn(true);

            assertError(() -> service.upsertReport(EXAM_ID, valid().build()), ErrorCode.PRE_VISIT_REPORT_LOCKED);
        }

        static Stream<Arguments> invalidBodies() {
            return Stream.of(
                    Arguments.of("thiếu body", null, ErrorCode.MISSING_REQUIRED_PARAMETER),
                    Arguments.of("thiếu medication_adherence",
                            valid().medicationAdherence(null).build(), ErrorCode.MISSING_REQUIRED_PARAMETER),
                    Arguments.of("medication_adherence lạ",
                            valid().medicationAdherence("hay_quen").build(), ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("tự dừng thuốc nhưng không có lý do",
                            valid().medicationAdherence("tu_dung_thuoc").nonAdherenceReasons(List.of()).build(),
                            ErrorCode.MISSING_REQUIRED_PARAMETER),
                    Arguments.of("dùng đều nhưng gửi lý do",
                            valid().medicationAdherence("dung_deu").build(), ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("lý do lạ",
                            valid().nonAdherenceReasons(List.of("ban_qua")).build(), ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("lý do lặp",
                            valid().nonAdherenceReasons(List.of("quen_uong", "quen_uong")).build(),
                            ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("chọn khác nhưng không ghi rõ",
                            valid().nonAdherenceReasons(List.of("khac")).build(), ErrorCode.MISSING_REQUIRED_PARAMETER),
                    Arguments.of("ghi rõ lý do khác mà không chọn khác",
                            valid().nonAdherenceOtherReason("bận").build(), ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("thiếu has_side_effects",
                            valid().hasSideEffects(null).build(), ErrorCode.MISSING_REQUIRED_PARAMETER),
                    Arguments.of("có tác dụng phụ nhưng không ghi rõ",
                            valid().sideEffectsDescription("   ").build(), ErrorCode.MISSING_REQUIRED_PARAMETER),
                    Arguments.of("không có tác dụng phụ mà vẫn ghi",
                            valid().hasSideEffects(false).build(), ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("tác dụng phụ quá dài",
                            valid().sideEffectsDescription("a".repeat(1001)).build(), ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("thiếu treatment_response",
                            valid().treatmentResponse(null).build(), ErrorCode.MISSING_REQUIRED_PARAMETER),
                    Arguments.of("treatment_response lạ",
                            valid().treatmentResponse("tuyet_voi").build(), ErrorCode.INVALID_PARAMETER_VALUE),
                    Arguments.of("câu hỏi cho bác sĩ quá dài",
                            valid().questionForDoctor("a".repeat(2001)).build(), ErrorCode.INVALID_PARAMETER_VALUE));
        }

        @ParameterizedTest(name = "[Unhappy Path] {0}")
        @MethodSource("invalidBodies")
        @DisplayName("[Unhappy Path] Body sai điều kiện giữa các trường trả 400 trước khi ghi DB")
        void upsert_invalidBody_rejected(String name, UpsertPreVisitReportRequest body, ErrorCode expected) {
            givenWritableExam();
            assertError(() -> service.upsertReport(EXAM_ID, body), expected);
            verify(preVisitReportRepository, never()).saveAndFlush(any());
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_PRE_VISIT_REPORT")
    class GetTests {

        private PreVisitReport stored() {
            return PreVisitReport.builder().preVisitReportId(7L).medicalVisitId(EXAM_ID)
                    .medicationAdherence("dung_deu").hasSideEffects(false).treatmentResponse("do_nhieu").build();
        }

        @Test
        @DisplayName("[Happy Path] Bác sĩ đọc báo cáo; có phiên khám sau thì locked = true")
        void get_doctor_seesLockedReport() {
            authenticate(UserPrincipal.create(100L, 10L, "0900000010", "bac_si"));
            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(completedChronicVisit()));
            when(preVisitReportRepository.findByMedicalVisitId(EXAM_ID)).thenReturn(Optional.of(stored()));
            when(medicalVisitRepository.existsByMedicalRecordIdAndVisitNumberGreaterThan(RECORD_ID, 1)).thenReturn(true);

            PreVisitReportResponse res = service.getReport(EXAM_ID);

            assertThat(res.getReportId()).isEqualTo(7L);
            assertThat(res.isLocked()).isTrue();
        }

        @Test
        @DisplayName("[Unhappy Path] Chưa có báo cáo trả PRE_VISIT_REPORT_NOT_FOUND")
        void get_noReport_notFound() {
            authenticateOwner();
            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(completedChronicVisit()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record("pending")));
            when(preVisitReportRepository.findByMedicalVisitId(EXAM_ID)).thenReturn(Optional.empty());

            assertError(() -> service.getReport(EXAM_ID), ErrorCode.PRE_VISIT_REPORT_NOT_FOUND);
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân khác đọc báo cáo bị chặn")
        void get_otherPatient_rejected() {
            authenticate(UserPrincipal.create(201L, 999L, "0999999999", "benh_nhan"));
            when(userAccountRepository.findById(201L)).thenReturn(Optional.of(UserAccount.builder()
                    .accountId(201L).person(Person.builder().personId(999L).build()).build()));
            when(medicalVisitRepository.findById(EXAM_ID)).thenReturn(Optional.of(completedChronicVisit()));
            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record("pending")));

            assertError(() -> service.getReport(EXAM_ID), ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }

        @Test
        @DisplayName("[Unhappy Path] exam_id không hợp lệ trả 400")
        void get_invalidExamId_rejected() {
            assertError(() -> service.getReport(0L), ErrorCode.INVALID_PARAMETER_VALUE);
            assertError(() -> service.getReport(null), ErrorCode.MISSING_REQUIRED_PARAMETER);
        }
    }
}
