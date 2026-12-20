package com.example.drmayday.features.auth.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.Role;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.auth.dto.RegisterPatientRequest;
import com.example.drmayday.features.auth.dto.RegisterPatientResponse;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.RoleRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PatientRegistrationServiceImplTest {

    private static final Long PERSON_ID = 42L;
    private static final Long ACCOUNT_ID = 7L;

    @Mock private PersonRepository personRepository;
    @Mock private PatientRepository patientRepository;
    @Mock private UserAccountRepository userAccountRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private PasswordEncoder passwordEncoder;

    @InjectMocks
    private PatientRegistrationServiceImpl service;

    private static RegisterPatientRequest request(String username, String password, String confirmPassword) {
        return new RegisterPatientRequest(" Nguyễn Văn A ", "0912345678", username, password, confirmPassword,
                LocalDate.of(1990, 1, 2), "Nam", " Hà Nội ", " ", null, "HIS-000123");
    }

    private static RegisterPatientRequest validRequest() {
        return request(" patient.a ", "Secret123", "Secret123");
    }

    private static Role patientRole() {
        return Role.builder().roleId(4L).name("benh_nhan").build();
    }

    private void givenSavesAssignIds() {
        when(personRepository.saveAndFlush(any(Person.class))).thenAnswer(inv -> {
            Person person = inv.getArgument(0);
            person.setPersonId(PERSON_ID);
            return person;
        });
        when(patientRepository.saveAndFlush(any(Patient.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    private void assertError(ErrorCode expected, Executable call) {
        AppException ex = assertThrows(AppException.class, call);
        assertEquals(expected, ex.getErrorCode());
    }

    @Nested
    @DisplayName("AUTH_REGISTER_PATIENT")
    class RegisterPatientTests {

        @Test
        @DisplayName("[Happy Path] Valid request — creates person, patient profile and an active benh_nhan account")
        void registerPatient_validRequest_createsPatientAccount() {
            when(userAccountRepository.existsByUsernameIgnoreCase("patient.a")).thenReturn(false);
            when(userAccountRepository.existsByPerson_PhoneNumber("0912345678")).thenReturn(false);
            when(roleRepository.findByName("benh_nhan")).thenReturn(Optional.of(patientRole()));
            when(passwordEncoder.encode("Secret123")).thenReturn("bcrypt-hash");
            givenSavesAssignIds();
            when(userAccountRepository.saveAndFlush(any(UserAccount.class))).thenAnswer(inv -> {
                UserAccount account = inv.getArgument(0);
                account.setAccountId(ACCOUNT_ID);
                return account;
            });

            RegisterPatientResponse response = service.registerPatient(validRequest());

            assertThat(response.userId()).isEqualTo(ACCOUNT_ID);
            assertThat(response.personId()).isEqualTo(PERSON_ID);
            assertThat(response.username()).isEqualTo("patient.a");
            assertThat(response.fullName()).isEqualTo("Nguyễn Văn A");
            assertThat(response.roleName()).isEqualTo("benh_nhan");
            assertThat(response.isActive()).isTrue();

            ArgumentCaptor<Person> person = ArgumentCaptor.forClass(Person.class);
            verify(personRepository).saveAndFlush(person.capture());
            assertThat(person.getValue().getBirthDate()).isEqualTo(LocalDate.of(1990, 1, 2));
            assertThat(person.getValue().getProvinceCity()).isEqualTo("Hà Nội");
            assertThat(person.getValue().getCommuneWard()).isNull();

            ArgumentCaptor<Patient> patient = ArgumentCaptor.forClass(Patient.class);
            verify(patientRepository).saveAndFlush(patient.capture());
            assertThat(patient.getValue().getPerson().getPersonId()).isEqualTo(PERSON_ID);
            // his_code is accepted but not stored until the hospital lookup exists
            assertThat(patient.getValue().getHisCode()).isNull();

            ArgumentCaptor<UserAccount> account = ArgumentCaptor.forClass(UserAccount.class);
            verify(userAccountRepository).saveAndFlush(account.capture());
            assertThat(account.getValue().getPasswordHash()).isEqualTo("bcrypt-hash");
            assertThat(account.getValue().getRole().getName()).isEqualTo("benh_nhan");
        }

        @Test
        @DisplayName("[Unhappy Path] Required credentials missing — rejects before touching the database")
        void registerPatient_missingRequiredFields_throwsMissingParameter() {
            assertError(ErrorCode.MISSING_REQUIRED_PARAMETER, () -> service.registerPatient(null));
            assertError(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    () -> service.registerPatient(request(" ", "Secret123", "Secret123")));
            assertError(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    () -> service.registerPatient(request("patient.a", null, "Secret123")));

            verify(personRepository, never()).saveAndFlush(any(Person.class));
        }

        @Test
        @DisplayName("[Unhappy Path] Confirmation differs from password — returns invalid parameter value")
        void registerPatient_passwordMismatch_throwsInvalidValue() {
            assertError(ErrorCode.INVALID_PARAMETER_VALUE,
                    () -> service.registerPatient(request("patient.a", "Secret123", "Secret999")));

            verify(userAccountRepository, never()).saveAndFlush(any(UserAccount.class));
        }

        @Test
        @DisplayName("[Unhappy Path] Username already taken (case-insensitive) — returns username conflict")
        void registerPatient_duplicateUsername_throwsConflict() {
            when(userAccountRepository.existsByUsernameIgnoreCase("patient.a")).thenReturn(true);

            assertError(ErrorCode.USERNAME_ALREADY_EXISTS, () -> service.registerPatient(validRequest()));
            verify(personRepository, never()).saveAndFlush(any(Person.class));
        }

        @Test
        @DisplayName("[Unhappy Path] Phone number already used by an account — returns phone conflict")
        void registerPatient_duplicatePhone_throwsConflict() {
            when(userAccountRepository.existsByUsernameIgnoreCase(anyString())).thenReturn(false);
            when(userAccountRepository.existsByPerson_PhoneNumber("0912345678")).thenReturn(true);

            assertError(ErrorCode.USER_PHONE_ALREADY_EXISTS, () -> service.registerPatient(validRequest()));
            verify(personRepository, never()).saveAndFlush(any(Person.class));
        }

        @Test
        @DisplayName("[Exception Path] Patient role missing from vaitro — fails without creating records")
        void registerPatient_patientRoleMissing_throwsConfigurationError() {
            when(userAccountRepository.existsByUsernameIgnoreCase(anyString())).thenReturn(false);
            when(userAccountRepository.existsByPerson_PhoneNumber(anyString())).thenReturn(false);
            when(roleRepository.findByName("benh_nhan")).thenReturn(Optional.empty());

            assertError(ErrorCode.PATIENT_ROLE_NOT_CONFIGURED, () -> service.registerPatient(validRequest()));
            verify(personRepository, never()).saveAndFlush(any(Person.class));
        }

        @Test
        @DisplayName("[Exception Path] Concurrent sign-up takes the username — maps unique violation to conflict")
        void registerPatient_usernameConstraintViolation_mapsToConflict() {
            when(userAccountRepository.existsByUsernameIgnoreCase(anyString())).thenReturn(false);
            when(userAccountRepository.existsByPerson_PhoneNumber(anyString())).thenReturn(false);
            when(roleRepository.findByName("benh_nhan")).thenReturn(Optional.of(patientRole()));
            when(passwordEncoder.encode(anyString())).thenReturn("bcrypt-hash");
            givenSavesAssignIds();
            when(userAccountRepository.saveAndFlush(any(UserAccount.class)))
                    .thenThrow(new DataIntegrityViolationException("duplicate key uq_tai_khoan_ten_dang_nhap"));

            assertError(ErrorCode.USERNAME_ALREADY_EXISTS, () -> service.registerPatient(validRequest()));
        }
    }
}
