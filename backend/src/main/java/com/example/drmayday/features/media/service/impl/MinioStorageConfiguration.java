package com.example.drmayday.features.media.service.impl;

import com.example.drmayday.features.media.config.StorageProperties;
import io.minio.MinioClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConditionalOnProperty(prefix = "app.storage", name = "provider", havingValue = "minio")
public class MinioStorageConfiguration {

    @Bean
    MinioClient minioClient(StorageProperties storageProperties) {
        StorageProperties.Minio minio = storageProperties.minio();
        requireCredentials(minio.accessKey(), minio.secretKey());
        return MinioClient.builder()
                .endpoint(minio.endpoint())
                .credentials(minio.accessKey(), minio.secretKey())
                .build();
    }

    /**
     * Client used only to sign download URLs. A presigned URL is bound to the host it was signed for, so it must
     * use the endpoint API clients reach (e.g. localhost:9000), not the in-Docker one (minio:9000). A fixed region
     * lets signing happen locally without a network call.
     */
    @Bean
    MinioUrlSigner minioUrlSigner(StorageProperties storageProperties) {
        StorageProperties.Minio minio = storageProperties.minio();
        requireCredentials(minio.accessKey(), minio.secretKey());
        return new MinioUrlSigner(MinioClient.builder()
                .endpoint(minio.publicEndpoint())
                .region(minio.region())
                .credentials(minio.accessKey(), minio.secretKey())
                .build());
    }

    private static void requireCredentials(String accessKey, String secretKey) {
        if (accessKey.isBlank() || secretKey.isBlank()) {
            throw new IllegalStateException("MINIO_ACCESS_KEY and MINIO_SECRET_KEY must be configured");
        }
    }

    /** Wrapper so the signing client is not a second {@link MinioClient} bean competing for injection. */
    public record MinioUrlSigner(MinioClient client) {
    }
}
