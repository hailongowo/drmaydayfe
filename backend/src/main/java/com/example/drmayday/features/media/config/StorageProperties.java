package com.example.drmayday.features.media.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(
        String provider,
        String uploadDir,
        String urlPrefix,
        Local local,
        Minio minio
) {
    public record Local(
            String publicBaseUrl,
            String signingSecret,
            long signedUrlExpiryMinutes
    ) {
    }

    public record Minio(
            String endpoint,
            String accessKey,
            String secretKey,
            String bucket,
            String publicUrlPrefix,
            String publicEndpoint,
            String region,
            long presignedUrlExpiryMinutes
    ) {
    }
}
