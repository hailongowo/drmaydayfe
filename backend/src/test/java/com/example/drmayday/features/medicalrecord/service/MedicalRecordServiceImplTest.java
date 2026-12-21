package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.AcuteUrticariaRecord;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.features.medicalrecord.dto.MedicalRecordDetailResponse;
import com.example.drmayday.features.medicalrecord.dto.MedicalRecordResponse;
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
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MedicalRecordServiceImplTest {

    private static final Long RECORD_ID = 100L;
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

    private static MedicalRecord record(String templateId) {
        Person person = Person.builder().personId(PATIENT_ID).fullName("Nguyễn Văn A").build();
        Patient patient = Patient.builder().patientId(PATIENT_ID).person(person).build();
        return MedicalRecord.builder()
                .medicalRecordId(RECORD_ID)
                .patientId(PATIENT_ID)
                .medicalRecordType("CAP")
                .templateId(templateId)
                .status("draft")
                .patient(patient)
                .build();
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_LIST_MEDICAL_RECORDS")
    class ListMedicalRecordsTests {

        @Test
        @DisplayName("[Happy Path] Danh sách hồ sơ trả template_id đúng cho cả hồ sơ cố định và form động")
        void listMedicalRecords_returnsTemplateIdForFixedAndDynamicRecords() {
            MedicalRecord fixed = record(null);
            MedicalRecord dynamic = record("TMPL_URT");
            when(medicalRecordRepo.findFiltered(eq(PATIENT_ID), eq(null), eq(null), any(Pageable.class)))
                    .thenReturn(new PageImpl<>(List.of(fixed, dynamic)));

            Page<MedicalRecordResponse> result = service.listMedicalRecords("9", null, null, 1, 20);

            assertThat(result.getContent()).hasSize(2);
            assertThat(result.getContent().get(0).getTemplateId()).isNull();
            assertThat(result.getContent().get(1).getTemplateId()).isEqualTo("TMPL_URT");
        }

        private void loginAsPatient() {
            UserPrincipal principal = UserPrincipal.create(50L, PATIENT_ID, "0900000009", "benh_nhan");
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        }

        @Test
        @DisplayName("[Alternate Path] Bệnh nhân không truyền patient_id hoặc truyền id của mình: chỉ nhận hồ sơ của chính mình")
        void listMedicalRecords_patientSeesOnlyOwnRecords() {
            loginAsPatient();
            when(medicalRecordRepo.findFiltered(eq(PATIENT_ID), eq("MAN"), eq(null), any(Pageable.class)))
                    .thenReturn(new PageImpl<>(List.of(record(null))));

            assertThat(service.listMedicalRecords(null, "MAN", null, 1, 20).getContent()).hasSize(1);
            assertThat(service.listMedicalRecords("9", "MAN", null, 1, 20).getContent()).hasSize(1);
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân truyền patient_id của người khác bị CANNOT_ACCESS_ANOTHER_USER_DATA")
        void listMedicalRecords_patientAskingForAnotherPatient_isRefused() {
            loginAsPatient();

            assertThatThrownBy(() -> service.listMedicalRecords("10", null, null, 1, 20))
                    .isInstanceOf(AppException.class)
                    .extracting(ex -> ((AppException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
            verify(medicalRecordRepo, never()).findFiltered(any(), any(), any(), any());
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_MEDICAL_RECORD")
    class GetMedicalRecordTests {

        @Test
        @DisplayName("[Happy Path] Chi tiết hồ sơ trả template_id là null cho hồ sơ cố định và giá trị cho form động")
        void getMedicalRecord_includesTemplateId() {
            when(medicalRecordRepo.findById(RECORD_ID)).thenReturn(Optional.of(record("TMPL_URT")));
            when(acuteRepo.findById(RECORD_ID)).thenReturn(Optional.empty());
            when(selfHistoryRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(allergyRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(previousEpisodesRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(infectionRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());

            MedicalRecordDetailResponse detail = service.getMedicalRecord(String.valueOf(RECORD_ID));

            assertThat(detail.getRecord().getTemplateId()).isEqualTo("TMPL_URT");

            when(medicalRecordRepo.findById(RECORD_ID)).thenReturn(Optional.of(record(null)));
            MedicalRecordDetailResponse fixedDetail = service.getMedicalRecord(String.valueOf(RECORD_ID));
            assertThat(fixedDetail.getRecord().getTemplateId()).isNull();
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_DELETE_MEDICAL_RECORD")
    class DeleteMedicalRecordTests {

        @Test
        @DisplayName("[Happy Path] Xóa hồ sơ bệnh án xóa luôn câu trả lời form động và subtype")
        void deleteMedicalRecord_deletesFormAnswersBeforeDeletingRecord() {
            MedicalRecord rec = record("TMPL_URT");
            AcuteUrticariaRecord acute = AcuteUrticariaRecord.builder().medicalRecordId(RECORD_ID).build();
            when(medicalRecordRepo.findById(RECORD_ID)).thenReturn(Optional.of(rec));
            when(selfHistoryRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(allergyRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(previousEpisodesRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(infectionRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(acuteRepo.findById(RECORD_ID)).thenReturn(Optional.of(acute));

            service.deleteMedicalRecord(String.valueOf(RECORD_ID));

            InOrder inOrder = inOrder(formAnswerRepo, acuteRepo, medicalRecordRepo);
            inOrder.verify(formAnswerRepo).deleteByMedicalRecordId(RECORD_ID);
            inOrder.verify(acuteRepo).delete(acute);
            inOrder.verify(medicalRecordRepo).delete(rec);
            inOrder.verify(medicalRecordRepo).flush();
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ còn dữ liệu con khác (phiên khám/đơn thuốc) vẫn bị chặn với MEDICAL_RECORD_HAS_CHILD_DATA")
        void deleteMedicalRecord_withRestrictedChildren_throwsConflict() {
            MedicalRecord rec = record(null);
            when(medicalRecordRepo.findById(RECORD_ID)).thenReturn(Optional.of(rec));
            when(selfHistoryRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(allergyRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(previousEpisodesRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(infectionRepo.findByMedicalRecordId(RECORD_ID)).thenReturn(Optional.empty());
            when(acuteRepo.findById(RECORD_ID)).thenReturn(Optional.empty());
            doThrow(new DataIntegrityViolationException("fk_phienkham_hosobenhan"))
                    .when(medicalRecordRepo).flush();

            assertThatThrownBy(() -> service.deleteMedicalRecord(String.valueOf(RECORD_ID)))
                    .isInstanceOfSatisfying(AppException.class,
                            ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.MEDICAL_RECORD_HAS_CHILD_DATA));
            verify(formAnswerRepo).deleteByMedicalRecordId(RECORD_ID);
        }
    }
}
