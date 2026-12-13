package com.example.drmayday.features.auth.dto;

import com.example.drmayday.entity.UserAccount;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.OffsetDateTime;

/** AUTH_REGISTER_PATIENT response. No token is issued; the client calls AUTH_LOGIN afterwards. */
public record RegisterPatientResponse(
        @JsonProperty("user_id") Long userId,
        @JsonProperty("person_id") Long personId,
        @JsonProperty("username") String username,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("phone_number") String phoneNumber,
        @JsonProperty("role_name") String roleName,
        @JsonProperty("is_active") Boolean isActive,
        @JsonProperty("created_at") OffsetDateTime createdAt) {

    public static RegisterPatientResponse from(UserAccount account) {
        var person = account.getPerson();
        return new RegisterPatientResponse(
                account.getAccountId(),
                person.getPersonId(),
                account.getUsername(),
                person.getFullName(),
                person.getPhoneNumber(),
                account.getRole().getName(),
                account.getActive(),
                account.getCreatedAt());
    }
}
