package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.ChronicVisit;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.PromsResult;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.medicalrecord.dto.PromsResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPromsRequest;
import com.example.drmayday.features.medicalrecord.service.impl.PromsServiceImpl;
import com.example.drmayday.repository.ChronicVisitRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PromsResultRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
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
class PromsServiceImplTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-18T09:00:00Z"), ZoneOffset.UTC);

    @Mock
    private MedicalVisitRepository medicalVisitRepository;
    @Mock
    private MedicalRecordRepository medicalRecordRepository;
    @Mock
    private ChronicVisitRepository chronicVisitRepository;
    @Mock
    private PromsResultRepository promsResultRepository;
    @Mock
    private UserAccountRepository userAccountRepository;

    private PromsServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new PromsServiceImpl(
                medicalVisitRepository,
                medicalRecordRepository,
                chronicVisitRepository,
                promsResultRepository,
                userAccountRepository,
                FIXED_CLOCK);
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

    @Nested
    @DisplayName("CHRONIC_UPSERT_PROMS")
    class UpsertPromsTests {

        @Test
        @DisplayName("[Happy Path] Tạo mới kết quả PROMs với đầy đủ các giá trị biên hợp lệ")
        void upsertProms_createBoundaryValues_succeeds() {
            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(chronicVisitRepository.existsById(20L)).thenReturn(false);
            when(promsResultRepository.findFirstByChronicVisitIdOrderByUpdatedAtDescPromsResultIdDesc(20L))
                    .thenReturn(Optional.empty());
            when(promsResultRepository.saveAndFlush(any(PromsResult.class))).thenAnswer(inv -> {
                PromsResult r = inv.getArgument(0);
                r.setPromsResultId(88L);
                return r;
            });

            UpsertPromsRequest req = UpsertPromsRequest.builder()
                    .examId(20L)
                    .uctScore(16)
                    .aectScore(0)
                    .actLegacyScore(16)
                    .dlqiScore(30)
                    .cuQ2olScore(new BigDecimal("999.99"))
                    .build();

            PromsResponse res = service.upsertProms(req);

            assertThat(res.getPromsId()).isEqualTo(88L);
            assertThat(res.getExamId()).isEqualTo(20L);
            assertThat(res.getRecordId()).isEqualTo(5L);
            assertThat(res.getRecordType()).isEqualTo("MAN");
            assertThat(res.getUctScore()).isEqualTo(16);
            assertThat(res.getAectScore()).isZero();
            assertThat(res.getActLegacyScore()).isEqualTo(16);
            assertThat(res.getDlqiScore()).isEqualTo(30);
            assertThat(res.getCuQ2olScore()).isEqualByComparingTo("999.99");
            assertThat(res.getUpdatedAt()).isEqualTo(OffsetDateTime.now(FIXED_CLOCK));
            verify(chronicVisitRepository).saveAndFlush(any(ChronicVisit.class));
        }

        @Test
        @DisplayName("[Happy Path] Cập nhật bản ghi PROMs đã có với trường lưu nháp một phần")
        void upsertProms_updateExistingPartial_succeeds() {
            PromsResult existing = PromsResult.builder()
                    .promsResultId(88L)
                    .chronicVisitId(20L)
                    .uctScore((short) 10)
                    .build();
            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(chronicVisitRepository.existsById(20L)).thenReturn(true);
            when(promsResultRepository.findFirstByChronicVisitIdOrderByUpdatedAtDescPromsResultIdDesc(20L))
                    .thenReturn(Optional.of(existing));
            when(promsResultRepository.saveAndFlush(any(PromsResult.class)))
                    .thenAnswer(inv -> inv.getArgument(0));

            PromsResponse res = service.upsertProms(UpsertPromsRequest.builder()
                    .examId(20L)
                    .uctScore(14)
                    .build());

            assertThat(res.getPromsId()).isEqualTo(88L);
            assertThat(res.getUctScore()).isEqualTo(14);
            assertThat(res.getDlqiScore()).isNull();
        }

        @Test
        @DisplayName("[Unhappy Path] Điểm PROMs vượt ngưỡng cho phép báo INVALID_PARAMETER_VALUE")
        void upsertProms_outOfRange_throwsInvalidParameter() {
            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));

            assertThatThrownBy(() -> service.upsertProms(UpsertPromsRequest.builder().examId(20L).uctScore(17).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            assertThatThrownBy(() -> service.upsertProms(UpsertPromsRequest.builder().examId(20L).dlqiScore(31).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            assertThatThrownBy(() -> service.upsertProms(
                    UpsertPromsRequest.builder().examId(20L).cuQ2olScore(new BigDecimal("-0.01")).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));

            assertThatThrownBy(() -> service.upsertProms(
                    UpsertPromsRequest.builder().examId(20L).cuQ2olScore(new BigDecimal("1000.00")).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên khám loại CAP báo RECORD_TYPE_MISMATCH")
        void upsertProms_capVisit_throwsTypeMismatch() {
            when(medicalVisitRepository.findById(30L)).thenReturn(Optional.of(
                    MedicalVisit.builder().medicalVisitId(30L).medicalRecordId(6L).medicalRecordType("CAP").build()));

            assertThatThrownBy(() -> service.upsertProms(UpsertPromsRequest.builder().examId(30L).uctScore(12).build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.RECORD_TYPE_MISMATCH));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu exam_id báo MISSING_REQUIRED_PARAMETER")
        void upsertProms_missingExamId_throwsMissingParam() {
            assertThatThrownBy(() -> service.upsertProms(UpsertPromsRequest.builder().build()))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.MISSING_REQUIRED_PARAMETER));
            verifyNoInteractions(medicalVisitRepository);
        }
    }

    @Nested
    @DisplayName("CHRONIC_GET_PROMS")
    class GetPromsTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân xem kết quả PROMs thuộc hồ sơ của chính mình")
        void getProms_patientOwner_returnsProms() {
            authenticate(UserPrincipal.create(200L, 9L, "0912345678", "benh_nhan"));
            UserAccount account = UserAccount.builder().accountId(200L)
                    .person(Person.builder().personId(9L).build()).build();
            MedicalRecord record = MedicalRecord.builder().medicalRecordId(5L).patientId(9L).build();
            PromsResult result = PromsResult.builder()
                    .promsResultId(88L)
                    .chronicVisitId(20L)
                    .uctScore((short) 13)
                    .updatedAt(OffsetDateTime.now(FIXED_CLOCK))
                    .build();

            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(medicalRecordRepository.findById(5L)).thenReturn(Optional.of(record));
            when(userAccountRepository.findById(200L)).thenReturn(Optional.of(account));
            when(promsResultRepository.findFirstByChronicVisitIdOrderByUpdatedAtDescPromsResultIdDesc(20L))
                    .thenReturn(Optional.of(result));

            PromsResponse res = service.getProms(20L);

            assertThat(res.getPromsId()).isEqualTo(88L);
            assertThat(res.getUctScore()).isEqualTo(13);
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân xem kết quả PROMs của người khác bị chặn 403")
        void getProms_otherPatient_throwsForbidden() {
            authenticate(UserPrincipal.create(201L, 999L, "0999999999", "benh_nhan"));
            UserAccount account = UserAccount.builder().accountId(201L)
                    .person(Person.builder().personId(999L).build()).build();
            MedicalRecord otherRecord = MedicalRecord.builder().medicalRecordId(5L).patientId(9L).build();

            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(medicalRecordRepository.findById(5L)).thenReturn(Optional.of(otherRecord));
            when(userAccountRepository.findById(201L)).thenReturn(Optional.of(account));

            assertThatThrownBy(() -> service.getProms(20L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
        }

        @Test
        @DisplayName("[Unhappy Path] Chưa có kết quả PROMs báo RESOURCE_NOT_FOUND")
        void getProms_missingProms_throwsNotFound() {
            when(medicalVisitRepository.findById(20L)).thenReturn(Optional.of(manVisit(20L, 5L)));
            when(promsResultRepository.findFirstByChronicVisitIdOrderByUpdatedAtDescPromsResultIdDesc(20L))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.getProms(20L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));
        }
    }
}
