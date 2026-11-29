package com.example.drmayday.features.profile.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Employee;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.profile.dto.EmployeeProfileResponse;
import com.example.drmayday.features.profile.dto.HisProfileResponse;
import com.example.drmayday.features.profile.dto.PatientProfileResponse;
import com.example.drmayday.features.profile.dto.PersonProfileResponse;
import com.example.drmayday.features.profile.dto.UpdateEmployeeProfileRequest;
import com.example.drmayday.features.profile.dto.UpdatePatientProfileRequest;
import com.example.drmayday.features.profile.dto.UpdatePersonProfileRequest;
import com.example.drmayday.features.profile.service.ProfileService;
import com.example.drmayday.repository.BranchRepository;
import com.example.drmayday.repository.EmployeeRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Set;

@Service
public class ProfileServiceImpl implements ProfileService {

    private static final Set<String> PATIENT_ROLES = Set.of("benh_nhan");
    private static final Set<String> EMPLOYEE_ROLES = Set.of("bac_si", "dieu_duong");

    private final UserAccountRepository userAccountRepository;
    private final PersonRepository personRepository;
    private final PatientRepository patientRepository;
    private final EmployeeRepository employeeRepository;
    private final BranchRepository branchRepository;
    private final MedicalVisitRepository medicalVisitRepository;

    public ProfileServiceImpl(UserAccountRepository userAccountRepository,
                              PersonRepository personRepository,
                              PatientRepository patientRepository,
                              EmployeeRepository employeeRepository,
                              BranchRepository branchRepository,
                              MedicalVisitRepository medicalVisitRepository) {
        this.userAccountRepository = userAccountRepository;
        this.personRepository = personRepository;
        this.patientRepository = patientRepository;
        this.employeeRepository = employeeRepository;
        this.branchRepository = branchRepository;
        this.medicalVisitRepository = medicalVisitRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public PersonProfileResponse getPersonProfile(Long accountId) {
        return PersonProfileResponse.from(findAuthenticatedPerson(accountId));
    }

    @Override
    @Transactional
    public PersonProfileResponse updatePersonProfile(Long accountId, UpdatePersonProfileRequest request) {
        if (request == null || !request.hasUpdates()) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }

        Person person = findAuthenticatedPerson(accountId);
        if (request.getPersonId() != null) {
            requireOwner(person, request.getPersonId());
        }
        // Login and recovery both look up accounts through Person.phoneNumber.
        if (request.getPhoneNumber() != null && !request.getPhoneNumber().equals(person.getPhoneNumber())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        if (patientRepository.findById(person.getPersonId()).filter(ProfileServiceImpl::hasHisLink).isPresent()) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        if (request.getFullName() != null) {
            person.setFullName(request.getFullName().trim());
        }
        if (request.getDateOfBirth() != null) {
            person.setBirthDate(request.getDateOfBirth());
            if (person.getBirthYear() != null) {
                person.setBirthYear(request.getDateOfBirth().getYear());
            }
        }
        if (request.getGender() != null) {
            person.setGender(request.getGender());
        }
        if (request.getProvinceCity() != null) {
            person.setProvinceCity(request.getProvinceCity().trim());
        }
        if (request.getWardCommune() != null) {
            person.setCommuneWard(request.getWardCommune().trim());
        }
        if (request.getAddressLine() != null) {
            person.setStreetAddress(request.getAddressLine().trim());
        }
        person.setUpdatedAt(OffsetDateTime.now());

        return PersonProfileResponse.from(personRepository.save(person));
    }

    @Override
    @Transactional(readOnly = true)
    public PatientProfileResponse getPatientProfile(Long accountId) {
        Person person = findPersonWithRole(accountId, PATIENT_ROLES);
        return PatientProfileResponse.from(findPatient(person.getPersonId()));
    }

    @Override
    @Transactional(readOnly = true)
    public HisProfileResponse getStoredHisProfile(Long accountId, Long patientId) {
        if (patientId == null || patientId <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        }
        UserAccount account = findAuthenticatedAccount(accountId);
        Long personId = account.getPerson().getPersonId();
        if (hasRole(account, PATIENT_ROLES)) {
            requireOwner(account.getPerson(), patientId);
        } else if (account.getRole() == null || !"bac_si".equals(account.getRole().getName())
                || !medicalVisitRepository.existsByPatientAndPhysician(patientId, personId)) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }

        Patient patient = findPatient(patientId);
        if (!hasHisLink(patient)) {
            throw new AppException(ErrorCode.HIS_PROFILE_UNLINKED);
        }
        Person person = patient.getPerson();
        return new HisProfileResponse(patient.getHisCode(), person.getFullName(), person.getBirthDate(),
                person.getGender(), patient.getWorkplace());
    }

    @Override
    @Transactional
    public PatientProfileResponse updatePatientProfile(Long accountId, UpdatePatientProfileRequest request) {
        if (request == null || request.getPersonId() == null || !request.hasUpdates()) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }

        Person person = findPersonWithRole(accountId, PATIENT_ROLES);
        requireOwner(person, request.getPersonId());

        Patient patient = findPatient(person.getPersonId());
        if (request.getHisCode() != null || hasHisLink(patient)) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        if (request.getHealthInsuranceNumber() != null && request.getHealthInsuranceNumber().isBlank()) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        }
        if (request.getOccupation() != null) {
            patient.setOccupation(request.getOccupation());
        }
        if (request.getEthnicity() != null) {
            patient.setEthnicity(request.getEthnicity().trim());
        }
        if (request.getHealthInsuranceNumber() != null) {
            patient.setHealthInsuranceNumber(request.getHealthInsuranceNumber().trim());
        }
        if (request.getHealthInsuranceValidUntil() != null) {
            patient.setHealthInsuranceValidUntil(request.getHealthInsuranceValidUntil());
        }
        if (request.getEmergencyContactNameAddress() != null) {
            patient.setEmergencyContactNameAndAddress(request.getEmergencyContactNameAddress().trim());
        }
        if (request.getEmergencyContactPhone() != null) {
            patient.setEmergencyContactPhone(request.getEmergencyContactPhone().trim());
        }

        return PatientProfileResponse.from(patientRepository.save(patient));
    }

    @Override
    @Transactional(readOnly = true)
    public EmployeeProfileResponse getEmployeeProfile(Long accountId) {
        Person person = findPersonWithRole(accountId, EMPLOYEE_ROLES);
        return EmployeeProfileResponse.from(findEmployee(person.getPersonId()));
    }

    @Override
    @Transactional
    public EmployeeProfileResponse updateEmployeeProfile(Long accountId, UpdateEmployeeProfileRequest request) {
        if (request == null || request.getPersonId() == null || request.getBranchId() == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }

        Person person = findPersonWithRole(accountId, EMPLOYEE_ROLES);
        requireOwner(person, request.getPersonId());

        Employee employee = findEmployee(person.getPersonId());
        if (!branchRepository.existsById(request.getBranchId())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        }

        employee.setBranchId(request.getBranchId());
        return EmployeeProfileResponse.from(employeeRepository.save(employee));
    }

    private Person findAuthenticatedPerson(Long accountId) {
        return findAuthenticatedAccount(accountId).getPerson();
    }

    private Person findPersonWithRole(Long accountId, Set<String> roles) {
        UserAccount account = findAuthenticatedAccount(accountId);
        if (!hasRole(account, roles)) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        return account.getPerson();
    }

    private static boolean hasRole(UserAccount account, Set<String> roles) {
        return account.getRole() != null && account.getRole().getName() != null
                && roles.contains(account.getRole().getName());
    }

    private static boolean hasHisLink(Patient patient) {
        return patient.getHisCode() != null && !patient.getHisCode().isBlank();
    }

    private static void requireOwner(Person person, Long requestedPersonId) {
        if (!person.getPersonId().equals(requestedPersonId)) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

    private UserAccount findAuthenticatedAccount(Long accountId) {
        if (accountId == null) {
            throw new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND);
        }
        UserAccount account = userAccountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND));
        if (account.getPerson() == null) {
            throw new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND);
        }
        if (!Boolean.TRUE.equals(account.getActive())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        return account;
    }

    private Patient findPatient(Long personId) {
        return patientRepository.findById(personId)
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND));
    }

    private Employee findEmployee(Long personId) {
        return employeeRepository.findById(personId)
                .orElseThrow(() -> new AppException(ErrorCode.EMPLOYEE_PROFILE_NOT_FOUND));
    }
}
