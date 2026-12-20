package com.example.drmayday.features.aas7.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.DailyAasLog;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.aas7.dto.Aas7DailyScoreResponse;
import com.example.drmayday.features.aas7.dto.AasScoreResponse;
import com.example.drmayday.features.aas7.dto.CreateAasScoreRequest;
import com.example.drmayday.features.aas7.dto.UpdateAasScoreRequest;
import com.example.drmayday.repository.ChronicUrticariaRecordRepository;
import com.example.drmayday.repository.DailyAasLogRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class Aas7ServiceImplTest {

    private static final long ACCOUNT_ID = 10L;
    private static final long PATIENT_ID = 2L;
    private static final long OTHER_PATIENT_ID = 99L;
    private static final long RECORD_ID = 20L;
    private static final long AAS_ID = 101L;

    @Mock
    private DailyAasLogRepository dailyAasLogRepository;

    @Mock
    private MedicalRecordRepository medicalRecordRepository;

    @Mock
    private ChronicUrticariaRecordRepository chronicUrticariaRecordRepository;

    @Mock
    private UserAccountRepository userAccountRepository;

    @Mock
    private Clock clock;

    @InjectMocks
    private Aas7ServiceImpl service;

    @BeforeEach
    void setUp() {
        authenticateAs(ACCOUNT_ID, "benh_nhan");
        // 18:00 UTC is already 2026-12-21 in Vietnam.
        lenient().when(clock.instant()).thenReturn(Instant.parse("2026-12-20T18:00:00Z"));
        lenient().when(userAccountRepository.findById(ACCOUNT_ID)).thenReturn(Optional.of(
                UserAccount.builder()
                        .accountId(ACCOUNT_ID)
                        .person(Person.builder().personId(PATIENT_ID).build())
                        .build()
        ));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(Long userId, String role) {
        UserPrincipal principal = UserPrincipal.create(userId, "0912345678", role);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
    }

    private static MedicalRecord record(Long patientId, String type) {
        return MedicalRecord.builder()
                .medicalRecordId(RECORD_ID)
                .patientId(patientId)
                .medicalRecordType(type)
                .build();
    }

    private static DailyAasLog logEntry(boolean swelling, LocalDate date) {
        return DailyAasLog.builder()
                .dailyAasLogId(AAS_ID)
                .patientId(PATIENT_ID)
                .chronicMedicalRecordId(RECORD_ID)
                .trackingDate(date)
                .hasAngioedemaEpisode(swelling)
                .onsetAt(swelling ? "08:30" : null)
                .discomfortLevel(swelling ? (short) 2 : null)
                .activityLimitation(swelling ? (short) 1 : null)
                .appearanceImpact(swelling ? (short) 3 : null)
                .overallSeverity(swelling ? (short) 2 : null)
                .dailyAasScore(swelling ? (short) 8 : (short) 0)
                .updatedAt(OffsetDateTime.parse("2026-12-20T08:00:00Z"))
                .build();
    }

    private static void assertError(ErrorCode expected, org.assertj.core.api.ThrowableAssert.ThrowingCallable action) {
        assertThatThrownBy(action)
                .isInstanceOfSatisfying(AppException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo(expected));
    }

    @Nested
    @DisplayName("AAS7_SCORE_CREATE_DAILY_SCORE")
    class CreateScoreTests {

        @Test
        @DisplayName("[Happy Path] Tạo nhật ký có phù mạch hợp lệ với đủ 4 điểm và hồ sơ mạn tính")
        void createScore_withSwelling_savesAndReturnsResponse() {
            LocalDate date = LocalDate.of(2026, 12, 20);
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .recordId(RECORD_ID)
                    .date(date)
                    .hasSwellingEpisode(true)
                    .onsetAt("  08:30  ")
                    .discomfortLevel(2)
                    .activityLimitation(1)
                    .appearanceImpact(3)
                    .overallSeverity(2)
                    .build();

            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID, "MAN")));
            when(chronicUrticariaRecordRepository.existsById(RECORD_ID)).thenReturn(true);
            when(dailyAasLogRepository.existsByPatientIdAndTrackingDate(PATIENT_ID, date)).thenReturn(false);
            when(dailyAasLogRepository.saveAndFlush(any(DailyAasLog.class))).thenReturn(logEntry(true, date));

            AasScoreResponse response = service.createScore(request);

            ArgumentCaptor<DailyAasLog> captor = ArgumentCaptor.forClass(DailyAasLog.class);
            verify(dailyAasLogRepository).saveAndFlush(captor.capture());
            DailyAasLog saved = captor.getValue();
            assertThat(saved.getPatientId()).isEqualTo(PATIENT_ID);
            assertThat(saved.getChronicMedicalRecordId()).isEqualTo(RECORD_ID);
            assertThat(saved.getTrackingDate()).isEqualTo(date);
            assertThat(saved.getHasAngioedemaEpisode()).isTrue();
            assertThat(saved.getOnsetAt()).isEqualTo("08:30");
            assertThat(saved.getDiscomfortLevel()).isEqualTo((short) 2);
            assertThat(saved.getActivityLimitation()).isEqualTo((short) 1);
            assertThat(saved.getAppearanceImpact()).isEqualTo((short) 3);
            assertThat(saved.getOverallSeverity()).isEqualTo((short) 2);

            assertThat(response.getAasId()).isEqualTo(AAS_ID);
            assertThat(response.getDailyAasScore()).isEqualTo(8);
            assertThat(response.getHasSwellingEpisode()).isTrue();
        }

        @Test
        @DisplayName("[Happy Path] Tạo nhật ký không phù mạch mặc định ngày hôm nay và chuẩn hóa onset_at rỗng")
        void createScore_withoutSwelling_defaultsDateAndNullsBlankOnset() {
            LocalDate today = LocalDate.of(2026, 12, 21);
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .hasSwellingEpisode(false)
                    .onsetAt("   ")
                    .build();

            when(dailyAasLogRepository.existsByPatientIdAndTrackingDate(PATIENT_ID, today)).thenReturn(false);
            when(dailyAasLogRepository.saveAndFlush(any(DailyAasLog.class))).thenReturn(
                    DailyAasLog.builder()
                            .dailyAasLogId(AAS_ID)
                            .patientId(PATIENT_ID)
                            .trackingDate(today)
                            .hasAngioedemaEpisode(false)
                            .dailyAasScore((short) 0)
                            .updatedAt(OffsetDateTime.now())
                            .build()
            );

            AasScoreResponse response = service.createScore(request);

            ArgumentCaptor<DailyAasLog> captor = ArgumentCaptor.forClass(DailyAasLog.class);
            verify(dailyAasLogRepository).saveAndFlush(captor.capture());
            assertThat(captor.getValue().getTrackingDate()).isEqualTo(today);
            assertThat(captor.getValue().getOnsetAt()).isNull();
            assertThat(captor.getValue().getDiscomfortLevel()).isNull();
            assertThat(response.getDailyAasScore()).isEqualTo(0);
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu has_swelling_episode thì báo lỗi thiếu tham số")
        void createScore_missingSwellingFlag_throwsMissingRequiredParameter() {
            CreateAasScoreRequest request = CreateAasScoreRequest.builder().build();

            assertError(ErrorCode.MISSING_REQUIRED_PARAMETER, () -> service.createScore(request));
            assertError(ErrorCode.MISSING_REQUIRED_PARAMETER, () -> service.createScore(null));
            verify(dailyAasLogRepository, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Điểm thành phần ngoài khoảng 0-3 thì báo lỗi AAS7_SCORE_OUT_OF_RANGE")
        void createScore_scoreOutOfRange_throwsOutOfRange() {
            CreateAasScoreRequest tooHigh = CreateAasScoreRequest.builder()
                    .hasSwellingEpisode(true)
                    .discomfortLevel(4)
                    .activityLimitation(1)
                    .appearanceImpact(1)
                    .overallSeverity(1)
                    .build();
            CreateAasScoreRequest negative = CreateAasScoreRequest.builder()
                    .hasSwellingEpisode(true)
                    .discomfortLevel(1)
                    .activityLimitation(-1)
                    .appearanceImpact(1)
                    .overallSeverity(1)
                    .build();

            assertError(ErrorCode.AAS7_SCORE_OUT_OF_RANGE, () -> service.createScore(tooHigh));
            assertError(ErrorCode.AAS7_SCORE_OUT_OF_RANGE, () -> service.createScore(negative));
        }

        @Test
        @DisplayName("[Unhappy Path] Ngày có phù mạch nhưng thiếu điểm thành phần thì báo lỗi")
        void createScore_withSwellingMissingScores_throwsInvalidParameter() {
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .hasSwellingEpisode(true)
                    .discomfortLevel(1)
                    .activityLimitation(2)
                    .appearanceImpact(null)
                    .overallSeverity(1)
                    .build();

            assertError(ErrorCode.INVALID_PARAMETER_VALUE, () -> service.createScore(request));
        }

        @Test
        @DisplayName("[Unhappy Path] Ngày không phù mạch nhưng lại gửi điểm thành phần thì báo lỗi")
        void createScore_withoutSwellingWithScores_throwsInvalidParameter() {
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .hasSwellingEpisode(false)
                    .discomfortLevel(1)
                    .build();

            assertError(ErrorCode.INVALID_PARAMETER_VALUE, () -> service.createScore(request));
        }

        @Test
        @DisplayName("[Unhappy Path] onset_at vượt quá 50 ký tự thì báo lỗi")
        void createScore_onsetTooLong_throwsInvalidParameter() {
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .hasSwellingEpisode(false)
                    .onsetAt("a".repeat(51))
                    .build();

            assertError(ErrorCode.INVALID_PARAMETER_VALUE, () -> service.createScore(request));
        }

        @Test
        @DisplayName("[Unhappy Path] record_id thuộc bệnh nhân khác thì báo lỗi từ chối truy cập")
        void createScore_recordBelongsToAnotherPatient_throwsAccessDenied() {
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .recordId(RECORD_ID)
                    .hasSwellingEpisode(false)
                    .build();

            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(OTHER_PATIENT_ID, "MAN")));

            assertError(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA, () -> service.createScore(request));
        }

        @Test
        @DisplayName("[Unhappy Path] record_id không phải hồ sơ mạn tính thì báo lỗi RECORD_TYPE_MISMATCH")
        void createScore_nonChronicRecord_throwsRecordTypeMismatch() {
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .recordId(RECORD_ID)
                    .hasSwellingEpisode(false)
                    .build();

            when(medicalRecordRepository.findById(RECORD_ID)).thenReturn(Optional.of(record(PATIENT_ID, "CAP")));

            assertError(ErrorCode.RECORD_TYPE_MISMATCH, () -> service.createScore(request));
        }

        @Test
        @DisplayName("[Unhappy Path] Đã tồn tại nhật ký AAS trong ngày thì báo lỗi xung đột")
        void createScore_duplicateDay_throwsConflict() {
            LocalDate date = LocalDate.of(2026, 12, 20);
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .date(date)
                    .hasSwellingEpisode(false)
                    .build();

            when(dailyAasLogRepository.existsByPatientIdAndTrackingDate(PATIENT_ID, date)).thenReturn(true);

            assertError(ErrorCode.AAS7_RECORD_ALREADY_EXISTS_TODAY, () -> service.createScore(request));
        }

        @Test
        @DisplayName("[Exception Path] Trùng ràng buộc duy nhất khi lưu đồng thời thì ánh xạ thành AAS7_RECORD_ALREADY_EXISTS_TODAY")
        void createScore_concurrentDuplicateConstraint_throwsConflict() {
            LocalDate date = LocalDate.of(2026, 12, 20);
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .date(date)
                    .hasSwellingEpisode(false)
                    .build();

            when(dailyAasLogRepository.existsByPatientIdAndTrackingDate(PATIENT_ID, date)).thenReturn(false);
            when(dailyAasLogRepository.saveAndFlush(any(DailyAasLog.class)))
                    .thenThrow(new DataIntegrityViolationException("dup",
                            new RuntimeException("duplicate key value violates unique constraint \"uq_nhatkyaas_benhnhan_ngay\"")));

            assertError(ErrorCode.AAS7_RECORD_ALREADY_EXISTS_TODAY, () -> service.createScore(request));
        }

        @Test
        @DisplayName("[Exception Path] Lỗi DataIntegrityViolationException khác được ném lại nguyên vẹn")
        void createScore_otherDataIntegrityViolation_rethrows() {
            LocalDate date = LocalDate.of(2026, 12, 20);
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .date(date)
                    .hasSwellingEpisode(false)
                    .build();

            when(dailyAasLogRepository.existsByPatientIdAndTrackingDate(PATIENT_ID, date)).thenReturn(false);
            when(dailyAasLogRepository.saveAndFlush(any(DailyAasLog.class)))
                    .thenThrow(new DataIntegrityViolationException("other constraint"));

            assertThatThrownBy(() -> service.createScore(request))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("[Exception Path] Không tìm thấy UserAccount của người gọi thì từ chối truy cập")
        void createScore_userAccountMissing_throwsAccessDenied() {
            when(userAccountRepository.findById(ACCOUNT_ID)).thenReturn(Optional.empty());
            CreateAasScoreRequest request = CreateAasScoreRequest.builder()
                    .hasSwellingEpisode(false)
                    .build();

            assertError(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA, () -> service.createScore(request));
        }
    }

    @Nested
    @DisplayName("AAS7_SCORE_UPDATE_DAILY_SCORE")
    class UpdateScoreTests {

        @Test
        @DisplayName("[Happy Path] Cập nhật một phần bản ghi có phù mạch vẫn giữ nguyên các điểm không gửi")
        void updateScore_partialUpdateOnSwellingEntry_mergesScores() {
            DailyAasLog existing = logEntry(true, LocalDate.of(2026, 12, 20));
            UpdateAasScoreRequest request = UpdateAasScoreRequest.builder()
                    .discomfortLevel(3)
                    .onsetAt("09:15")
                    .build();

            when(dailyAasLogRepository.findById(AAS_ID)).thenReturn(Optional.of(existing));
            when(dailyAasLogRepository.saveAndFlush(any(DailyAasLog.class))).thenAnswer(inv -> inv.getArgument(0));

            AasScoreResponse response = service.updateScore(AAS_ID, request);

            assertThat(response.getDiscomfortLevel()).isEqualTo(3);
            assertThat(response.getActivityLimitation()).isEqualTo(1);
            assertThat(response.getAppearanceImpact()).isEqualTo(3);
            assertThat(response.getOverallSeverity()).isEqualTo(2);
            assertThat(response.getOnsetAt()).isEqualTo("09:15");
        }

        @Test
        @DisplayName("[Alternate Path] Chuyển has_swelling_episode thành false sẽ xóa toàn bộ 4 điểm")
        void updateScore_setSwellingFalse_clearsAllScores() {
            DailyAasLog existing = logEntry(true, LocalDate.of(2026, 12, 20));
            UpdateAasScoreRequest request = UpdateAasScoreRequest.builder()
                    .hasSwellingEpisode(false)
                    .build();

            when(dailyAasLogRepository.findById(AAS_ID)).thenReturn(Optional.of(existing));
            when(dailyAasLogRepository.saveAndFlush(any(DailyAasLog.class))).thenAnswer(inv -> inv.getArgument(0));

            AasScoreResponse response = service.updateScore(AAS_ID, request);

            assertThat(response.getHasSwellingEpisode()).isFalse();
            assertThat(response.getDiscomfortLevel()).isNull();
            assertThat(response.getActivityLimitation()).isNull();
            assertThat(response.getAppearanceImpact()).isNull();
            assertThat(response.getOverallSeverity()).isNull();
        }

        @Test
        @DisplayName("[Unhappy Path] Không gửi trường nào để cập nhật thì báo lỗi thiếu tham số")
        void updateScore_emptyRequest_throwsMissingRequiredParameter() {
            assertError(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    () -> service.updateScore(AAS_ID, UpdateAasScoreRequest.builder().build()));
            assertError(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    () -> service.updateScore(AAS_ID, null));
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy nhật ký AAS cần cập nhật thì báo lỗi RESOURCE_NOT_FOUND")
        void updateScore_notFound_throwsResourceNotFound() {
            when(dailyAasLogRepository.findById(AAS_ID)).thenReturn(Optional.empty());
            UpdateAasScoreRequest request = UpdateAasScoreRequest.builder().hasSwellingEpisode(false).build();

            assertError(ErrorCode.RESOURCE_NOT_FOUND, () -> service.updateScore(AAS_ID, request));
        }

        @Test
        @DisplayName("[Unhappy Path] Cập nhật nhật ký của bệnh nhân khác thì từ chối truy cập")
        void updateScore_anotherPatientsEntry_throwsAccessDenied() {
            DailyAasLog otherEntry = logEntry(false, LocalDate.of(2026, 12, 20));
            otherEntry.setPatientId(OTHER_PATIENT_ID);
            when(dailyAasLogRepository.findById(AAS_ID)).thenReturn(Optional.of(otherEntry));

            UpdateAasScoreRequest request = UpdateAasScoreRequest.builder().onsetAt("10:00").build();

            assertError(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA, () -> service.updateScore(AAS_ID, request));
        }

        @Test
        @DisplayName("[Unhappy Path] Điểm cập nhật ngoài khoảng 0-3 thì báo lỗi AAS7_SCORE_OUT_OF_RANGE")
        void updateScore_scoreOutOfRange_throwsOutOfRange() {
            DailyAasLog existing = logEntry(true, LocalDate.of(2026, 12, 20));
            when(dailyAasLogRepository.findById(AAS_ID)).thenReturn(Optional.of(existing));

            UpdateAasScoreRequest request = UpdateAasScoreRequest.builder().overallSeverity(5).build();

            assertError(ErrorCode.AAS7_SCORE_OUT_OF_RANGE, () -> service.updateScore(AAS_ID, request));
        }

        @Test
        @DisplayName("[Unhappy Path] Gửi điểm vào nhật ký không phù mạch khi không bật has_swelling_episode thì báo lỗi")
        void updateScore_scoresOnNoSwellingWithoutFlag_throwsInvalidParameter() {
            DailyAasLog existing = logEntry(false, LocalDate.of(2026, 12, 20));
            when(dailyAasLogRepository.findById(AAS_ID)).thenReturn(Optional.of(existing));

            UpdateAasScoreRequest request = UpdateAasScoreRequest.builder().discomfortLevel(2).build();

            assertError(ErrorCode.INVALID_PARAMETER_VALUE, () -> service.updateScore(AAS_ID, request));
        }

        @Test
        @DisplayName("[Unhappy Path] Chuyển từ không phù mạch sang có phù mạch nhưng thiếu điểm thì báo lỗi")
        void updateScore_enableSwellingWithoutAllScores_throwsInvalidParameter() {
            DailyAasLog existing = logEntry(false, LocalDate.of(2026, 12, 20));
            when(dailyAasLogRepository.findById(AAS_ID)).thenReturn(Optional.of(existing));

            UpdateAasScoreRequest request = UpdateAasScoreRequest.builder()
                    .hasSwellingEpisode(true)
                    .discomfortLevel(1)
                    .build();

            assertError(ErrorCode.INVALID_PARAMETER_VALUE, () -> service.updateScore(AAS_ID, request));
        }
    }

    @Nested
    @DisplayName("AAS7_SCORE_LIST_PATIENT_SCORES")
    class GetPatientScoresTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân xem lịch sử nhật ký AAS của chính mình")
        void getPatientScores_patientReadsOwn_returnsList() {
            LocalDate from = LocalDate.of(2026, 12, 1);
            LocalDate to = LocalDate.of(2026, 12, 20);
            when(dailyAasLogRepository.findByPatientIdFiltered(PATIENT_ID, from, to))
                    .thenReturn(List.of(logEntry(true, LocalDate.of(2026, 12, 20))));

            List<Aas7DailyScoreResponse> result = service.getPatientScores(PATIENT_ID, from, to);

            assertThat(result).hasSize(1);
            Aas7DailyScoreResponse item = result.getFirst();
            assertThat(item.getAas7ScoreId()).isEqualTo(AAS_ID);
            assertThat(item.getPatientId()).isEqualTo(PATIENT_ID);
            assertThat(item.getChronicRecordId()).isEqualTo(RECORD_ID);
            assertThat(item.getOnsetTime()).isEqualTo("08:30");
            assertThat(item.getDailyAasScore()).isEqualTo(8);
        }

        @Test
        @DisplayName("[Happy Path] Bác sĩ xem lịch sử nhật ký AAS của bất kỳ bệnh nhân nào")
        void getPatientScores_doctorReadsAnyPatient_returnsList() {
            authenticateAs(999L, "doctor");
            when(dailyAasLogRepository.findByPatientIdFiltered(OTHER_PATIENT_ID, null, null))
                    .thenReturn(List.of());

            List<Aas7DailyScoreResponse> result = service.getPatientScores(OTHER_PATIENT_ID, null, null);

            assertThat(result).isEmpty();
            verify(userAccountRepository, never()).findById(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân xem nhật ký của bệnh nhân khác thì từ chối truy cập")
        void getPatientScores_patientReadsOther_throwsAccessDenied() {
            assertError(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                    () -> service.getPatientScores(OTHER_PATIENT_ID, null, null));
        }

        @Test
        @DisplayName("[Unhappy Path] from_date lớn hơn to_date thì báo lỗi tham số không hợp lệ")
        void getPatientScores_fromDateAfterToDate_throwsInvalidParameter() {
            LocalDate from = LocalDate.of(2026, 12, 21);
            LocalDate to = LocalDate.of(2026, 12, 20);

            assertError(ErrorCode.INVALID_PARAMETER_VALUE,
                    () -> service.getPatientScores(PATIENT_ID, from, to));
        }
    }
}
