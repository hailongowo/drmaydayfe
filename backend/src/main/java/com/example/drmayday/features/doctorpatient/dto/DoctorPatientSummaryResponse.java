package com.example.drmayday.features.doctorpatient.dto;

import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.fasterxml.jackson.annotation.JsonProperty;

public record DoctorPatientSummaryResponse(
        @JsonProperty("patient_id") Long patientId,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("phone") String phone,
        @JsonProperty("year_of_birth") Integer yearOfBirth,
        @JsonProperty("gender") String gender) {

    public static DoctorPatientSummaryResponse from(Patient patient) {
        Person person = patient.getPerson();
        return new DoctorPatientSummaryResponse(
                patient.getPatientId(),
                person != null ? person.getFullName() : null,
                person != null ? person.getPhoneNumber() : null,
                person != null && person.getBirthDate() != null ? person.getBirthDate().getYear() : null,
                person != null ? person.getGender() : null);
    }
}
