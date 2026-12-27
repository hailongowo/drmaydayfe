package com.example.drmayday.features.media.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.media.config.StorageProperties;
import com.example.drmayday.features.media.service.LocalFileUrlSigner;
import com.example.drmayday.features.media.service.StorageService;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class LocalStorageServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-13T05:00:00Z");
    private static final LocalFileUrlSigner SIGNER =
            new LocalFileUrlSigner("test-secret", 15, Clock.fixed(NOW, ZoneOffset.UTC));

    @TempDir
    Path tempDir;

    private LocalStorageService newService(String urlPrefix) {
        StorageProperties properties = new StorageProperties(
                "local",
                tempDir.toString(),
                urlPrefix,
                new StorageProperties.Local("http://api.test/", "test-secret", 15),
                null);
        return new LocalStorageService(properties, SIGNER);
    }

    private static String query(String url, String name) {
        for (String pair : url.substring(url.indexOf('?') + 1).split("&")) {
            if (pair.startsWith(name + "=")) {
                return pair.substring(name.length() + 1);
            }
        }
        return null;
    }

    @Test
    @DisplayName("Luu anh hop le, sinh URL va xoa thanh cong")
    void storeAndDeleteImage() {
        LocalStorageService service = newService("http://localhost:9000/drmayday/attachments/");
        MockMultipartFile file = new MockMultipartFile("file", "urticaria.png", "image/png", new byte[]{1, 2, 3, 4});

        StorageService.StoredFile stored = service.store(file);

        assertEquals("urticaria.png", stored.sanitizedOriginalName());
        assertTrue(stored.storagePath().startsWith("attachments/"));
        assertTrue(stored.storagePath().endsWith(".png"));
        assertTrue(stored.url().startsWith("http://localhost:9000/drmayday/attachments/"));
        assertEquals("png", stored.format());
        assertEquals("IMAGE", stored.mediaType());
        assertEquals(4L, stored.size());

        Path storedFileOnDisk = tempDir.resolve(Path.of(stored.storagePath()).getFileName());
        assertTrue(Files.exists(storedFileOnDisk));

        service.delete(stored.storagePath());
        assertFalse(Files.exists(storedFileOnDisk));
    }

    @Test
    @DisplayName("Chong path traversal va cat ngan ten tep / dinh dang dai an toan")
    void sanitizesPathTraversalAndLongNames() {
        LocalStorageService service = newService("http://localhost:9000/drmayday/attachments");
        String longDocName = "../../" + "a".repeat(300) + ".docx";
        String longMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

        MockMultipartFile docFile = new MockMultipartFile("file", longDocName, longMime, new byte[]{10, 20});
        StorageService.StoredFile storedDoc = service.store(docFile);

        assertFalse(storedDoc.sanitizedOriginalName().contains(".."));
        assertFalse(storedDoc.sanitizedOriginalName().contains("/"));
        assertTrue(storedDoc.sanitizedOriginalName().length() <= 255);
        assertTrue(storedDoc.sanitizedOriginalName().endsWith(".docx"));
        assertTrue(storedDoc.format().length() <= 50);
        assertEquals("DOCUMENT", storedDoc.mediaType());
        service.delete(storedDoc.storagePath());

        MockMultipartFile fallbackImg = new MockMultipartFile("file", "..\\..\\photo.jpeg", "application/octet-stream", new byte[]{1});
        StorageService.StoredFile storedImg = service.store(fallbackImg);
        assertEquals("photo.jpeg", storedImg.sanitizedOriginalName());
        assertEquals("IMAGE", storedImg.mediaType());
        service.delete(storedImg.storagePath());
    }

    @Test
    @DisplayName("Tu choi file null hoac 0 byte voi ma 6001")
    void rejectsEmptyOrNullFile() {
        LocalStorageService service = newService("http://localhost:9000/drmayday/attachments");
        MockMultipartFile empty = new MockMultipartFile("file", "empty.jpg", "image/jpeg", new byte[0]);

        AppException ex1 = assertThrows(AppException.class, () -> service.store(empty));
        assertEquals(ErrorCode.IMAGE_FILE_REQUIRED, ex1.getErrorCode());

        AppException ex2 = assertThrows(AppException.class, () -> service.store(null));
        assertEquals(ErrorCode.IMAGE_FILE_REQUIRED, ex2.getErrorCode());
    }

    @Test
    @DisplayName("Delete bo qua duong dan null/rong/path-traversal an toan")
    void deleteIgnoresUnsafeOrBlankPaths() {
        LocalStorageService service = newService("http://localhost:9000/drmayday/attachments");
        assertDoesNotThrow(() -> service.delete(null));
        assertDoesNotThrow(() -> service.delete("   "));
        assertDoesNotThrow(() -> service.delete("attachments/does-not-exist.png"));
    }

    @Test
    @DisplayName("[Unhappy Path] Rejects a storage path without a file name")
    void delete_rootPath_throwsInvalidParameterError() {
        LocalStorageService service = newService("http://localhost:9000/drmayday/attachments");

        AppException error = assertThrows(AppException.class, () -> service.delete("/"));

        assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, error.getErrorCode());
    }

    @Test
    @DisplayName("[Exception Path] Lỗi đọc/ghi tệp khi lưu trả về mã INTERNAL_ERROR (1012)")
    void store_ioFailure_throwsUploadFileFailed() throws Exception {
        LocalStorageService service = newService("http://localhost:9000/drmayday/attachments");
        org.springframework.web.multipart.MultipartFile brokenFile =
                mock(org.springframework.web.multipart.MultipartFile.class);
        when(brokenFile.isEmpty()).thenReturn(false);
        when(brokenFile.getOriginalFilename()).thenReturn("broken.jpg");
        when(brokenFile.getInputStream()).thenThrow(new IOException("Disk write failure"));

        AppException error = assertThrows(AppException.class, () -> service.store(brokenFile));

        assertEquals(ErrorCode.UPLOAD_FILE_FAILED, error.getErrorCode());
        assertEquals("1012", error.getErrorCode().getCode());
    }

    @Nested
    @DisplayName("accessUrl - signed local download link")
    class AccessUrl {

        @Test
        @DisplayName("[Happy Path] Trả link ký tới endpoint tải tệp local, hết hạn sau 15 phút")
        void accessUrl_returnsSignedDownloadLink() {
            String url = newService("http://localhost:9000/drmayday/attachments")
                    .accessUrl("attachments/abc.jpg", "http://localhost:9000/drmayday/attachments/abc.jpg");

            assertTrue(url.startsWith("http://api.test/api/v1/files/attachments/abc.jpg?expires="), url);
            assertEquals(String.valueOf(NOW.plusSeconds(900).getEpochSecond()), query(url, "expires"));
            assertTrue(SIGNER.isValid("abc.jpg", query(url, "expires"), query(url, "signature")));
        }

        @Test
        @DisplayName("[Alternate Path] Không có storage path thì trả lại URL đã lưu")
        void accessUrl_blankPath_returnsStoredUrl() {
            LocalStorageService service = newService("http://x/attachments");

            assertEquals("http://x/attachments/a.jpg", service.accessUrl(" ", "http://x/attachments/a.jpg"));
            assertNull(service.accessUrl(null, null));
        }
    }

    @Nested
    @DisplayName("loadForDownload - serving a signed link")
    class LoadForDownload {

        @Test
        @DisplayName("[Happy Path] Chữ ký hợp lệ trả đúng tệp đã lưu")
        void validSignature_returnsStoredFile() throws Exception {
            LocalStorageService service = newService("http://x/attachments");
            StorageService.StoredFile stored =
                    service.store(new MockMultipartFile("file", "a.png", "image/png", new byte[]{1, 2, 3}));
            String url = service.accessUrl(stored.storagePath(), stored.url());
            String fileName = Path.of(stored.storagePath()).getFileName().toString();

            Path file = service.loadForDownload(fileName, query(url, "expires"), query(url, "signature"));

            assertArrayEquals(new byte[]{1, 2, 3}, Files.readAllBytes(file));
        }

        @Test
        @DisplayName("[Unhappy Path] Chữ ký sai hoặc thiếu → FILE_URL_SIGNATURE_INVALID")
        void invalidSignature_isRejected() throws Exception {
            LocalStorageService service = newService("http://x/attachments");
            Files.write(tempDir.resolve("a.png"), new byte[]{1});
            String url = service.accessUrl("attachments/a.png", null);

            AppException forged = assertThrows(AppException.class,
                    () -> service.loadForDownload("a.png", query(url, "expires"), "forged"));
            AppException missing = assertThrows(AppException.class,
                    () -> service.loadForDownload("a.png", null, null));

            assertEquals(ErrorCode.FILE_URL_SIGNATURE_INVALID, forged.getErrorCode());
            assertEquals(ErrorCode.FILE_URL_SIGNATURE_INVALID, missing.getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Link ký cho tệp này không dùng để đọc tệp khác được")
        void signatureForAnotherFile_isRejected() throws Exception {
            LocalStorageService service = newService("http://x/attachments");
            Files.write(tempDir.resolve("b.png"), new byte[]{1});
            String url = service.accessUrl("attachments/a.png", null);

            AppException error = assertThrows(AppException.class,
                    () -> service.loadForDownload("b.png", query(url, "expires"), query(url, "signature")));

            assertEquals(ErrorCode.FILE_URL_SIGNATURE_INVALID, error.getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Chữ ký đúng nhưng tệp đã bị xóa → ATTACHMENT_NOT_FOUND")
        void deletedFile_isNotFound() {
            LocalStorageService service = newService("http://x/attachments");
            String url = service.accessUrl("attachments/gone.png", null);

            AppException error = assertThrows(AppException.class,
                    () -> service.loadForDownload("gone.png", query(url, "expires"), query(url, "signature")));

            assertEquals(ErrorCode.ATTACHMENT_NOT_FOUND, error.getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Tên tệp path traversal dù được ký vẫn không ra ngoài thư mục lưu trữ")
        void signedTraversalName_isNotFound() throws Exception {
            LocalStorageService service = newService("http://x/attachments");
            Files.write(tempDir.getParent().resolve("outside-" + tempDir.getFileName() + ".txt"), new byte[]{1});
            String name = "../outside-" + tempDir.getFileName() + ".txt";
            String signed = SIGNER.signQuery(name);
            String expires = signed.substring("expires=".length(), signed.indexOf('&'));
            String signature = signed.substring(signed.indexOf("signature=") + "signature=".length());

            AppException error = assertThrows(AppException.class,
                    () -> service.loadForDownload(name, expires, signature));

            assertEquals(ErrorCode.ATTACHMENT_NOT_FOUND, error.getErrorCode());
            Files.deleteIfExists(tempDir.getParent().resolve("outside-" + tempDir.getFileName() + ".txt"));
        }
    }

    @Nested
    @DisplayName("Avatar folder storage and signed URLs")
    class AvatarStorage {

        @Test
        @DisplayName("[Happy Path] Lưu avatar vào thư mục avatars/, tạo link ký và xóa được")
        void storeAccessAndDeleteAvatar() throws Exception {
            LocalStorageService service = newService("http://localhost:9000/drmayday/attachments");
            MockMultipartFile file = new MockMultipartFile("file", "face.png", "image/png", new byte[]{7, 8, 9});

            StorageService.StoredFile stored = service.store(file, "avatars");

            assertTrue(stored.storagePath().startsWith("avatars/"));
            Path avatarFile = tempDir.resolve("avatars").resolve(Path.of(stored.storagePath()).getFileName());
            assertTrue(Files.isRegularFile(avatarFile));

            String signedUrl = service.accessUrl(stored.storagePath(), stored.url());
            assertTrue(signedUrl.startsWith("http://api.test/api/v1/files/avatars/"), signedUrl);

            String fileName = Path.of(stored.storagePath()).getFileName().toString();
            Path loaded = service.loadAvatarForDownload(fileName, query(signedUrl, "expires"), query(signedUrl, "signature"));
            assertArrayEquals(new byte[]{7, 8, 9}, Files.readAllBytes(loaded));

            // Attachment endpoint must reject an avatar signature
            AppException crossFolder = assertThrows(AppException.class,
                    () -> service.loadForDownload(fileName, query(signedUrl, "expires"), query(signedUrl, "signature")));
            assertEquals(ErrorCode.FILE_URL_SIGNATURE_INVALID, crossFolder.getErrorCode());

            service.delete(stored.storagePath());
            assertFalse(Files.exists(avatarFile));
        }

        @Test
        @DisplayName("[Unhappy Path] Thư mục lưu trữ không hợp lệ bị từ chối")
        void store_invalidFolder_throwsInvalidParameter() {
            LocalStorageService service = newService("http://localhost:9000/drmayday/attachments");
            MockMultipartFile file = new MockMultipartFile("file", "face.png", "image/png", new byte[]{1});

            AppException error = assertThrows(AppException.class, () -> service.store(file, "../evil"));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, error.getErrorCode());
        }
    }
}
