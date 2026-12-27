package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.repository.EmployeeRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.UserAccountRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** The paths the API test cannot reach: races between doctors and tokens without a person id. */
@ExtendWith(MockitoExtension.class)
class MedicalRecordWriteGuardTest {

    private static final long RECORD = 7L;
    private static final long ACCOUNT = 100L;
    private static final long DOCTOR = 10L;

    @Mock private MedicalRecordRepository recordRepository;
    @Mock private MedicalVisitRepository visitRepository;
    @Mock private EmployeeRepository employeeRepository;
    @Mock private UserAccountRepository accountRepository;
    @Mock private EntityManager entityManager;
    @InjectMocks private MedicalRecordWriteGuard guard;

    @AfterEach
    void logOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("[Edge Case] Bác sĩ khác nhận phụ trách trước một nhịp thì bị từ chối")
    void lostRace_isForbidden() {
        logIn(DOCTOR, "bac_si");
        when(employeeRepository.existsById(DOCTOR)).thenReturn(true);
        when(recordRepository.assignDoctorIfUnassigned(RECORD, DOCTOR)).thenReturn(0);
        when(recordRepository.existsByMedicalRecordIdAndAssignedDoctorId(RECORD, DOCTOR)).thenReturn(false);

        assertError(ErrorCode.DOCTOR_NOT_ASSIGNED, record(null));
    }

    @Test
    @DisplayName("[Edge Case] Hai request song song của cùng một bác sĩ đều ghi được")
    void parallelRequestsOfSameDoctor_areAllowed() {
        logIn(DOCTOR, "bac_si");
        when(employeeRepository.existsById(DOCTOR)).thenReturn(true);
        when(recordRepository.assignDoctorIfUnassigned(RECORD, DOCTOR)).thenReturn(0);
        when(recordRepository.existsByMedicalRecordIdAndAssignedDoctorId(RECORD, DOCTOR)).thenReturn(true);

        MedicalRecord record = record(null);
        guard.requireWriteAccess(record);

        verify(entityManager).refresh(record);
    }

    @Test
    @DisplayName("[Edge Case] Token thiếu person_id: dùng người của tài khoản, không dùng nhầm mã tài khoản")
    void tokenWithoutPersonId_usesAccountPerson() {
        logIn(null, "bac_si");
        when(accountRepository.findById(ACCOUNT)).thenReturn(Optional.of(UserAccount.builder()
                .accountId(ACCOUNT).person(Person.builder().personId(DOCTOR).build()).build()));
        when(employeeRepository.existsById(DOCTOR)).thenReturn(true);

        assertDoesNotThrow(() -> guard.requireWriteAccess(record(DOCTOR)));
        assertError(ErrorCode.DOCTOR_NOT_ASSIGNED, record(ACCOUNT));
    }

    @Test
    @DisplayName("[Exception Path] Tài khoản bác sĩ chưa có hồ sơ nhân viên không nhận phụ trách được")
    void doctorWithoutEmployee_isRejected() {
        logIn(DOCTOR, "bac_si");

        assertError(ErrorCode.EMPLOYEE_PROFILE_NOT_FOUND, record(null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"quan_tri", "dieu_duong", "benh_nhan"})
    @DisplayName("[Alternate Path] Vai trò khác không bị guard này chặn")
    void otherRoles_pass(String role) {
        logIn(55L, role);

        assertDoesNotThrow(() -> guard.requireWriteAccess(record(DOCTOR)));
    }

    private void assertError(ErrorCode expected, MedicalRecord record) {
        assertEquals(expected, assertThrows(AppException.class, () -> guard.requireWriteAccess(record)).getErrorCode());
    }

    private static MedicalRecord record(Long doctorId) {
        return MedicalRecord.builder().medicalRecordId(RECORD).assignedDoctorId(doctorId).build();
    }

    private static void logIn(Long personId, String role) {
        UserPrincipal principal = UserPrincipal.create(ACCOUNT, personId, "0900000010", role);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }
}
