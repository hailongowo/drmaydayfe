package com.example.drmayday.features.notification.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SetDevTokenRequest {

    /** No whitespace anywhere, so a token is never stored padded. */
    @NotBlank(message = "1001")
    @Size(max = 512, message = "1001")
    @Pattern(regexp = "\\S+", message = "1001")
    @JsonProperty("fcm_token")
    private String fcmToken;

    /** Case sensitive: only {@code android}, {@code ios} or {@code web}. */
    @NotBlank(message = "1001")
    @Pattern(regexp = "android|ios|web", message = "1001")
    @JsonProperty("device_type")
    private String deviceType;
}
