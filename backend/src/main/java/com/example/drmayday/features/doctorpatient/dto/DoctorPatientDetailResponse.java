package com.example.drmayday.features.doctorpatient.dto;

import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;

public record DoctorPatientDetailResponse(
        @JsonProperty("patient_id") Long patientId,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("date_of_birth") LocalDate dateOfBirth,
        @JsonProperty("year_of_birth") Integer yearOfBirth,
        @JsonProperty("gender") String gender,
        @JsonProperty("phone") String phone,
        @JsonProperty("his_code") String hisCode,
        @JsonProperty("avatar_url") String avatarUrl,
        @JsonProperty("province_city") String provinceCity,
        @JsonProperty("ward_commune") String wardCommune,
        @JsonProperty("street_address") String streetAddress,
        @JsonProperty("occupation") String occupation,
        @JsonProperty("ethnicity") String ethnicity,
        @JsonProperty("health_insurance_number") String healthInsuranceNumber,
        @JsonProperty("health_insurance_valid_until") LocalDate healthInsuranceValidUntil,
        @JsonProperty("emergency_contact_name_and_address") String emergencyContactNameAndAddress,
        @JsonProperty("emergency_contact_phone_number") String emergencyContactPhoneNumber,
        @JsonProperty("current_record") DoctorPatientCurrentRecordResponse currentRecord) {

    public static DoctorPatientDetailResponse from(
            Patient patient, String avatarUrl, DoctorPatientCurrentRecordResponse currentRecord) {
        Person person = patient.getPerson();
        LocalDate birthDate = person != null ? person.getBirthDate() : null;
        return new DoctorPatientDetailResponse(
                patient.getPatientId(),
                person != null ? person.getFullName() : null,
                birthDate,
                birthDate != null ? birthDate.getYear() : null,
                person != null ? person.getGender() : null,
                person != null ? person.getPhoneNumber() : null,
                patient.getHisCode(),
                avatarUrl,
                person != null ? person.getProvinceCity() : null,
                person != null ? person.getCommuneWard() : null,
                person != null ? person.getStreetAddress() : null,
                patient.getOccupation(),
                patient.getEthnicity(),
                patient.getHealthInsuranceNumber(),
                patient.getHealthInsuranceValidUntil(),
                patient.getEmergencyContactNameAndAddress(),
                patient.getEmergencyContactPhone(),
                currentRecord);
    }
}
