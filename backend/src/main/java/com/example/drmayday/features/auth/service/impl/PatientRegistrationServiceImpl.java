package com.example.drmayday.features.auth.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.Role;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.auth.dto.RegisterPatientRequest;
import com.example.drmayday.features.auth.dto.RegisterPatientResponse;
import com.example.drmayday.features.auth.service.PatientRegistrationService;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.RoleRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Locale;

@Service
public class PatientRegistrationServiceImpl implements PatientRegistrationService {

    /** Self sign-up can only ever produce this role; staff accounts are created by an admin. */
    static final String PATIENT_ROLE_NAME = "benh_nhan";

    private final PersonRepository personRepository;
    private final PatientRepository patientRepository;
    private final UserAccountRepository userAccountRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    public PatientRegistrationServiceImpl(PersonRepository personRepository,
                                          PatientRepository patientRepository,
                                          UserAccountRepository userAccountRepository,
                                          RoleRepository roleRepository,
                                          PasswordEncoder passwordEncoder) {
        this.personRepository = personRepository;
        this.patientRepository = patientRepository;
        this.userAccountRepository = userAccountRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
    }

    /** AUTH_REGISTER_PATIENT - Creates nguoi + benhnhan + taikhoan in one transaction with the fixed benh_nhan role. */
    @Override
    @Transactional
    public RegisterPatientResponse registerPatient(RegisterPatientRequest request) {
        if (request == null || isBlank(request.fullName()) || isBlank(request.phoneNumber())
                || isBlank(request.username()) || isBlank(request.password()) || isBlank(request.confirmPassword())) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }
        if (!request.password().equals(request.confirmPassword())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Mật khẩu xác nhận không khớp");
        }

        String username = request.username().trim();
        String phoneNumber = request.phoneNumber().trim();
        if (userAccountRepository.existsByUsernameIgnoreCase(username)) {
            throw new AppException(ErrorCode.USERNAME_ALREADY_EXISTS);
        }
        // Login and password recovery look accounts up by phone number, so it must stay unique among accounts.
        if (userAccountRepository.existsByPerson_PhoneNumber(phoneNumber)) {
            throw new AppException(ErrorCode.USER_PHONE_ALREADY_EXISTS);
        }
        Role patientRole = roleRepository.findByName(PATIENT_ROLE_NAME)
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_ROLE_NOT_CONFIGURED));

        OffsetDateTime now = OffsetDateTime.now();
        Person person = personRepository.saveAndFlush(Person.builder()
                .fullName(request.fullName().trim())
                .phoneNumber(phoneNumber)
                .birthDate(request.dateOfBirth())
                .gender(request.gender())
                .provinceCity(trimToNull(request.provinceCity()))
                .communeWard(trimToNull(request.wardCommune()))
                .streetAddress(trimToNull(request.streetAddress()))
                .createdAt(now)
                .updatedAt(now)
                .build());

        // Patient-specific details are filled in later through PROFILE_PATIENT_PUT.
        patientRepository.saveAndFlush(Patient.builder().person(person).build());

        UserAccount account = UserAccount.builder()
                .person(person)
                .role(patientRole)
                .username(username)
                .passwordHash(passwordEncoder.encode(request.password()))
                .active(true)
                .createdAt(now)
                .updatedAt(now)
                .build();
        try {
            return RegisterPatientResponse.from(userAccountRepository.saveAndFlush(account));
        } catch (DataIntegrityViolationException exception) {
            // A concurrent sign-up may take the username between the check above and the insert.
            if (hasConstraint(exception, "uq_tai_khoan_ten_dang_nhap")) {
                throw new AppException(ErrorCode.USERNAME_ALREADY_EXISTS);
            }
            throw exception;
        }
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static boolean hasConstraint(Throwable throwable, String constraintName) {
        for (Throwable cause = throwable; cause != null; cause = cause.getCause()) {
            String message = cause.getMessage();
            if (message != null && message.toLowerCase(Locale.ROOT).contains(constraintName)) {
                return true;
            }
        }
        return false;
    }
}
