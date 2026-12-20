package com.example.drmayday.features.profile.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Employee;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.media.service.StorageService;
import com.example.drmayday.features.profile.dto.AvatarResponse;
import com.example.drmayday.features.profile.dto.EmployeeProfileResponse;
import com.example.drmayday.features.profile.dto.PatientProfileResponse;
import com.example.drmayday.features.profile.dto.PersonProfileResponse;
import com.example.drmayday.features.profile.dto.UpdateEmployeeProfileRequest;
import com.example.drmayday.features.profile.dto.UpdatePatientProfileRequest;
import com.example.drmayday.features.profile.dto.UpdatePersonProfileRequest;
import com.example.drmayday.features.profile.service.ProfileService;
import com.example.drmayday.repository.BranchRepository;
import com.example.drmayday.repository.EmployeeRepository;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.Set;

@Service
public class ProfileServiceImpl implements ProfileService {

    private static final Logger log = LoggerFactory.getLogger(ProfileServiceImpl.class);
    private static final String AVATARS_FOLDER = "avatars";
    static final long MAX_AVATAR_SIZE_BYTES = 5L * 1024 * 1024;
    private static final Set<String> ALLOWED_IMAGE_MIME_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif");
    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "webp", "gif");

    private final UserAccountRepository userAccountRepository;
    private final PersonRepository personRepository;
    private final PatientRepository patientRepository;
    private final EmployeeRepository employeeRepository;
    private final BranchRepository branchRepository;
    private final StorageService storageService;

    public ProfileServiceImpl(UserAccountRepository userAccountRepository,
                              PersonRepository personRepository,
                              PatientRepository patientRepository,
                              EmployeeRepository employeeRepository,
                              BranchRepository branchRepository,
                              StorageService storageService) {
        this.userAccountRepository = userAccountRepository;
        this.personRepository = personRepository;
        this.patientRepository = patientRepository;
        this.employeeRepository = employeeRepository;
        this.branchRepository = branchRepository;
        this.storageService = storageService;
    }

    /**
     * PROFILE_PERSON_GET - Retrieves the person record linked to the authenticated account.
     */
    @Override
    @Transactional(readOnly = true)
    public PersonProfileResponse getPersonProfile(Long accountId) {
        Person person = findAuthenticatedPerson(accountId);
        return PersonProfileResponse.from(person, resolveAvatarUrl(person));
    }

    /**
     * PROFILE_PERSON_PUT - Updates the personal details of the person linked to the authenticated account.
     */
    @Override
    @Transactional
    public PersonProfileResponse updatePersonProfile(Long accountId, UpdatePersonProfileRequest request) {
        if (request == null || !request.hasUpdates()) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }

        Person person = findAuthenticatedPerson(accountId);
        if (request.getFullName() != null) {
            person.setFullName(request.getFullName().trim());
        }
        if (request.getDateOfBirth() != null) {
            person.setBirthDate(request.getDateOfBirth());
        }
        if (request.getGender() != null) {
            person.setGender(request.getGender());
        }
        if (request.getPhoneNumber() != null) {
            person.setPhoneNumber(request.getPhoneNumber().trim());
        }
        if (request.getProvinceCity() != null) {
            person.setProvinceCity(request.getProvinceCity().trim());
        }
        if (request.getWardCommune() != null) {
            person.setCommuneWard(request.getWardCommune().trim());
        }
        if (request.getStreetAddress() != null) {
            person.setStreetAddress(request.getStreetAddress().trim());
        }
        person.setUpdatedAt(OffsetDateTime.now());

        Person saved = personRepository.save(person);
        return PersonProfileResponse.from(saved, resolveAvatarUrl(saved));
    }

    /**
     * PROFILE_AVATAR_PUT - Uploads a new avatar image, persists its path on Person, and removes the old object.
     */
    @Override
    @Transactional
    public AvatarResponse uploadAvatar(Long accountId, MultipartFile file) {
        validateAvatarFile(file);

        Person person = findAuthenticatedPerson(accountId);
        String previousPath = person.getAvatarPath();
        StorageService.StoredFile stored = storageService.store(file, AVATARS_FOLDER);

        try {
            person.setAvatarPath(stored.storagePath());
            person.setUpdatedAt(OffsetDateTime.now());
            personRepository.saveAndFlush(person);
        } catch (RuntimeException ex) {
            deleteQuietly(stored.storagePath());
            throw ex;
        }

        if (previousPath != null && !previousPath.isBlank() && !previousPath.equals(stored.storagePath())) {
            deleteQuietly(previousPath);
        }

        return new AvatarResponse(storageService.accessUrl(stored.storagePath(), stored.url()));
    }

    /**
     * PROFILE_AVATAR_DELETE - Clears the authenticated user's avatar column and deletes the stored object.
     */
    @Override
    @Transactional
    public void deleteAvatar(Long accountId) {
        Person person = findAuthenticatedPerson(accountId);
        String previousPath = person.getAvatarPath();
        if (previousPath == null || previousPath.isBlank()) {
            return;
        }

        person.setAvatarPath(null);
        person.setUpdatedAt(OffsetDateTime.now());
        personRepository.saveAndFlush(person);
        storageService.delete(previousPath);
    }

    /**
     * PROFILE_PATIENT_GET - Retrieves the patient record linked to the authenticated account.
     */
    @Override
    @Transactional(readOnly = true)
    public PatientProfileResponse getPatientProfile(Long accountId) {
        Person person = findAuthenticatedPerson(accountId);
        return PatientProfileResponse.from(findPatient(person.getPersonId()));
    }

    /**
     * PROFILE_PATIENT_PUT - Updates the patient record linked to the authenticated account; the request's person ID must belong to that account.
     */
    @Override
    @Transactional
    public PatientProfileResponse updatePatientProfile(Long accountId, UpdatePatientProfileRequest request) {
        if (request == null || request.getPersonId() == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }

        Person person = findAuthenticatedPerson(accountId);
        if (!person.getPersonId().equals(request.getPersonId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }

        Patient patient = findPatient(person.getPersonId());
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
        if (request.getEmergencyContactNameAndAddress() != null) {
            patient.setEmergencyContactNameAndAddress(request.getEmergencyContactNameAndAddress().trim());
        }
        if (request.getEmergencyContactPhoneNumber() != null) {
            patient.setEmergencyContactPhone(request.getEmergencyContactPhoneNumber().trim());
        }

        return PatientProfileResponse.from(patientRepository.save(patient));
    }

    /**
     * PROFILE_EMPLOYEE_GET - Retrieves the employee record linked to the authenticated account.
     */
    @Override
    @Transactional(readOnly = true)
    public EmployeeProfileResponse getEmployeeProfile(Long accountId) {
        Person person = findAuthenticatedPerson(accountId);
        return EmployeeProfileResponse.from(findEmployee(person.getPersonId()));
    }

    /**
     * PROFILE_EMPLOYEE_PUT - Updates the branch assignment on the employee record linked to the authenticated account; the request's person ID must belong to that account.
     */
    @Override
    @Transactional
    public EmployeeProfileResponse updateEmployeeProfile(Long accountId, UpdateEmployeeProfileRequest request) {
        if (request == null || request.getPersonId() == null || request.getBranchId() == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        }

        Person person = findAuthenticatedPerson(accountId);
        if (!person.getPersonId().equals(request.getPersonId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }

        Employee employee = findEmployee(person.getPersonId());
        if (!branchRepository.existsById(request.getBranchId())) {
            throw new AppException(ErrorCode.BRANCH_NOT_FOUND);
        }

        employee.setBranchId(request.getBranchId());
        return EmployeeProfileResponse.from(employeeRepository.save(employee));
    }

    private Person findAuthenticatedPerson(Long accountId) {
        if (accountId == null) {
            throw new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND);
        }
        UserAccount account = userAccountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND));
        if (account.getPerson() == null) {
            throw new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND);
        }
        return account.getPerson();
    }

    private Patient findPatient(Long personId) {
        return patientRepository.findById(personId)
                .orElseThrow(() -> new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND));
    }

    private Employee findEmployee(Long personId) {
        return employeeRepository.findById(personId)
                .orElseThrow(() -> new AppException(ErrorCode.EMPLOYEE_PROFILE_NOT_FOUND));
    }

    private String resolveAvatarUrl(Person person) {
        if (person.getAvatarPath() == null || person.getAvatarPath().isBlank()) {
            return null;
        }
        return storageService.accessUrl(person.getAvatarPath(), null);
    }

    private void validateAvatarFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.IMAGE_FILE_REQUIRED, "Tệp ảnh đại diện là bắt buộc");
        }
        if (file.getSize() > MAX_AVATAR_SIZE_BYTES) {
            throw new AppException(ErrorCode.FILE_SIZE_EXCEEDS_LIMIT, "Dung lượng ảnh đại diện vượt quá giới hạn 5MB");
        }
        String rawContentType = file.getContentType();
        if (rawContentType == null || rawContentType.isBlank()) {
            throw new AppException(ErrorCode.UNSUPPORTED_MEDIA_TYPE, "Định dạng ảnh đại diện không được hỗ trợ");
        }
        int paramIdx = rawContentType.indexOf(';');
        String mimeType = (paramIdx >= 0 ? rawContentType.substring(0, paramIdx) : rawContentType)
                .trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_IMAGE_MIME_TYPES.contains(mimeType)) {
            throw new AppException(ErrorCode.UNSUPPORTED_MEDIA_TYPE,
                    "Ảnh đại diện chỉ hỗ trợ định dạng JPEG, PNG, WEBP hoặc GIF");
        }
        String originalFilename = file.getOriginalFilename();
        if (originalFilename != null) {
            int dotIdx = originalFilename.lastIndexOf('.');
            if (dotIdx >= 0 && dotIdx < originalFilename.length() - 1) {
                String ext = originalFilename.substring(dotIdx + 1).trim().toLowerCase(Locale.ROOT);
                if (!ALLOWED_IMAGE_EXTENSIONS.contains(ext)) {
                    throw new AppException(ErrorCode.UNSUPPORTED_MEDIA_TYPE,
                            "Phần mở rộng ảnh đại diện không được hỗ trợ");
                }
            }
        }
    }

    private void deleteQuietly(String storagePath) {
        try {
            storageService.delete(storagePath);
        } catch (RuntimeException ex) {
            log.warn("Failed to remove stale avatar object {}: {}", storagePath, ex.getMessage());
        }
    }
}
