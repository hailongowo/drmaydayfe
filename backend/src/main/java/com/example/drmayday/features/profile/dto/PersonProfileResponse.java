package com.example.drmayday.features.profile.dto;

import com.example.drmayday.entity.Person;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

public record PersonProfileResponse(
        @JsonProperty("person_id") Long personId,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("date_of_birth") Integer dateOfBirth, // birth year only; day and month are hidden
        @JsonProperty("gender") String gender,
        @JsonProperty("phone_number") String phoneNumber,
        @JsonProperty("province_city") String provinceCity,
        @JsonProperty("ward_commune") String wardCommune,
        @JsonProperty("street_address") String streetAddress,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("updated_at") OffsetDateTime updatedAt,
        @JsonProperty("avatar_url") String avatarUrl) {

    public PersonProfileResponse(
            Long personId,
            String fullName,
            Integer dateOfBirth,
            String gender,
            String phoneNumber,
            String provinceCity,
            String wardCommune,
            String streetAddress,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt) {
        this(personId, fullName, dateOfBirth, gender, phoneNumber, provinceCity, wardCommune, streetAddress,
                createdAt, updatedAt, null);
    }

    public static PersonProfileResponse from(Person person) {
        return from(person, null);
    }

    public static PersonProfileResponse from(Person person, String avatarUrl) {
        return new PersonProfileResponse(
                person.getPersonId(),
                person.getFullName(),
                person.getBirthDate() == null ? null : person.getBirthDate().getYear(),
                person.getGender(),
                person.getPhoneNumber(),
                person.getProvinceCity(),
                person.getCommuneWard(),
                person.getStreetAddress(),
                person.getCreatedAt(),
                person.getUpdatedAt(),
                avatarUrl);
    }
}
