package com.example.drmayday.features.auth.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.auth.dto.SignupRequest;
import com.example.drmayday.features.auth.dto.SignupResponse;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.RoleRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Year;

@Service
@RequiredArgsConstructor
public class PatientSignupService {
    private final PersonRepository persons;
    private final PatientRepository patients;
    private final RoleRepository roles;
    private final UserAccountRepository accounts;
    private final PasswordEncoder passwordEncoder;

    @Transactional
    public SignupResponse signup(SignupRequest request) {
        Integer year = request.yearOfBirth();
        if ((year != null && (year < 1 || year > Year.now().getValue()))
                || request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        }

        String phone = request.phone().startsWith("+84") ? "0" + request.phone().substring(3) : request.phone();
        if (persons.existsByPhoneNumber(phone)) {
            throw new AppException(ErrorCode.USER_PHONE_ALREADY_EXISTS);
        }
        var role = roles.findByName("benh_nhan")
                .orElseThrow(() -> new AppException(ErrorCode.INTERNAL_SERVER_ERROR));
        String gender = switch (request.gender()) {
            case "male" -> "Nam";
            case "female" -> "Nu";
            case "other" -> "Khac";
            case null -> null;
            default -> throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        };

        Person person = persons.save(Person.builder()
                .fullName(request.fullName()).phoneNumber(phone).birthYear(year).gender(gender).build());
        patients.save(Patient.builder().person(person).build());
        // The existing case-insensitive username index serializes signups for the same phone.
        var account = UserAccount.builder().person(person).role(role).username("signup:" + phone)
                .passwordHash(passwordEncoder.encode(request.password())).build();
        try {
            accounts.saveAndFlush(account);
        } catch (DataIntegrityViolationException ex) {
            if (ex.getCause() instanceof ConstraintViolationException violation
                    && "uq_tai_khoan_ten_dang_nhap".equals(violation.getConstraintName())) {
                throw new AppException(ErrorCode.USER_PHONE_ALREADY_EXISTS);
            }
            throw ex;
        }
        return new SignupResponse(account.getAccountId(), person.getFullName(), phone, request.gender(),
                role.getRoleId(), account.getCreatedAt(), 1);
    }
}
