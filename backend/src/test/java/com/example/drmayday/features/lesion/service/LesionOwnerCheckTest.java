package com.example.drmayday.features.lesion.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.SkinLesionEpisode;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

// covers: AC-8
@ExtendWith(MockitoExtension.class)
class LesionOwnerCheckTest {

    // The account id and the person id differ on purpose: mixing them up must fail a test
    private static final long ACCOUNT_ID = 50L;
    private static final long PERSON_ID = 7L;

    @Mock private UserAccountRepository userAccountRepository;
    @Mock private MedicalRecordRepository medicalRecordRepository;
    @InjectMocks private LesionOwnerCheck ownerCheck;

    @BeforeEach
    void setUp() {
        logIn("benh_nhan");
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void logIn(String role) {
        UserPrincipal principal = UserPrincipal.create(ACCOUNT_ID, "0912345678", role);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private void givenAccount(Person person) {
        when(userAccountRepository.findById(ACCOUNT_ID)).thenReturn(Optional.of(
                UserAccount.builder().accountId(ACCOUNT_ID).person(person).build()));
    }

    private void givenCaller() {
        givenAccount(Person.builder().personId(PERSON_ID).build());
    }

    private static void assertForbidden(Runnable call) {
        assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                assertThrows(AppException.class, call::run).getErrorCode());
    }

    @Nested
    @DisplayName("requireCurrentPersonId")
    class RequireCurrentPersonId {

        @Test
        @DisplayName("[Happy Path] Trả ma_nguoi của tài khoản, không phải id tài khoản")
        void returnsPersonId() {
            givenCaller();

            assertEquals(PERSON_ID, ownerCheck.requireCurrentPersonId());
        }

        @Test
        @DisplayName("[Exception Path] Không có tài khoản thì 3106")
        void rejectsMissingAccount() {
            when(userAccountRepository.findById(ACCOUNT_ID)).thenReturn(Optional.empty());

            assertForbidden(ownerCheck::requireCurrentPersonId);
        }

        @Test
        @DisplayName("[Exception Path] Tài khoản không có Person hoặc Person không có id thì 3106")
        void rejectsMissingPerson() {
            givenAccount(null);
            assertForbidden(ownerCheck::requireCurrentPersonId);

            givenAccount(Person.builder().build());
            assertForbidden(ownerCheck::requireCurrentPersonId);
        }
    }

    @Nested
    @DisplayName("assertCurrentPatientIs")
    class AssertCurrentPatientIs {

        @Test
        @DisplayName("[Happy Path] Đúng bệnh nhân thì qua")
        void acceptsOwner() {
            givenCaller();

            assertDoesNotThrow(() -> ownerCheck.assertCurrentPatientIs(PERSON_ID));
        }

        @Test
        @DisplayName("[Exception Path] Bệnh nhân khác, id tài khoản hay null đều 3106")
        void rejectsOthers() {
            givenCaller();

            assertForbidden(() -> ownerCheck.assertCurrentPatientIs(PERSON_ID + 1));
            assertForbidden(() -> ownerCheck.assertCurrentPatientIs(ACCOUNT_ID));
            assertForbidden(() -> ownerCheck.assertCurrentPatientIs(null));
        }
    }

    @Nested
    @DisplayName("assertCurrentPatientOwns")
    class AssertCurrentPatientOwns {

        @Test
        @DisplayName("[Happy Path] Chủ đợt thì qua")
        void acceptsOwner() {
            givenCaller();

            assertDoesNotThrow(() -> ownerCheck.assertCurrentPatientOwns(
                    SkinLesionEpisode.builder().patientId(PERSON_ID).build()));
        }

        @Test
        @DisplayName("[Exception Path] Đợt của người khác thì 3106")
        void rejectsOtherPatient() {
            givenCaller();

            assertForbidden(() -> ownerCheck.assertCurrentPatientOwns(
                    SkinLesionEpisode.builder().patientId(PERSON_ID + 1).build()));
        }
    }

    @Nested
    @DisplayName("isDoctor")
    class IsDoctor {

        @ParameterizedTest(name = "{0} -> {1}")
        @CsvSource({"bac_si, true", "doctor, true", "admin, false", "benh_nhan, false", "dieu_duong, false"})
        @DisplayName("[Alternate Path] Chỉ nhận diện vai trò bác sĩ")
        void recognizesDoctorRoles(String role, boolean expected) {
            logIn(role);

            assertEquals(expected, ownerCheck.isDoctor());
        }
    }

    @Nested
    @DisplayName("assertCanEditRecord")
    class AssertCanEditRecord {

        @Test
        @DisplayName("[Happy Path] Bác sĩ phụ trách bệnh án được phép chỉnh sửa")
        void acceptsAssignedDoctor() {
            logIn("bac_si");
            givenCaller();
            MedicalRecord record = MedicalRecord.builder().patientId(99L).assignedDoctorId(PERSON_ID).build();

            assertDoesNotThrow(() -> ownerCheck.assertCanEditRecord(record));
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ khác hoặc hồ sơ chưa gán bác sĩ bị từ chối với DOCTOR_NOT_ASSIGNED")
        void rejectsUnassignedDoctor() {
            logIn("bac_si");
            givenCaller();
            MedicalRecord otherDoctor = MedicalRecord.builder().patientId(99L).assignedDoctorId(PERSON_ID + 1).build();
            MedicalRecord unassigned = MedicalRecord.builder().patientId(99L).assignedDoctorId(null).build();

            assertEquals(ErrorCode.DOCTOR_NOT_ASSIGNED,
                    assertThrows(AppException.class, () -> ownerCheck.assertCanEditRecord(otherDoctor)).getErrorCode());
            assertEquals(ErrorCode.DOCTOR_NOT_ASSIGNED,
                    assertThrows(AppException.class, () -> ownerCheck.assertCanEditRecord(unassigned)).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Bác sĩ thiếu tài khoản hoặc hồ sơ null bị từ chối với DOCTOR_NOT_ASSIGNED")
        void rejectsMissingDoctorIdentityOrRecord() {
            logIn("bac_si");
            when(userAccountRepository.findById(ACCOUNT_ID)).thenReturn(Optional.empty());
            MedicalRecord record = MedicalRecord.builder().patientId(99L).assignedDoctorId(PERSON_ID).build();

            assertEquals(ErrorCode.DOCTOR_NOT_ASSIGNED,
                    assertThrows(AppException.class, () -> ownerCheck.assertCanEditRecord(record)).getErrorCode());
            assertEquals(ErrorCode.DOCTOR_NOT_ASSIGNED,
                    assertThrows(AppException.class, () -> ownerCheck.assertCanEditRecord(null)).getErrorCode());
        }

        @Test
        @DisplayName("[Happy Path] Bệnh nhân chủ hồ sơ được phép chỉnh sửa; người khác bị từ chối")
        void checksPatientOwner() {
            givenCaller();
            MedicalRecord own = MedicalRecord.builder().patientId(PERSON_ID).build();
            MedicalRecord other = MedicalRecord.builder().patientId(PERSON_ID + 1).build();

            assertDoesNotThrow(() -> ownerCheck.assertCanEditRecord(own));
            assertForbidden(() -> ownerCheck.assertCanEditRecord(other));
        }
    }

    @Nested
    @DisplayName("assertCanEditEpisode")
    class AssertCanEditEpisode {

        @Test
        @DisplayName("[Happy Path] Bác sĩ phụ trách hồ sơ gắn trực tiếp vào đợt tổn thương được phép chỉnh sửa")
        void acceptsDoctorAssignedToLinkedRecord() {
            logIn("bac_si");
            givenCaller();
            SkinLesionEpisode episode = SkinLesionEpisode.builder()
                    .patientId(99L).chronicMedicalRecordId(12L).build();
            when(medicalRecordRepository.findById(12L)).thenReturn(Optional.of(
                    MedicalRecord.builder().medicalRecordId(12L).patientId(99L).assignedDoctorId(PERSON_ID).build()));

            assertDoesNotThrow(() -> ownerCheck.assertCanEditEpisode(episode));
        }

        @Test
        @DisplayName("[Alternate Path] Đợt tổn thương không gắn hồ sơ kiểm tra theo hồ sơ đang mở của bệnh nhân")
        void fallsBackToActiveRecordWhenUnlinked() {
            logIn("bac_si");
            givenCaller();
            SkinLesionEpisode episode = SkinLesionEpisode.builder()
                    .patientId(99L).chronicMedicalRecordId(null).build();
            when(medicalRecordRepository.findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(
                    99L, java.util.Set.of("completed", "cancelled")))
                    .thenReturn(Optional.of(MedicalRecord.builder()
                            .medicalRecordId(15L).patientId(99L).assignedDoctorId(PERSON_ID).build()));

            assertDoesNotThrow(() -> ownerCheck.assertCanEditEpisode(episode));
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ không phụ trách hoặc bệnh nhân không có hồ sơ đang mở bị từ chối")
        void rejectsUnassignedOrMissingActiveRecord() {
            logIn("bac_si");
            givenCaller();
            SkinLesionEpisode episode = SkinLesionEpisode.builder()
                    .patientId(99L).chronicMedicalRecordId(null).build();
            when(medicalRecordRepository.findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(
                    99L, java.util.Set.of("completed", "cancelled")))
                    .thenReturn(Optional.empty());

            assertEquals(ErrorCode.DOCTOR_NOT_ASSIGNED,
                    assertThrows(AppException.class, () -> ownerCheck.assertCanEditEpisode(episode)).getErrorCode());

            when(medicalRecordRepository.findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(
                    99L, java.util.Set.of("completed", "cancelled")))
                    .thenReturn(Optional.of(MedicalRecord.builder()
                            .medicalRecordId(15L).patientId(99L).assignedDoctorId(PERSON_ID + 1).build()));

            assertEquals(ErrorCode.DOCTOR_NOT_ASSIGNED,
                    assertThrows(AppException.class, () -> ownerCheck.assertCanEditEpisode(episode)).getErrorCode());
        }
    }

    @Nested
    @DisplayName("isDoctorOrAdmin")
    class IsDoctorOrAdmin {

        @ParameterizedTest(name = "{0} -> {1}")
        @CsvSource({"bac_si, true", "admin, true", "benh_nhan, false", "dieu_duong, false"})
        @DisplayName("[Alternate Path] Chỉ bác sĩ và admin, theo tên vai trò trong database")
        void recognizesRoles(String role, boolean expected) {
            logIn(role);

            assertEquals(expected, ownerCheck.isDoctorOrAdmin());
        }
    }
}
