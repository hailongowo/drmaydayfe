package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.AcuteVisit;
import com.example.drmayday.entity.ChronicVisit;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.features.medicalrecord.dto.CreateExamRequest;
import com.example.drmayday.features.medicalrecord.dto.UpdateExamRequest;
import com.example.drmayday.repository.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ExamServiceTest {

    @Mock private MedicalVisitRepository visitRepository;
    @Mock private MedicalRecordRepository recordRepository;
    @Mock private EmployeeRepository employeeRepository;
    @Mock private ClinicRoomRepository clinicRoomRepository;
    @Mock private ExamFindingsService examFindingsService;
    @Mock private AcuteVisitRepository acuteVisitRepository;
    @Mock private ChronicVisitRepository chronicVisitRepository;
    @Mock private MedicalRecordWriteGuard writeGuard;
    @Mock private org.springframework.context.ApplicationEventPublisher eventPublisher;
    @InjectMocks private ExamService examService;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_CREATE_EXAM")
    class CreateExamTests {
        @Test
        @DisplayName("[Happy Path] Missing visit number is generated and doctor comes from principal")
        void createExam_visitNumberMissing_generatesNextNumber() {
            UserPrincipal principal = UserPrincipal.create(5L, 42L, "doctor", "DOCTOR");
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).medicalRecordType("CAP").build()));
            when(employeeRepository.existsById(42L)).thenReturn(true);
            when(visitRepository.findMaxVisitNumberByMedicalRecordId(3L)).thenReturn(2);
            when(visitRepository.existsByMedicalRecordIdAndVisitNumber(3L, 3)).thenReturn(false);
            when(visitRepository.saveAndFlush(any(MedicalVisit.class))).thenAnswer(invocation -> {
                MedicalVisit visit = invocation.getArgument(0);
                visit.setMedicalVisitId(12L);
                return visit;
            });

            CreateExamRequest request = new CreateExamRequest();
            request.setRecordId(3L);
            var response = examService.createExam(request);

            assertEquals(12L, response.getExamId());
            assertEquals(Integer.valueOf(3), response.getVisitNumber());
            assertEquals(42L, response.getDoctorId());
            assertEquals("draft", response.getStatus());
            verify(acuteVisitRepository).saveAndFlush(argThat((AcuteVisit subtype) -> subtype.getMedicalVisitId().equals(12L)));
            verifyNoInteractions(chronicVisitRepository);
            verifyNoInteractions(eventPublisher);
        }

        @Test
        @DisplayName("[Happy Path] Có ngày hẹn tái khám thì phát thông báo lịch hẹn cho bệnh nhân")
        void createExam_withFollowUpDate_notifiesPatient() {
            UserPrincipal principal = UserPrincipal.create(5L, 42L, "doctor", "DOCTOR");
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).patientId(9L).medicalRecordType("MAN").build()));
            when(employeeRepository.existsById(42L)).thenReturn(true);
            when(visitRepository.saveAndFlush(any(MedicalVisit.class))).thenAnswer(invocation -> {
                MedicalVisit visit = invocation.getArgument(0);
                visit.setMedicalVisitId(15L);
                return visit;
            });

            CreateExamRequest request = new CreateExamRequest();
            request.setRecordId(3L);
            request.setExamDate(java.time.LocalDate.of(2026, 12, 1));
            request.setFollowUpDate(java.time.LocalDate.of(2026, 12, 29));
            examService.createExam(request);

            verify(eventPublisher).publishEvent(argThat((Object event) -> event instanceof com.example.drmayday.features.notification.event.PatientNotificationEvent e
                    && e.patientId().equals(9L)
                    && "appointment".equals(e.type())
                    && "Lịch hẹn tái khám".equals(e.title())
                    && "15".equals(e.referenceId())
                    && e.body().contains("29/12/2026")));
        }

        @Test
        @DisplayName("[Alternate Path] Tạo phiên khám với status=completed lưu đúng trạng thái")
        void createExam_explicitCompletedStatus_savesStatus() {
            UserPrincipal principal = UserPrincipal.create(5L, 42L, "doctor", "DOCTOR");
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).medicalRecordType("MAN").build()));
            when(employeeRepository.existsById(42L)).thenReturn(true);
            when(visitRepository.saveAndFlush(any(MedicalVisit.class))).thenAnswer(invocation -> {
                MedicalVisit visit = invocation.getArgument(0);
                visit.setMedicalVisitId(15L);
                return visit;
            });

            CreateExamRequest request = new CreateExamRequest();
            request.setRecordId(3L);
            request.setStatus("completed");
            var response = examService.createExam(request);

            assertEquals("completed", response.getStatus());
        }

        @Test
        @DisplayName("[Unhappy Path] Tạo phiên khám với status không hợp lệ báo INVALID_PARAMETER_VALUE")
        void createExam_invalidStatus_throwsInvalidParameter() {
            UserPrincipal principal = UserPrincipal.create(5L, 42L, "doctor", "DOCTOR");
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).medicalRecordType("CAP").build()));
            when(employeeRepository.existsById(42L)).thenReturn(true);

            CreateExamRequest request = new CreateExamRequest();
            request.setRecordId(3L);
            request.setStatus("in_progress");

            AppException ex = assertThrows(AppException.class, () -> examService.createExam(request));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
            verify(visitRepository, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("[Happy Path] Tạo phiên khám cho hồ sơ MAN tạo dòng phienkhamman cùng mã phiên khám")
        void createExam_chronicRecord_createsChronicSubtype() {
            UserPrincipal principal = UserPrincipal.create(5L, 42L, "doctor", "DOCTOR");
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).medicalRecordType("MAN").build()));
            when(employeeRepository.existsById(42L)).thenReturn(true);
            when(visitRepository.saveAndFlush(any(MedicalVisit.class))).thenAnswer(invocation -> {
                MedicalVisit visit = invocation.getArgument(0);
                visit.setMedicalVisitId(12L);
                return visit;
            });

            CreateExamRequest request = new CreateExamRequest();
            request.setRecordId(3L);
            examService.createExam(request);

            verify(chronicVisitRepository).saveAndFlush(argThat((ChronicVisit subtype) -> subtype.getMedicalVisitId().equals(12L)));
            verifyNoInteractions(acuteVisitRepository);
        }

        @Test
        @DisplayName("[Unhappy Path] Duplicate visit number is rejected")
        void createExam_duplicateVisitNumber_throwsConflict() {
            UserPrincipal principal = UserPrincipal.create(5L, 42L, "doctor", "DOCTOR");
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).medicalRecordType("CAP").build()));
            when(employeeRepository.existsById(42L)).thenReturn(true);
            when(visitRepository.existsByMedicalRecordIdAndVisitNumber(3L, 1)).thenReturn(true);

            CreateExamRequest request = new CreateExamRequest();
            request.setRecordId(3L);
            request.setVisitNumber(1);
            AppException exception = assertThrows(AppException.class, () -> examService.createExam(request));

            assertEquals(ErrorCode.DUPLICATE_EXAM_SEQUENCE, exception.getErrorCode());
            verify(visitRepository, never()).saveAndFlush(any());
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_UPDATE_EXAM")
    class UpdateExamTests {
        @Test
        @DisplayName("[Happy Path] Chuyển trạng thái phiên khám draft -> completed và ngược lại")
        void updateExam_statusTransitions_updatesStatus() {
            MedicalVisit visit = MedicalVisit.builder()
                    .medicalVisitId(12L)
                    .medicalRecordId(3L)
                    .medicalRecordType("MAN")
                    .visitDate(java.time.LocalDate.of(2026, 12, 1))
                    .status("draft")
                    .build();
            when(visitRepository.findById(12L)).thenReturn(Optional.of(visit));
            when(visitRepository.saveAndFlush(any(MedicalVisit.class))).thenAnswer(inv -> inv.getArgument(0));

            UpdateExamRequest toCompleted = new UpdateExamRequest();
            toCompleted.setStatus("completed");
            assertEquals("completed", examService.updateExam(12L, toCompleted).getStatus());

            UpdateExamRequest keepStatus = new UpdateExamRequest();
            keepStatus.setVisitSummary("Bổ sung ghi chú");
            assertEquals("completed", examService.updateExam(12L, keepStatus).getStatus());

            UpdateExamRequest backToDraft = new UpdateExamRequest();
            backToDraft.setStatus("draft");
            assertEquals("draft", examService.updateExam(12L, backToDraft).getStatus());
            verifyNoInteractions(eventPublisher);
        }

        @Test
        @DisplayName("[Happy Path] Đặt rồi đổi ngày tái khám phát thông báo; gửi lại cùng ngày thì không")
        void updateExam_followUpDateChanges_notifiesPatient() {
            MedicalVisit visit = MedicalVisit.builder()
                    .medicalVisitId(12L)
                    .medicalRecordId(3L)
                    .medicalRecordType("MAN")
                    .visitDate(java.time.LocalDate.of(2026, 12, 1))
                    .status("draft")
                    .build();
            when(visitRepository.findById(12L)).thenReturn(Optional.of(visit));
            when(visitRepository.saveAndFlush(any(MedicalVisit.class))).thenAnswer(inv -> inv.getArgument(0));
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).patientId(9L).medicalRecordType("MAN").build()));

            UpdateExamRequest first = new UpdateExamRequest();
            first.setFollowUpDate(java.time.LocalDate.of(2026, 12, 29));
            examService.updateExam(12L, first);
            examService.updateExam(12L, first);
            UpdateExamRequest moved = new UpdateExamRequest();
            moved.setFollowUpDate(java.time.LocalDate.of(2027, 1, 5));
            examService.updateExam(12L, moved);

            var captor = org.mockito.ArgumentCaptor.forClass(Object.class);
            verify(eventPublisher, times(2)).publishEvent(captor.capture());
            var scheduled = (com.example.drmayday.features.notification.event.PatientNotificationEvent) captor.getAllValues().get(0);
            var changed = (com.example.drmayday.features.notification.event.PatientNotificationEvent) captor.getAllValues().get(1);
            assertEquals("Lịch hẹn tái khám", scheduled.title());
            assertEquals("Lịch tái khám đã thay đổi", changed.title());
            assertTrue(changed.body().contains("05/01/2027"));
            assertEquals("12", changed.referenceId());
        }

        @Test
        @DisplayName("[Unhappy Path] Cập nhật status không hợp lệ báo INVALID_PARAMETER_VALUE")
        void updateExam_invalidStatus_throwsInvalidParameter() {
            MedicalVisit visit = MedicalVisit.builder()
                    .medicalVisitId(12L)
                    .medicalRecordId(3L)
                    .medicalRecordType("MAN")
                    .visitDate(java.time.LocalDate.of(2026, 12, 1))
                    .status("draft")
                    .build();
            when(visitRepository.findById(12L)).thenReturn(Optional.of(visit));

            UpdateExamRequest req = new UpdateExamRequest();
            req.setStatus("cancelled");

            AppException ex = assertThrows(AppException.class, () -> examService.updateExam(12L, req));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
            verify(visitRepository, never()).saveAndFlush(any());
        }
    }

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_LIST_EXAMS")
    class GetListExamsTests {
        @Test
        @DisplayName("[Happy Path] Lọc danh sách phiên khám theo status trả đúng các dòng phù hợp")
        void getListExams_withStatusFilter_queriesByStatus() {
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).patientId(9L).medicalRecordType("MAN").build()));
            MedicalVisit completedVisit = MedicalVisit.builder()
                    .medicalVisitId(12L).medicalRecordId(3L).physicianId(42L)
                    .medicalRecordType("MAN").visitNumber(1).status("completed").build();
            when(visitRepository.findByMedicalRecordIdAndStatusOrderByVisitNumberAsc(3L, "completed"))
                    .thenReturn(java.util.List.of(completedVisit));

            var list = examService.getListExams(3L, "completed");

            assertEquals(1, list.size());
            assertEquals("completed", list.get(0).getStatus());
        }

        @Test
        @DisplayName("[Unhappy Path] Lọc status không hợp lệ báo INVALID_PARAMETER_VALUE")
        void getListExams_invalidStatusFilter_throwsInvalidParameter() {
            when(recordRepository.findById(3L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(3L).patientId(9L).medicalRecordType("MAN").build()));

            AppException ex = assertThrows(AppException.class, () -> examService.getListExams(3L, "pending"));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
            verify(visitRepository, never()).findByMedicalRecordIdAndStatusOrderByVisitNumberAsc(any(), any());
        }
    }
}
