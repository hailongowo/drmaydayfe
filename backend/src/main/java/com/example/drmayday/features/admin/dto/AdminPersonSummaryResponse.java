package com.example.drmayday.features.admin.dto;

import com.example.drmayday.entity.Person;
import com.fasterxml.jackson.annotation.JsonProperty;


public record AdminPersonSummaryResponse(
        @JsonProperty("person_id") Long personId,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("date_of_birth") Integer dateOfBirth, // birth year only; day and month are hidden
        @JsonProperty("gender") String gender,
        @JsonProperty("phone_number") String phoneNumber,
        @JsonProperty("province_city") String provinceCity,
        @JsonProperty("ward_commune") String wardCommune,
        @JsonProperty("street_address") String streetAddress) {

    public static AdminPersonSummaryResponse from(Person person) {
        return new AdminPersonSummaryResponse(person.getPersonId(), person.getFullName(), person.getBirthDate() == null ? null : person.getBirthDate().getYear(),
                person.getGender(), person.getPhoneNumber(), person.getProvinceCity(), person.getCommuneWard(),
                person.getStreetAddress());
    }
}
