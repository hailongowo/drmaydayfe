package com.example.drmayday.features.form.service;
import com.example.drmayday.features.medicalrecord.service.MedicalRecordWriteGuard;
import com.example.drmayday.features.form.service.FormAnswerWriter.ResolvedAnswer;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.FormAnswer;
import com.example.drmayday.entity.FormTemplate;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.form.dto.AnswerCountResponse;
import com.example.drmayday.features.form.dto.AnswerItemRequest;
import com.example.drmayday.features.form.dto.AnswerResponse;
import com.example.drmayday.features.form.dto.CreateFormRecordRequest;
import com.example.drmayday.features.form.dto.FormRecordResponse;
import com.example.drmayday.features.form.dto.UpsertAnswersRequest;
import com.example.drmayday.features.medicalrecord.service.MedicalRecordCreationService;
import com.example.drmayday.features.medicalrecord.service.MedicalRecordCreationService.NewMedicalRecord;
import com.example.drmayday.repository.EmployeeRepository;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.FormTemplateRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class FormRecordServiceTest {

    private static final long ACCOUNT = 100L;
    private static final long PERSON = 7L;

    @Mock MedicalRecordRepository recordRepository;
    @Mock PatientRepository patientRepository;
    @Mock EmployeeRepository employeeRepository;
    @Mock UserAccountRepository accountRepository;
    @Mock FormTemplateRepository templateRepository;
    @Mock FormAnswerRepository answerRepository;
    @Mock MedicalRecordCreationService creationService;
    @Mock FormAnswerWriter answerWriter;
    @Mock private MedicalRecordWriteGuard writeGuard;
    @InjectMocks FormRecordService service;

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private void loginAs(String role) {
        UserPrincipal principal = UserPrincipal.create(ACCOUNT, PERSON, "0900000000", role);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        Person person = new Person();
        person.setPersonId(PERSON);
        UserAccount account = new UserAccount();
        account.setAccountId(ACCOUNT);
        account.setPerson(person);
        when(accountRepository.findById(ACCOUNT)).thenReturn(Optional.of(account));
        when(templateRepository.findById("T1")).thenReturn(Optional.of(FormTemplate.builder().templateId("T1").active(true).build()));
        when(patientRepository.existsById(any())).thenReturn(true);
        when(employeeRepository.existsById(any())).thenReturn(true);
        when(answerWriter.validate(any(), any(), anyBoolean())).thenReturn(List.of());
        when(creationService.create(any())).thenReturn(MedicalRecord.builder().medicalRecordId(55L).patientId(9L)
                .medicalRecordType("CAP").status("pending").templateId("T1").build());
    }

    private static CreateFormRecordRequest create(Long patientId, List<AnswerItemRequest> answers) {
        return new CreateFormRecordRequest("T1", "CAP", patientId, answers);
    }

    private static AnswerItemRequest item(String q) {
        return new AnswerItemRequest(q, null, null, null);
    }

    @Nested
    @DisplayName("createFormRecord")
    class CreateFormRecord {

        @Test
        @DisplayName("[Happy Path] Bác sĩ tạo hồ sơ: trạng thái in_progress, bác sĩ phụ trách là người gọi, tài khoản tạo là người gọi")
        void doctor() {
            loginAs("bac_si");
            FormRecordResponse response = service.createFormRecord(create(9L, null));

            ArgumentCaptor<NewMedicalRecord> command = ArgumentCaptor.forClass(NewMedicalRecord.class);
            verify(creationService).create(command.capture());
            assertEquals(9L, command.getValue().patientId());
            assertEquals("in_progress", command.getValue().status());
            assertEquals("T1", command.getValue().templateId());
            assertEquals(PERSON, command.getValue().assignedDoctorId());
            assertEquals(ACCOUNT, command.getValue().createdByAccountId());
            assertEquals(55L, response.medicalRecordId());
        }

        @Test
        @DisplayName("[Alternate Path] Bệnh nhân tạo cho chính mình, bỏ qua patient_id, không có bác sĩ phụ trách")
        void patient() {
            loginAs("benh_nhan");
            service.createFormRecord(create(12345L, null));

            ArgumentCaptor<NewMedicalRecord> command = ArgumentCaptor.forClass(NewMedicalRecord.class);
            verify(creationService).create(command.capture());
            assertEquals(PERSON, command.getValue().patientId());
            assertNull(command.getValue().assignedDoctorId());
            verify(answerWriter).validate(eq("T1"), any(), eq(true));
        }

        @Test
        @DisplayName("[Alternate Path] Admin tạo với patient_id, không có bác sĩ phụ trách")
        void admin() {
            loginAs("admin");
            service.createFormRecord(create(9L, null));

            ArgumentCaptor<NewMedicalRecord> command = ArgumentCaptor.forClass(NewMedicalRecord.class);
            verify(creationService).create(command.capture());
            assertNull(command.getValue().assignedDoctorId());
            verify(answerWriter).validate(eq("T1"), any(), eq(false));
        }

        @Test
        @DisplayName("[Happy Path] Câu trả lời ban đầu được kiểm tra trước khi tạo hồ sơ rồi ghi sau đó")
        void answersValidatedBeforeInsertAndWrittenAfter() {
            loginAs("bac_si");
            List<ResolvedAnswer> resolved = java.util.Collections.singletonList(
                    new ResolvedAnswer("q", FormAnswerWriter.Action.UPSERT, null, "x", null));
            when(answerWriter.validate(any(), any(), anyBoolean())).thenReturn(resolved);

            service.createFormRecord(create(9L, List.of(item("q"))));

            var order = inOrder(answerWriter, creationService);
            order.verify(answerWriter).validate(any(), any(), anyBoolean());
            order.verify(creationService).create(any());
            order.verify(answerWriter).write(any(MedicalRecord.class), eq(resolved), eq(ACCOUNT));
        }

        @Test
        @DisplayName("[Alternate Path] Bệnh nhân tạo hồ sơ MẠN không có mẫu: hồ sơ trơn, không tra mẫu, không kiểm tra câu trả lời")
        void patientWithoutTemplate() {
            loginAs("benh_nhan");
            for (String blank : new String[] {null, " "}) {
                service.createFormRecord(new CreateFormRecordRequest(blank, "MAN", null, null));
            }

            ArgumentCaptor<NewMedicalRecord> command = ArgumentCaptor.forClass(NewMedicalRecord.class);
            verify(creationService, times(2)).create(command.capture());
            command.getAllValues().forEach(c -> {
                assertEquals(PERSON, c.patientId());
                assertEquals("MAN", c.type());
                assertNull(c.templateId());
            });
            verify(templateRepository, never()).findById(any());
            verify(answerWriter, never()).validate(any(), any(), anyBoolean());
        }

        @Test
        @DisplayName("[Unhappy Path] Không có mẫu mà gửi kèm câu trả lời bị ANSWER_INVALID, không tạo hồ sơ")
        void answersWithoutTemplate() {
            loginAs("benh_nhan");
            AppException ex = assertThrows(AppException.class,
                    () -> service.createFormRecord(new CreateFormRecordRequest(null, "MAN", null, List.of(item("q")))));
            assertEquals(ErrorCode.ANSWER_INVALID, ex.getErrorCode());
            verify(creationService, never()).create(any());
        }

        @Test
        @DisplayName("[Unhappy Path] loai_benh_an sai giá trị bị INVALID_PARAMETER_VALUE với thông báo cụ thể")
        void badType() {
            loginAs("bac_si");
            AppException ex = assertThrows(AppException.class,
                    () -> service.createFormRecord(new CreateFormRecordRequest("T1", "XYZ", 9L, null)));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ hoặc admin thiếu patient_id bị MISSING_REQUIRED_PARAMETER")
        void missingPatientId() {
            loginAs("bac_si");
            assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    assertThrows(AppException.class, () -> service.createFormRecord(create(null, null))).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân không tồn tại bị PATIENT_PROFILE_NOT_FOUND")
        void patientMissing() {
            loginAs("bac_si");
            when(patientRepository.existsById(any())).thenReturn(false);
            assertEquals(ErrorCode.PATIENT_PROFILE_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.createFormRecord(create(9L, null))).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không có bị TEMPLATE_NOT_FOUND, mẫu ngừng dùng bị TEMPLATE_INACTIVE")
        void templateProblems() {
            loginAs("bac_si");
            when(templateRepository.findById("T1")).thenReturn(Optional.empty());
            assertEquals(ErrorCode.TEMPLATE_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.createFormRecord(create(9L, null))).getErrorCode());
            when(templateRepository.findById("T1")).thenReturn(Optional.of(FormTemplate.builder().templateId("T1").active(false).build()));
            assertEquals(ErrorCode.TEMPLATE_INACTIVE,
                    assertThrows(AppException.class, () -> service.createFormRecord(create(9L, null))).getErrorCode());
            verify(creationService, never()).create(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ chưa có hồ sơ nhân viên bị EMPLOYEE_PROFILE_NOT_FOUND")
        void doctorWithoutEmployee() {
            loginAs("bac_si");
            when(employeeRepository.existsById(any())).thenReturn(false);
            assertEquals(ErrorCode.EMPLOYEE_PROFILE_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.createFormRecord(create(9L, null))).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy tài khoản người gọi bị USER_ACCOUNT_NOT_FOUND, không dùng Person hay số điện thoại")
        void accountMissing() {
            loginAs("bac_si");
            when(accountRepository.findById(ACCOUNT)).thenReturn(Optional.empty());
            assertEquals(ErrorCode.USER_ACCOUNT_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.createFormRecord(create(9L, null))).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Câu trả lời sai thì không tạo hồ sơ")
        void invalidAnswerStopsCreation() {
            loginAs("bac_si");
            when(answerWriter.validate(any(), any(), anyBoolean())).thenThrow(new AppException(ErrorCode.ANSWER_INVALID, "sai"));
            assertThrows(AppException.class, () -> service.createFormRecord(create(9L, List.of(item("q")))));
            verify(creationService, never()).create(any());
        }
    }

    @Nested
    @DisplayName("upsertAnswers")
    class UpsertAnswers {

        private MedicalRecord record(String status, String template, long patient) {
            MedicalRecord record = MedicalRecord.builder().medicalRecordId(5L).patientId(patient).status(status)
                    .templateId(template).build();
            when(recordRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(record));
            return record;
        }

        private UpsertAnswersRequest request() {
            return new UpsertAnswersRequest(List.of(item("q"), item("r")));
        }

        @Test
        @DisplayName("[Happy Path] Khóa hồ sơ trước, kiểm tra rồi ghi, trả count bằng số item trong request")
        void happy() {
            loginAs("bac_si");
            MedicalRecord record = record("in_progress", "T1", 9L);
            List<ResolvedAnswer> resolved = List.of(new ResolvedAnswer("q", FormAnswerWriter.Action.DELETE, null, null, null));
            when(answerWriter.validate(any(), any(), anyBoolean())).thenReturn(resolved);

            AnswerCountResponse response = service.upsertAnswers("5", request());

            assertEquals(2, response.count());
            var order = inOrder(recordRepository, answerWriter);
            order.verify(recordRepository).findByIdForUpdate(5L);
            order.verify(answerWriter).validate(eq("T1"), any(), eq(false));
            order.verify(answerWriter).write(record, resolved, ACCOUNT);
        }

        @Test
        @DisplayName("[Alternate Path] draft và pending cũng được ghi")
        void writableStatuses() {
            loginAs("bac_si");
            record("draft", "T1", 9L);
            assertEquals(2, service.upsertAnswers("5", request()).count());
            record("pending", "T1", 9L);
            assertEquals(2, service.upsertAnswers("5", request()).count());
        }

        @Test
        @DisplayName("[Unhappy Path] id không phải số hoặc không có hồ sơ bị MEDICAL_RECORD_NOT_FOUND")
        void notFound() {
            loginAs("bac_si");
            assertEquals(ErrorCode.MEDICAL_RECORD_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.upsertAnswers("abc", request())).getErrorCode());
            when(recordRepository.findByIdForUpdate(5L)).thenReturn(Optional.empty());
            assertEquals(ErrorCode.MEDICAL_RECORD_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.upsertAnswers("5", request())).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ cố định bị ANSWER_INVALID, đã hoàn tất bị 409, đã hủy bị ACTIVE_MEDICAL_RECORD_REQUIRED")
        void gates() {
            loginAs("bac_si");
            record("pending", null, 9L);
            assertEquals(ErrorCode.ANSWER_INVALID,
                    assertThrows(AppException.class, () -> service.upsertAnswers("5", request())).getErrorCode());
            record("completed", "T1", 9L);
            assertEquals(ErrorCode.MEDICAL_RECORD_ALREADY_COMPLETED,
                    assertThrows(AppException.class, () -> service.upsertAnswers("5", request())).getErrorCode());
            record("cancelled", "T1", 9L);
            assertEquals(ErrorCode.ACTIVE_MEDICAL_RECORD_REQUIRED,
                    assertThrows(AppException.class, () -> service.upsertAnswers("5", request())).getErrorCode());
            verify(answerWriter, never()).write(any(), any(), any());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân ghi vào hồ sơ của người khác bị CANNOT_ACCESS_ANOTHER_USER_DATA")
        void foreignPatient() {
            loginAs("benh_nhan");
            record("pending", "T1", PERSON + 1);
            assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                    assertThrows(AppException.class, () -> service.upsertAnswers("5", request())).getErrorCode());
            verify(answerWriter, never()).validate(any(), any(), anyBoolean());
        }

        @Test
        @DisplayName("[Exception Path] Mất tài khoản người gọi thì bệnh nhân bị CANNOT_ACCESS_ANOTHER_USER_DATA")
        void accountGone() {
            loginAs("benh_nhan");
            record("pending", "T1", PERSON);
            when(accountRepository.findById(ACCOUNT)).thenReturn(Optional.empty());
            assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                    assertThrows(AppException.class, () -> service.upsertAnswers("5", request())).getErrorCode());
        }
    }

    @Nested
    @DisplayName("getAnswers")
    class GetAnswers {

        @Test
        @DisplayName("[Happy Path] Trả các câu trả lời theo thứ tự id cho bệnh nhân chủ hồ sơ")
        void owner() {
            loginAs("benh_nhan");
            when(recordRepository.findById(5L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(5L).patientId(PERSON).templateId("T1").build()));
            when(answerRepository.findByMedicalRecordIdOrderByAnswerIdAsc(5L)).thenReturn(List.of(
                    FormAnswer.builder().answerId(1L).medicalRecordId(5L).questionId("q").build()));

            List<AnswerResponse> answers = service.getAnswers("5");
            assertEquals(1, answers.size());
            assertEquals("q", answers.get(0).questionId());
        }

        @Test
        @DisplayName("[Alternate Path] Hồ sơ cố định trả danh sách rỗng mà không truy vấn câu trả lời")
        void fixedRecord() {
            loginAs("bac_si");
            when(recordRepository.findById(5L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(5L).patientId(9L).build()));
            assertEquals(0, service.getAnswers("5").size());
            verify(answerRepository, never()).findByMedicalRecordIdOrderByAnswerIdAsc(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ không có hoặc id không phải số bị MEDICAL_RECORD_NOT_FOUND")
        void notFound() {
            loginAs("bac_si");
            assertEquals(ErrorCode.MEDICAL_RECORD_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.getAnswers("abc")).getErrorCode());
            assertEquals(ErrorCode.MEDICAL_RECORD_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.getAnswers("5")).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân đọc hồ sơ người khác bị CANNOT_ACCESS_ANOTHER_USER_DATA")
        void foreign() {
            loginAs("benh_nhan");
            when(recordRepository.findById(5L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(5L).patientId(PERSON + 1).templateId("T1").build()));
            assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                    assertThrows(AppException.class, () -> service.getAnswers("5")).getErrorCode());
        }
    }
}
