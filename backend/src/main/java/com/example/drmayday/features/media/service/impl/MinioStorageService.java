package com.example.drmayday.features.media.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.media.config.StorageProperties;
import com.example.drmayday.features.media.service.MinioStorageConfiguration;
import com.example.drmayday.features.media.service.StorageService;

import io.minio.MinioClient;
import io.minio.BucketExistsArgs;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MakeBucketArgs;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import io.minio.errors.ErrorResponseException;
import io.minio.errors.MinioException;
import io.minio.http.Method;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.security.InvalidKeyException;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.UUID;

@Service
@ConditionalOnProperty(prefix = "app.storage", name = "provider", havingValue = "minio")
public class MinioStorageService implements StorageService {

    private static final Logger log = LoggerFactory.getLogger(MinioStorageService.class);

    /** S3 presigned URLs are valid for at most 7 days. */
    private static final Duration MAX_PRESIGNED_EXPIRY = Duration.ofDays(7);

    private final MinioClient minioClient;
    private final MinioClient urlSigner;
    private final String bucket;
    private final String publicUrlPrefix;
    private final Duration presignedUrlExpiry;

    public MinioStorageService(
            MinioClient minioClient,
            MinioStorageConfiguration.MinioUrlSigner urlSigner,
            StorageProperties storageProperties) {
        StorageProperties.Minio minioProperties = storageProperties.minio();
        long presignedUrlExpiryMinutes = minioProperties.presignedUrlExpiryMinutes();
        Duration expiry = Duration.ofMinutes(presignedUrlExpiryMinutes);
        if (expiry.isNegative() || expiry.isZero() || expiry.compareTo(MAX_PRESIGNED_EXPIRY) > 0) {
            throw new IllegalStateException("app.storage.minio.presigned-url-expiry-minutes must be between 1 and 10080");
        }
        this.minioClient = minioClient;
        this.urlSigner = urlSigner.client();
        this.presignedUrlExpiry = expiry;
        this.bucket = minioProperties.bucket();
        String publicUrlPrefix = minioProperties.publicUrlPrefix();
        this.publicUrlPrefix = publicUrlPrefix.endsWith("/")
                ? publicUrlPrefix.substring(0, publicUrlPrefix.length() - 1)
                : publicUrlPrefix;
    }

    @Override
    public StoredFile store(MultipartFile file) {
        return store(file, "attachments");
    }

    @Override
    public StoredFile store(MultipartFile file, String folder) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.IMAGE_FILE_REQUIRED, "Tệp đính kèm là bắt buộc");
        }
        if (folder == null || (!"attachments".equals(folder.trim()) && !"avatars".equals(folder.trim()))) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Thư mục lưu trữ không hợp lệ");
        }

        String normalizedFolder = folder.trim();
        String originalName = StoredFileMetadata.sanitizeFilename(file.getOriginalFilename());
        String extension = StoredFileMetadata.extension(originalName, file.getContentType());
        String objectName = normalizedFolder + "/" + UUID.randomUUID()
                + (extension.isEmpty() ? "" : "." + extension);
        String contentType = file.getContentType() == null ? "application/octet-stream" : file.getContentType();

        try (var stream = file.getInputStream()) {
            ensureBucket();
            minioClient.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectName)
                    .stream(stream, file.getSize(), -1)
                    .contentType(contentType)
                    .build());
        } catch (MinioException | IOException | InvalidKeyException | NoSuchAlgorithmException ex) {
            log.error("Failed to store media object in MinIO bucket {}", bucket, ex);
            throw new AppException(ErrorCode.UPLOAD_FILE_FAILED, "Không thể lưu tệp lên MinIO");
        }

        return new StoredFile(
                originalName,
                objectName,
                publicUrlPrefix + "/" + objectName,
                StoredFileMetadata.format(extension, file.getContentType()),
                StoredFileMetadata.mediaType(file.getContentType(), extension),
                file.getSize());
    }

    private void ensureBucket() throws MinioException, IOException, InvalidKeyException, NoSuchAlgorithmException {
        if (minioClient.bucketExists(BucketExistsArgs.builder().bucket(bucket).build())) {
            return;
        }
        try {
            minioClient.makeBucket(MakeBucketArgs.builder().bucket(bucket).build());
        } catch (ErrorResponseException ex) {
            String code = ex.errorResponse() == null ? null : ex.errorResponse().code();
            if (!"BucketAlreadyExists".equals(code) && !"BucketAlreadyOwnedByYou".equals(code)) {
                throw ex;
            }
        }
    }

    /**
     * The bucket is private, so the stored public URL is not readable by clients (MinIO answers 403 AccessDenied).
     * Returns a presigned GET URL valid for {@code app.storage.minio.presigned-url-expiry-minutes} instead.
     */
    @Override
    public String accessUrl(String storagePath, String storedUrl) {
        if (storagePath == null || storagePath.isBlank()) {
            return storedUrl;
        }
        try {
            return urlSigner.getPresignedObjectUrl(GetPresignedObjectUrlArgs.builder()
                    .method(Method.GET)
                    .bucket(bucket)
                    .object(storagePath)
                    .expiry((int) presignedUrlExpiry.toSeconds())
                    .build());
        } catch (MinioException | IOException | InvalidKeyException | NoSuchAlgorithmException ex) {
            log.error("Failed to presign media object {} in MinIO bucket {}", storagePath, bucket, ex);
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR, "Không thể tạo đường dẫn tải tệp");
        }
    }

    @Override
    public void delete(String storagePath) {
        if (storagePath == null || storagePath.isBlank()) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Đường dẫn lưu trữ tệp không hợp lệ");
        }
        try {
            minioClient.removeObject(RemoveObjectArgs.builder()
                    .bucket(bucket)
                    .object(storagePath)
                    .build());
        } catch (MinioException | IOException | InvalidKeyException | NoSuchAlgorithmException ex) {
            log.error("Failed to delete media object {} from MinIO bucket {}", storagePath, bucket, ex);
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR, "Không thể xóa tệp khỏi MinIO");
        }
    }
}
