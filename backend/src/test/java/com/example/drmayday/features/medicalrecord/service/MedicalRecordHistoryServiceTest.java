package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.ClinicRoom;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.features.medicalrecord.dto.ExamHistoryResponse;
import com.example.drmayday.features.medicalrecord.service.impl.MedicalRecordServiceImpl;
import com.example.drmayday.repository.AcuteUrticariaRecordRepository;
import com.example.drmayday.repository.AllergyOnsetContextRepository;
import com.example.drmayday.repository.ChronicUrticariaRecordRepository;
import com.example.drmayday.repository.ClinicRoomRepository;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.InfectionStatusRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.PersonalMedicalHistoryRepository;
import com.example.drmayday.repository.PreviousDiseaseEpisodeRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MedicalRecordHistoryServiceTest {

    private static final Long PATIENT_ID = 9L;

    @Mock private MedicalRecordRepository medicalRecordRepo;
    @Mock private AcuteUrticariaRecordRepository acuteRepo;
    @Mock private ChronicUrticariaRecordRepository chronicRepo;
    @Mock private PersonalMedicalHistoryRepository selfHistoryRepo;
    @Mock private MedicalVisitRepository visitRepo;
    @Mock private PatientRepository patientRepo;
    @Mock private AllergyOnsetContextRepository allergyRepo;
    @Mock private PreviousDiseaseEpisodeRepository previousEpisodesRepo;
    @Mock private InfectionStatusRepository infectionRepo;
    @Mock private PersonRepository personRepo;
    @Mock private ClinicRoomRepository clinicRoomRepo;
    @Mock private FormAnswerRepository formAnswerRepo;

    @InjectMocks
    private MedicalRecordServiceImpl service;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private static MedicalVisit visit(Long id, Long doctorId, Long clinicId, String status) {
        return MedicalVisit.builder()
                .medicalVisitId(id)
                .medicalRecordId(100L)
                .medicalRecordType("CAP")
                .physicianId(doctorId)
                .clinicRoomId(clinicId)
                .visitDate(LocalDate.of(2026, 12, 1))
                .visitNumber(id.intValue())
                .status(status)
                .build();
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_PATIENT_RECORD_HISTORY")
    class GetPatientRecordHistoryTests {

        @Test
        @DisplayName("[Happy Path] Exams include doctor and clinic names resolved with one query each")
        void getPatientRecordHistory_withDoctorsAndClinics_includesNames() {
            when(patientRepo.existsById(PATIENT_ID)).thenReturn(true);
            when(visitRepo.findByPatientIdOrderByVisitDateDesc(PATIENT_ID)).thenReturn(List.of(
                    visit(2L, 7L, 3L, "completed"), visit(1L, 7L, null, "draft")));
            when(personRepo.findFullNamesByIds(any())).thenReturn(Map.of(7L, "BS. Nguyễn Văn A"));
            when(clinicRoomRepo.findAllById(any())).thenReturn(List.of(
                    ClinicRoom.builder().clinicRoomId(3L).branchId(1L).name("Phòng khám Da liễu 1").build()));

            List<ExamHistoryResponse> result = service.getPatientRecordHistory(String.valueOf(PATIENT_ID));

            assertThat(result).hasSize(2);
            ExamHistoryResponse first = result.get(0);
            assertThat(first.getStatus()).isEqualTo("completed");
            assertThat(first.getMaBacSi()).isEqualTo(7L);
            assertThat(first.getDoctor().getDoctorId()).isEqualTo(7L);
            assertThat(first.getDoctor().getDoctorName()).isEqualTo("BS. Nguyễn Văn A");
            assertThat(first.getClinic().getClinicId()).isEqualTo(3L);
            assertThat(first.getClinic().getClinicName()).isEqualTo("Phòng khám Da liễu 1");
            assertThat(result.get(1).getStatus()).isEqualTo("draft");
            assertThat(result.get(1).getDoctor().getDoctorName()).isEqualTo("BS. Nguyễn Văn A");
            assertThat(result.get(1).getClinic()).isNull();
            verify(personRepo, times(1)).findFullNamesByIds(any());
            verify(clinicRoomRepo, times(1)).findAllById(any());
        }

        @Test
        @DisplayName("[Alternate Path] Lọc lịch sử theo status chỉ trả đúng phiên khám tương ứng")
        void getPatientRecordHistory_withStatusFilter_filtersCorrectly() {
            when(patientRepo.existsById(PATIENT_ID)).thenReturn(true);
            when(visitRepo.findByPatientIdOrderByVisitDateDesc(PATIENT_ID)).thenReturn(List.of(
                    visit(2L, 7L, null, "completed"), visit(1L, 7L, null, "draft")));
            when(personRepo.findFullNamesByIds(any())).thenReturn(Map.of(7L, "BS. Nguyễn Văn A"));

            List<ExamHistoryResponse> result = service.getPatientRecordHistory(String.valueOf(PATIENT_ID), "draft");

            assertThat(result).hasSize(1);
            assertThat(result.get(0).getExamId()).isEqualTo(1L);
            assertThat(result.get(0).getStatus()).isEqualTo("draft");
        }

        @Test
        @DisplayName("[Unhappy Path] Lọc status không hợp lệ báo INVALID_PARAMETER_VALUE")
        void getPatientRecordHistory_invalidStatus_throwsInvalidParameter() {
            when(patientRepo.existsById(PATIENT_ID)).thenReturn(true);

            assertThatThrownBy(() -> service.getPatientRecordHistory(String.valueOf(PATIENT_ID), "invalid"))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.INVALID_PARAMETER_VALUE));
            verifyNoInteractions(visitRepo);
        }

        @Test
        @DisplayName("[Alternate Path] No exams — returns an empty list without clinic lookups")
        void getPatientRecordHistory_noExams_returnsEmptyList() {
            when(patientRepo.existsById(PATIENT_ID)).thenReturn(true);
            when(visitRepo.findByPatientIdOrderByVisitDateDesc(PATIENT_ID)).thenReturn(List.of());

            assertThat(service.getPatientRecordHistory(String.valueOf(PATIENT_ID))).isEmpty();
            verify(clinicRoomRepo, never()).findAllById(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Unknown patient — throws not found before loading exams")
        void getPatientRecordHistory_unknownPatient_throwsNotFound() {
            when(patientRepo.existsById(PATIENT_ID)).thenReturn(false);

            assertThatThrownBy(() -> service.getPatientRecordHistory(String.valueOf(PATIENT_ID)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.USER_ACCOUNT_NOT_FOUND));
            verifyNoInteractions(visitRepo, personRepo, clinicRoomRepo);
        }
    }
}
