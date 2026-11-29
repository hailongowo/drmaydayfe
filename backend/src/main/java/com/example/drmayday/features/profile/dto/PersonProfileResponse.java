package com.example.drmayday.features.profile.dto;

import com.example.drmayday.entity.Person;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;
import java.time.OffsetDateTime;

public record PersonProfileResponse(
        @JsonProperty("person_id") Long personId,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("date_of_birth") LocalDate dateOfBirth,
        @JsonProperty("gender") String gender,
        @JsonProperty("phone_number") String phoneNumber,
        @JsonProperty("province_city") String provinceCity,
        @JsonProperty("ward_commune") String wardCommune,
        @JsonProperty("address_line") String addressLine,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("updated_at") OffsetDateTime updatedAt,
        @JsonProperty("year_of_birth") Integer yearOfBirth) {

    public PersonProfileResponse(Long personId, String fullName, LocalDate dateOfBirth, String gender,
                                 String phoneNumber, String provinceCity, String wardCommune, String addressLine,
                                 OffsetDateTime createdAt, OffsetDateTime updatedAt) {
        this(personId, fullName, dateOfBirth, gender, phoneNumber, provinceCity, wardCommune,
                addressLine, createdAt, updatedAt, null);
    }

    public static PersonProfileResponse from(Person person) {
        return new PersonProfileResponse(
                person.getPersonId(),
                person.getFullName(),
                person.getBirthDate(),
                person.getGender(),
                person.getPhoneNumber(),
                person.getProvinceCity(),
                person.getCommuneWard(),
                person.getStreetAddress(),
                person.getCreatedAt(),
                person.getUpdatedAt(),
                person.getBirthYear());
    }
}
