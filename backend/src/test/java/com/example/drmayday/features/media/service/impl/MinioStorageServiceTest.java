package com.example.drmayday.features.media.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.media.config.StorageProperties;
import com.example.drmayday.features.media.service.MinioStorageConfiguration;
import com.example.drmayday.features.media.service.StorageService;
import io.minio.MakeBucketArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import org.mockito.ArgumentCaptor;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class MinioStorageServiceTest {

    private static final String BUCKET = "drmayday";
    private static final String URL_PREFIX = "https://media.example.test/drmayday";

    private static final String PUBLIC_ENDPOINT = "http://localhost:9000";

    /** Real client: presigning is computed locally (fixed region), so no MinIO server is needed. */
    private static final MinioClient SIGNER = MinioClient.builder()
            .endpoint(PUBLIC_ENDPOINT)
            .region("us-east-1")
            .credentials("minioadmin", "minioadmin")
            .build();

    private MinioStorageService service(MinioClient client) {
        return service(client, 15);
    }

    private MinioStorageService service(MinioClient client, long expiryMinutes) {
        StorageProperties properties = new StorageProperties(
                "minio",
                null,
                null,
                null,
                new StorageProperties.Minio(
                        "http://minio.test",
                        "minioadmin",
                        "minioadmin",
                        BUCKET,
                        URL_PREFIX,
                        PUBLIC_ENDPOINT,
                        "us-east-1",
                        expiryMinutes));
        return new MinioStorageService(client, new MinioStorageConfiguration.MinioUrlSigner(SIGNER),
                properties);
    }

    @Nested
    @DisplayName("MinIO file storage")
    class StoreFile {

        @Test
        @DisplayName("[Happy Path] Stores file and returns attachment metadata")
        void store_validFile_uploadsObjectAndReturnsMetadata() throws Exception {
            MinioClient client = mock(MinioClient.class);
            MockMultipartFile file = new MockMultipartFile(
                    "file", "../../lesion.jpg", "image/jpeg", new byte[]{1, 2, 3});

            StorageService.StoredFile result = service(client).store(file);

            ArgumentCaptor<PutObjectArgs> args = ArgumentCaptor.forClass(PutObjectArgs.class);
            verify(client).makeBucket(any(MakeBucketArgs.class));
            verify(client).putObject(args.capture());
            assertEquals("lesion.jpg", result.sanitizedOriginalName());
            assertTrue(result.storagePath().startsWith("attachments/"));
            assertEquals(BUCKET, args.getValue().bucket());
            assertEquals(result.storagePath(), args.getValue().object());
            assertEquals(URL_PREFIX + "/" + result.storagePath(), result.url());
            assertEquals("jpg", result.format());
            assertEquals("IMAGE", result.mediaType());
            assertEquals(3L, result.size());
        }

        @Test
        @DisplayName("[Unhappy Path] Rejects an empty upload")
        void store_emptyFile_throwsRequiredFileError() {
            MockMultipartFile file = new MockMultipartFile("file", "empty.jpg", "image/jpeg", new byte[0]);

            AppException error = assertThrows(AppException.class, () -> service(mock(MinioClient.class)).store(file));

            assertEquals(ErrorCode.IMAGE_FILE_REQUIRED, error.getErrorCode());
        }

        @Test
        @DisplayName("[Alternate Path] Lưu avatar vào tiền tố avatars/ trong MinIO")
        void store_avatarFolder_usesAvatarsPrefix() throws Exception {
            MinioClient client = mock(MinioClient.class);
            MockMultipartFile file = new MockMultipartFile("file", "avatar.png", "image/png", new byte[]{1, 2});

            StorageService.StoredFile result = service(client).store(file, "avatars");

            assertTrue(result.storagePath().startsWith("avatars/"));
            assertTrue(result.url().startsWith(URL_PREFIX + "/avatars/"));
        }

        @Test
        @DisplayName("[Unhappy Path] Thư mục không hợp lệ bị từ chối")
        void store_invalidFolder_throwsInvalidParameter() {
            MinioClient client = mock(MinioClient.class);
            MockMultipartFile file = new MockMultipartFile("file", "avatar.png", "image/png", new byte[]{1, 2});

            AppException error = assertThrows(AppException.class, () -> service(client).store(file, "other"));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, error.getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Reports an upload failure")
        void store_minioFailure_throwsUploadFileFailed() throws Exception {
            MinioClient client = mock(MinioClient.class);
            doThrow(new IOException("storage unavailable")).when(client).putObject(any(PutObjectArgs.class));
            MockMultipartFile file = new MockMultipartFile("file", "lesion.jpg", "image/jpeg", new byte[]{1});

            AppException error = assertThrows(AppException.class, () -> service(client).store(file));

            assertEquals(ErrorCode.UPLOAD_FILE_FAILED, error.getErrorCode());
            assertEquals("1012", error.getErrorCode().getCode());
        }
    }

    @Nested
    @DisplayName("MinIO file deletion")
    class DeleteFile {

        @Test
        @DisplayName("[Happy Path] Removes object using its stored key")
        void delete_validObject_removesObject() throws Exception {
            MinioClient client = mock(MinioClient.class);

            service(client).delete("attachments/lesion.jpg");

            verify(client).removeObject(any(RemoveObjectArgs.class));
        }

        @Test
        @DisplayName("[Exception Path] Reports a deletion failure")
        void delete_minioFailure_throwsInternalError() throws Exception {
            MinioClient client = mock(MinioClient.class);
            doThrow(new IOException("storage unavailable")).when(client).removeObject(any(RemoveObjectArgs.class));

            AppException error = assertThrows(AppException.class,
                    () -> service(client).delete("attachments/lesion.jpg"));

            assertEquals(ErrorCode.INTERNAL_SERVER_ERROR, error.getErrorCode());
        }
    }

    @Nested
    @DisplayName("MEDIA_GET_ATTACHMENTS / LESION_GET_LESION_PHOTOS - presigned download URL")
    class AccessUrl {

        @Test
        @DisplayName("[Happy Path] Returns a GET URL presigned for the public endpoint with the configured expiry")
        void accessUrl_storedObject_returnsPresignedUrl() {
            MinioClient client = mock(MinioClient.class);

            String url = service(client, 15).accessUrl("attachments/abc.jpg", URL_PREFIX + "/attachments/abc.jpg");

            assertTrue(url.startsWith(PUBLIC_ENDPOINT + "/" + BUCKET + "/attachments/abc.jpg?"), url);
            assertTrue(url.contains("X-Amz-Algorithm=AWS4-HMAC-SHA256"), url);
            assertTrue(url.contains("X-Amz-Expires=900"), url);
            assertTrue(url.contains("X-Amz-Signature="), url);
            verifyNoInteractions(client); // signing never touches the storage client or the network
        }

        @Test
        @DisplayName("[Alternate Path] Expiry follows app.storage.minio.presigned-url-expiry-minutes")
        void accessUrl_expiryIsConfigurable() {
            String url = service(mock(MinioClient.class), 60).accessUrl("attachments/abc.jpg", null);

            assertTrue(url.contains("X-Amz-Expires=3600"), url);
        }

        @Test
        @DisplayName("[Alternate Path] Missing storage path — falls back to the stored URL")
        void accessUrl_blankPath_returnsStoredUrl() {
            assertEquals("http://legacy/url.jpg",
                    service(mock(MinioClient.class)).accessUrl(" ", "http://legacy/url.jpg"));
        }

        @Test
        @DisplayName("[Exception Path] Expiry outside 1 minute..7 days — rejected at startup")
        void constructor_invalidExpiry_throws() {
            assertThrows(IllegalStateException.class, () -> service(mock(MinioClient.class), 0));
            assertThrows(IllegalStateException.class, () -> service(mock(MinioClient.class), 7 * 24 * 60 + 1));
        }
    }
}
