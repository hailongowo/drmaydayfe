package com.example.drmayday.features.auth.dto;

import com.fasterxml.jackson.annotation.JsonCreator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

public record SignupRequest(
        @NotBlank(message = "2001") @Size(max = 150, message = "2003") String fullName,
        @NotBlank(message = "2001") @Pattern(regexp = "^(0|\\+84)[0-9]{9}$", message = "2004") String phone,
        @NotBlank(message = "2001") @Size(min = 6, message = "2003") String password,
        Integer yearOfBirth,
        @Pattern(regexp = "male|female|other", message = "2003") String gender
) {
    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static SignupRequest fromJson(JsonNode body) {
        if (!body.isObject()) {
            throw new IllegalArgumentException("Expected a signup object");
        }
        JsonNode year = body.get("year_of_birth");
        if (year != null && !year.isNull() && (!year.isIntegralNumber() || !year.canConvertToInt())) {
            throw new IllegalArgumentException("Expected an integer year_of_birth");
        }
        String name = requiredText(body, "full_name");
        String phone = requiredText(body, "phone");
        return new SignupRequest(name == null ? null : name.strip(), phone == null ? null : phone.strip(),
                requiredText(body, "password"), year == null || year.isNull() ? null : year.asInt(), text(body, "gender"));
    }

    private static String requiredText(JsonNode body, String key) {
        String value = text(body, key);
        return value == null || value.isBlank() ? null : value;
    }

    private static String text(JsonNode body, String key) {
        JsonNode value = body.get(key);
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isString()) {
            throw new IllegalArgumentException("Expected a string signup field");
        }
        return value.asString();
    }
}
