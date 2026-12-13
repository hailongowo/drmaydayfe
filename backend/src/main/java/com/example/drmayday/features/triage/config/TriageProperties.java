package com.example.drmayday.features.triage.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Configuration properties for red-flag anaphylaxis triage screening.
 */
@Component
@ConfigurationProperties(prefix = "app.triage")
@Getter
@Setter
public class TriageProperties {

    private String questionnaireVersion = "APP_GD1_V1";
    private String defaultEmergencyPhone = "115";
}
