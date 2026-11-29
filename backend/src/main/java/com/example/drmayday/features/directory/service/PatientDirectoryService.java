package com.example.drmayday.features.directory.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.auth.dto.SignupRequest;
import com.example.drmayday.features.auth.service.PatientSignupService;
import com.example.drmayday.features.directory.dto.CreateDirectoryPatientRequest;
import com.example.drmayday.features.directory.dto.CreatedDirectoryPatientResponse;
import com.example.drmayday.features.directory.dto.DirectoryPatientResponse;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Year;

@Service
@RequiredArgsConstructor
public class PatientDirectoryService {
    private final PatientSignupService signup;
    private final UserAccountRepository accounts;
    private final PatientRepository patients;

    @Transactional(readOnly = true)
    public Page<DirectoryPatientResponse> search(
            String keyword, String gender, Integer minYear, Integer maxYear, int page, int limit) {
        int low = minYear != null ? minYear : maxYear != null ? maxYear : 0;
        int high = maxYear != null ? maxYear : low;
        boolean filteringYear = minYear != null || maxYear != null;
        if (page < 1 || limit < 1 || (long) (page - 1) * limit > Integer.MAX_VALUE
                || (filteringYear && (low < 1 || high < low || high > Year.now().getValue()))) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Kiểm tra khoảng năm sinh và trang.");
        }
        String storedGender = switch (gender) {
            case "" -> "";
            case "male" -> "Nam";
            case "female" -> "Nu";
            case "other" -> "Khac";
            default -> throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        };
        String search = normalizeSearch(keyword);
        return accounts.searchPatients(search, storedGender, low, high, PageRequest.of(page - 1, limit))
                .map(row -> new DirectoryPatientResponse(row.getUserId(), row.getPersonId(), row.getFullName(),
                        row.getPhone(), row.getYearOfBirth(), wireGender(row.getGender())));
    }

    @Transactional
    public CreatedDirectoryPatientResponse create(CreateDirectoryPatientRequest request) {
        var rawYear = request.yearOfBirth();
        if (rawYear != null && !rawYear.isNull() && (!rawYear.isIntegralNumber() || !rawYear.canConvertToInt())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_TYPE);
        }
        Integer year = rawYear == null || rawYear.isNull() ? null : rawYear.asInt();
        var created = signup.signup(new SignupRequest(request.fullName().strip(), request.phone(), request.password(),
                year, request.gender()));
        var person = accounts.findById(created.userId()).orElseThrow().getPerson();
        person.setStreetAddress(stripped(request.hamletAddress()));
        person.setCommuneWard(stripped(request.communeAddress()));
        person.setProvinceCity(stripped(request.cityAddress()));
        var patient = patients.findById(person.getPersonId()).orElseThrow();
        patient.setOccupation(stripped(request.career()));
        patient.setEthnicity(stripped(request.ethnic()));
        patient.setWorkplace(stripped(request.workplace()));
        patient.setHealthInsuranceNumber(stripped(request.insuranceNumber()));
        patient.setHealthInsuranceValidUntil(request.insuranceValidUntil());
        patient.setEmergencyContactNameAndAddress(stripped(request.nextOfKinName()));
        patient.setEmergencyContactPhone(localPhone(request.nextOfKinPhone()));

        var summary = new DirectoryPatientResponse(created.userId(), person.getPersonId(), created.fullName(),
                created.phone(), person.getBirthYear(), created.gender());
        return new CreatedDirectoryPatientResponse(summary, created.roleId(), created.createdAt(),
                patient.getOccupation(), patient.getEthnicity(), person.getStreetAddress(), person.getCommuneWard(),
                person.getProvinceCity(), patient.getWorkplace(), patient.getHealthInsuranceNumber(),
                patient.getHealthInsuranceValidUntil(), patient.getEmergencyContactNameAndAddress(),
                patient.getEmergencyContactPhone());
    }

    private static String wireGender(String gender) {
        return switch (gender) {
            case "Nam" -> "male";
            case "Nu" -> "female";
            case "Khac" -> "other";
            case null, default -> null;
        };
    }

    private static String normalizeSearch(String keyword) {
        String trimmed = keyword.strip();
        return trimmed.matches("\\+84[0-9]{1,9}") ? localPhone(trimmed) : trimmed;
    }

    private static String localPhone(String phone) {
        return phone != null && phone.startsWith("+84") ? "0" + phone.substring(3) : phone;
    }

    private static String stripped(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
