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
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientDetailResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientPageResponse;
import com.example.drmayday.features.media.service.StorageService;
import com.example.drmayday.repository.AcuteUrticariaRecordRepository;
import com.example.drmayday.repository.ChronicUrticariaRecordRepository;
import com.example.drmayday.repository.ChronicVisitRepository;
import com.example.drmayday.repository.DiseaseActivityAssessmentRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PromsResultRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DoctorPatientServiceImplTest {

    private static final Long PATIENT_ID = 9L;
    private static final List<String> CLOSED_STATUSES = List.of("completed", "cancelled");

    @Mock
    private PatientRepository patientRepository;
    @Mock
    private MedicalRecordRepository medicalRecordRepository;
    @Mock
    private AcuteUrticariaRecordRepository acuteUrticariaRecordRepository;
    @Mock
    private ChronicUrticariaRecordRepository chronicUrticariaRecordRepository;
    @Mock
    private MedicalVisitRepository medicalVisitRepository;
    @Mock
    private ChronicVisitRepository chronicVisitRepository;
    @Mock
    private DiseaseActivityAssessmentRepository diseaseActivityAssessmentRepository;
    @Mock
    private PromsResultRepository promsResultRepository;
    @Mock
    private StorageService storageService;

    private DoctorPatientServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new DoctorPatientServiceImpl(
                patientRepository,
                medicalRecordRepository,
                acuteUrticariaRecordRepository,
                chronicUrticariaRecordRepository,
                medicalVisitRepository,
                chronicVisitRepository,
                diseaseActivityAssessmentRepository,
                promsResultRepository,
                storageService);
    }

    private static Patient patient(String avatarPath) {
        Person person = Person.builder()
                .personId(PATIENT_ID)
                .fullName("Nguyễn Thị Mai")
                .birthDate(LocalDate.of(1992, 5, 14))
                .gender("Nu")
                .phoneNumber("0912345678")
                .provinceCity("Hà Nội")
                .communeWard("Phường Bách Khoa")
                .streetAddress("Số 10")
                .avatarPath(avatarPath)
                .build();
        return Patient.builder()
                .patientId(PATIENT_ID)
                .hisCode("HIS-999")
                .occupation("Can bo cong chuc")
                .ethnicity("Kinh")
                .healthInsuranceNumber("BHYT-123")
                .healthInsuranceValidUntil(LocalDate.of(2030, 12, 31))
                .emergencyContactNameAndAddress("Nguyễn Văn B, Hà Nội")
                .emergencyContactPhone("0988888888")
                .person(person)
                .build();
    }

    @Nested
    @DisplayName("DOCPAT_SEARCH_PATIENTS")
    class SearchPatientsTests {

        @Test
        @DisplayName("[Happy Path] Tìm bệnh nhân theo từ khóa dùng lại query tìm kiếm hiện có và phân trang")
        void searchPatients_validKeyword_returnsPagedSummaries() {
            Pageable expectedPageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "patientId"));
            when(patientRepository.searchAdminPatients("Mai", null, expectedPageable))
                    .thenReturn(new PageImpl<>(List.of(patient(null)), expectedPageable, 1));

            DoctorPatientPageResponse result = service.searchPatients("  Mai ", 1, 20);

            assertThat(result.items()).hasSize(1);
            assertThat(result.items().get(0).patientId()).isEqualTo(PATIENT_ID);
            assertThat(result.items().get(0).fullName()).isEqualTo("Nguyễn Thị Mai");
            assertThat(result.items().get(0).phone()).isEqualTo("0912345678");
            assertThat(result.items().get(0).yearOfBirth()).isEqualTo(1992);
            assertThat(result.items().get(0).gender()).isEqualTo("Nu");
            assertThat(result.totalItems()).isEqualTo(1);
            verify(patientRepository).searchAdminPatients("Mai", null, expectedPageable);
        }

        @Test
        @DisplayName("[Alternate Path] Không có kết quả phù hợp trả danh sách rỗng")
        void searchPatients_noMatch_returnsEmptyPage() {
            when(patientRepository.searchAdminPatients(eq("0999"), eq(null), any(Pageable.class)))
                    .thenReturn(Page.empty());

            DoctorPatientPageResponse result = service.searchPatients("0999", 1, 20);

            assertThat(result.items()).isEmpty();
            assertThat(result.totalItems()).isZero();
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu hoặc rỗng tham số q báo MISSING_REQUIRED_PARAMETER")
        void searchPatients_missingQuery_throwsMissingRequiredParameter() {
            assertThatThrownBy(() -> service.searchPatients(null, 1, 20))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.MISSING_REQUIRED_PARAMETER));
            assertThatThrownBy(() -> service.searchPatients("   ", 1, 20))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.MISSING_REQUIRED_PARAMETER));
            verifyNoInteractions(patientRepository);
        }

        @Test
        @DisplayName("[Unhappy Path] Tham số phân trang không hợp lệ báo INVALID_PARAMETER_VALUE")
        void searchPatients_invalidPaging_throwsInvalidParameter() {
            assertThatThrownBy(() -> service.searchPatients("Mai", 0, 20))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
            assertThatThrownBy(() -> service.searchPatients("Mai", 1, 101))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
            verifyNoInteractions(patientRepository);
        }
    }

    @Nested
    @DisplayName("DOCPAT_GET_PATIENT")
    class GetPatientDetailTests {

        @Test
        @DisplayName("[Happy Path] Lấy chi tiết bệnh nhân có hồ sơ mạn tính đang mở kèm avatar, lần khám và UAS7/UCT gần nhất")
        void getPatientDetail_chronicActiveRecord_returnsFullDetail() {
            OffsetDateTime firstVisit = OffsetDateTime.parse("2026-10-01T08:30:00Z");
            OffsetDateTime assessedAt = OffsetDateTime.parse("2026-10-08T09:00:00Z");
            OffsetDateTime promsUpdatedAt = OffsetDateTime.parse("2026-10-08T09:05:00Z");

            MedicalRecord activeMan = MedicalRecord.builder()
                    .medicalRecordId(55L)
                    .patientId(PATIENT_ID)
                    .medicalRecordType("MAN")
                    .status("active")
                    .firstVisitAt(firstVisit)
                    .outpatientTreatmentStartDate(LocalDate.of(2026, 10, 1))
                    .outpatientTreatmentEndDate(LocalDate.of(2026, 10, 15))
                    .initialClinicDiagnosis("Mày đay mạn tính")
                    .build();
            ChronicUrticariaRecord chronic = ChronicUrticariaRecord.builder()
                    .medicalRecordId(55L)
                    .primaryDiagnosis("CSU")
                    .csuSubtype("CSU Type I")
                    .build();
            MedicalVisit latestVisit = MedicalVisit.builder()
                    .medicalVisitId(101L)
                    .medicalRecordId(55L)
                    .visitNumber(2)
                    .visitDate(LocalDate.of(2026, 10, 8))
                    .build();
            ChronicVisit chronicVisit = ChronicVisit.builder()
                    .medicalVisitId(101L)
                    .followUpDiagnosis("Đáp ứng tốt")
                    .aas7Score((short) 24)
                    .build();
            DiseaseActivityAssessment assessment = DiseaseActivityAssessment.builder()
                    .diseaseActivityAssessmentId(301L)
                    .chronicVisitId(101L)
                    .assessedAt(assessedAt)
                    .uas7TotalWithoutMedication((short) 28)
                    .uas7TotalWithRegularMedication((short) 14)
                    .uas7TotalWithIrregularMedication((short) 20)
                    .build();
            PromsResult proms = PromsResult.builder()
                    .promsResultId(401L)
                    .chronicVisitId(101L)
                    .updatedAt(promsUpdatedAt)
                    .uctScore((short) 13)
                    .aectScore((short) 14)
                    .dlqiScore((short) 4)
                    .build();

            when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient("avatars/p9.png")));
            when(storageService.accessUrl("avatars/p9.png", null)).thenReturn("https://cdn.example/avatars/p9.png");
            when(medicalRecordRepository.findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(PATIENT_ID, CLOSED_STATUSES))
                    .thenReturn(Optional.of(activeMan));
            when(chronicUrticariaRecordRepository.findById(55L)).thenReturn(Optional.of(chronic));
            when(medicalVisitRepository.findFirstByMedicalRecordIdOrderByVisitDateDescVisitNumberDescMedicalVisitIdDesc(55L))
                    .thenReturn(Optional.of(latestVisit));
            when(chronicVisitRepository.findById(101L)).thenReturn(Optional.of(chronicVisit));
            when(medicalVisitRepository.findVisitIdsByMedicalRecordId(55L)).thenReturn(List.of(100L, 101L));
            when(diseaseActivityAssessmentRepository.findByChronicVisitIdInOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(List.of(100L, 101L)))
                    .thenReturn(List.of(assessment));
            when(promsResultRepository.findByChronicVisitIdInOrderByUpdatedAtDescPromsResultIdDesc(List.of(100L, 101L)))
                    .thenReturn(List.of(proms));

            DoctorPatientDetailResponse detail = service.getPatientDetail(PATIENT_ID);

            assertThat(detail.patientId()).isEqualTo(PATIENT_ID);
            assertThat(detail.fullName()).isEqualTo("Nguyễn Thị Mai");
            assertThat(detail.dateOfBirth()).isEqualTo(LocalDate.of(1992, 5, 14));
            assertThat(detail.yearOfBirth()).isEqualTo(1992);
            assertThat(detail.hisCode()).isEqualTo("HIS-999");
            assertThat(detail.avatarUrl()).isEqualTo("https://cdn.example/avatars/p9.png");
            assertThat(detail.healthInsuranceNumber()).isEqualTo("BHYT-123");
            assertThat(detail.currentRecord()).isNotNull();
            assertThat(detail.currentRecord().recordId()).isEqualTo(55L);
            assertThat(detail.currentRecord().recordType()).isEqualTo("MAN");
            assertThat(detail.currentRecord().firstExaminationAt()).isEqualTo(firstVisit);
            assertThat(detail.currentRecord().primaryDiagnosis()).isEqualTo("CSU");
            assertThat(detail.currentRecord().csuSubtype()).isEqualTo("CSU Type I");
            assertThat(detail.currentRecord().latestExam().examId()).isEqualTo(101L);
            assertThat(detail.currentRecord().latestExam().status()).isEqualTo("draft");
            assertThat(detail.currentRecord().latestExam().followUpDiagnosis()).isEqualTo("Đáp ứng tốt");
            assertThat(detail.currentRecord().latestExam().aas7Score()).isEqualTo(24);
            assertThat(detail.currentRecord().latestUas7().latestScore()).isEqualTo(14);
            assertThat(detail.currentRecord().latestUct().uctScore()).isEqualTo(13);
        }

        @Test
        @DisplayName("[Alternate Path] Hồ sơ đang mở không có, tự fallback sang hồ sơ CAP đã đóng với chẩn đoán cấp")
        void getPatientDetail_closedCapFallback_returnsAcuteDiagnosisSummary() {
            MedicalRecord closedCap = MedicalRecord.builder()
                    .medicalRecordId(60L)
                    .patientId(PATIENT_ID)
                    .medicalRecordType("CAP")
                    .status("completed")
                    .initialClinicDiagnosis("Theo dõi phản vệ")
                    .build();
            AcuteUrticariaRecord acute = AcuteUrticariaRecord.builder()
                    .medicalRecordId(60L)
                    .diagnosedAnaphylaxis(true)
                    .diagnosedSevereAcuteUrticaria(true)
                    .build();

            when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient(null)));
            when(medicalRecordRepository.findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(PATIENT_ID, CLOSED_STATUSES))
                    .thenReturn(Optional.empty());
            when(medicalRecordRepository.findFirstByPatientIdOrderByMedicalRecordIdDesc(PATIENT_ID))
                    .thenReturn(Optional.of(closedCap));
            when(acuteUrticariaRecordRepository.findById(60L)).thenReturn(Optional.of(acute));
            when(medicalVisitRepository.findFirstByMedicalRecordIdOrderByVisitDateDescVisitNumberDescMedicalVisitIdDesc(60L))
                    .thenReturn(Optional.empty());

            DoctorPatientDetailResponse detail = service.getPatientDetail(PATIENT_ID);

            assertThat(detail.avatarUrl()).isNull();
            assertThat(detail.currentRecord()).isNotNull();
            assertThat(detail.currentRecord().recordType()).isEqualTo("CAP");
            assertThat(detail.currentRecord().primaryDiagnosis()).isEqualTo("Phản vệ, Mày đay cấp nặng");
            assertThat(detail.currentRecord().csuSubtype()).isNull();
            assertThat(detail.currentRecord().latestExam()).isNull();
            assertThat(detail.currentRecord().latestUas7()).isNull();
            assertThat(detail.currentRecord().latestUct()).isNull();
        }

        @Test
        @DisplayName("[Alternate Path] Bệnh nhân chưa có hồ sơ bệnh án vẫn trả đủ thông tin cá nhân và current_record=null")
        void getPatientDetail_noMedicalRecord_returnsPatientInfoWithNullCurrentRecord() {
            when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient(null)));
            when(medicalRecordRepository.findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(PATIENT_ID, CLOSED_STATUSES))
                    .thenReturn(Optional.empty());
            when(medicalRecordRepository.findFirstByPatientIdOrderByMedicalRecordIdDesc(PATIENT_ID))
                    .thenReturn(Optional.empty());

            DoctorPatientDetailResponse detail = service.getPatientDetail(PATIENT_ID);

            assertThat(detail.patientId()).isEqualTo(PATIENT_ID);
            assertThat(detail.dateOfBirth()).isEqualTo(LocalDate.of(1992, 5, 14));
            assertThat(detail.hisCode()).isEqualTo("HIS-999");
            assertThat(detail.avatarUrl()).isNull();
            assertThat(detail.currentRecord()).isNull();
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy bệnh nhân báo PATIENT_PROFILE_NOT_FOUND")
        void getPatientDetail_notFound_throwsNotFound() {
            when(patientRepository.findById(999L)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.getPatientDetail(999L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.PATIENT_PROFILE_NOT_FOUND));
        }

        @Test
        @DisplayName("[Unhappy Path] patient_id không dương báo INVALID_PARAMETER_VALUE")
        void getPatientDetail_nonPositiveId_throwsInvalidParameter() {
            assertThatThrownBy(() -> service.getPatientDetail(0L))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
            verifyNoInteractions(patientRepository, medicalRecordRepository);
        }
    }
}
