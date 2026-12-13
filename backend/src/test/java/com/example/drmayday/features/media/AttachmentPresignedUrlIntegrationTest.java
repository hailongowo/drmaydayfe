package com.example.drmayday.features.media;

import com.example.drmayday.features.security.JwtTokenProvider;
import io.minio.MinioClient;
import io.minio.RemoveObjectArgs;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full-stack tests for presigned {@code file_url} in MEDIA_CREATE_ATTACHMENT and MEDIA_GET_ATTACHMENTS with
 * STORAGE_PROVIDER=minio, against the real PostgreSQL schema and the docker-compose MinIO on localhost:9000.
 * Database rows are rolled back by {@link Transactional}; uploaded objects are removed in {@link #removeUploadedObjects()}.
 */
@SpringBootTest(properties = {
        "app.storage.provider=minio",
        // Internal endpoint differs from the public one on purpose (like http://minio:9000 inside Docker):
        // the URL handed to clients must be signed for the public host.
        "app.storage.minio.endpoint=http://127.0.0.1:9000",
        "app.storage.minio.public-endpoint=http://localhost:9000",
        "app.storage.minio.access-key=minioadmin",
        "app.storage.minio.secret-key=minioadmin",
        "app.storage.minio.bucket=drmayday",
        "app.storage.minio.public-url-prefix=http://localhost:9000/drmayday",
        "app.storage.minio.presigned-url-expiry-minutes=15"
})
@AutoConfigureMockMvc
@Transactional
class AttachmentPresignedUrlIntegrationTest {

    private static final String ATTACHMENTS = "/api/v1/attachments";
    private static final String BUCKET = "drmayday";
    private static final String PUBLIC_PREFIX = "http://localhost:9000/drmayday/attachments/";
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 9, 8, 7, 6, 5};

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JwtTokenProvider jwtTokenProvider;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private MinioClient minioClient;

    private final HttpClient http = HttpClient.newHttpClient();
    private final List<String> uploadedObjects = new ArrayList<>();

    private long recordId;
    private String bearer;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String phone = randomUnusedPhone();
        String username = "it-media-" + suffix;
        long patientId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Bệnh nhân Tệp đính kèm', ?) RETURNING ma_nguoi",
                Long.class, phone);
        jdbcTemplate.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", patientId);
        recordId = jdbcTemplate.queryForObject(
                "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an) VALUES (?, 'CAP') RETURNING ma_ho_so",
                Long.class, patientId);
        long accountId = jdbcTemplate.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = 'benh_nhan'), ?, 'x') "
                        + "RETURNING ma_tai_khoan",
                Long.class, patientId, username);
        bearer = "Bearer " + jwtTokenProvider.generateToken(accountId, patientId, username, phone, "benh_nhan");
    }

    @AfterEach
    void removeUploadedObjects() throws Exception {
        for (String object : uploadedObjects) {
            minioClient.removeObject(RemoveObjectArgs.builder().bucket(BUCKET).object(object).build());
        }
    }

    // ------------------------------------------------------------------ helpers

    private String randomUnusedPhone() {
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
            Integer used = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM nguoi WHERE so_dien_thoai = ?", Integer.class, candidate);
            if (used == 0) {
                return candidate;
            }
        }
        throw new IllegalStateException("No unused phone number found for the test");
    }

    private JsonNode upload() throws Exception {
        String body = mockMvc.perform(multipart(ATTACHMENTS)
                        .file(new MockMultipartFile("file", "ton-thuong.png", "image/png", PNG))
                        .param("record_id", String.valueOf(recordId))
                        .header("Authorization", bearer))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode data = objectMapper.readTree(body).get("data");
        uploadedObjects.add(storedColumn("duong_dan_luu_tru", data.get("attachment_id").asLong()));
        return data;
    }

    private JsonNode listAttachments() throws Exception {
        String body = mockMvc.perform(get(ATTACHMENTS)
                        .param("record_id", String.valueOf(recordId))
                        .header("Authorization", bearer))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return objectMapper.readTree(body).get("data");
    }

    private String storedColumn(String column, long attachmentId) {
        return jdbcTemplate.queryForObject(
                "SELECT " + column + " FROM tepdinhkem WHERE ma_tep_dinh_kem = ?", String.class, attachmentId);
    }

    private HttpResponse<byte[]> download(String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    }

    private static void assertPresigned(String fileUrl) {
        assertTrue(fileUrl.startsWith(PUBLIC_PREFIX), "signed for the public host: " + fileUrl);
        assertTrue(fileUrl.contains("X-Amz-Algorithm=AWS4-HMAC-SHA256"), fileUrl);
        assertTrue(fileUrl.contains("X-Amz-Expires=900"), "15-minute expiry: " + fileUrl);
        assertTrue(fileUrl.contains("X-Amz-Signature="), fileUrl);
    }

    // ------------------------------------------------------------------ tests

    @Nested
    @DisplayName("MEDIA_CREATE_ATTACHMENT")
    class CreateAttachment {

        @Test
        @DisplayName("[Happy Path] file_url là presigned URL mở được ngay (200, đúng nội dung); DB vẫn lưu URL gốc không ký")
        void fileUrl_isPresignedAndDownloadable() throws Exception {
            JsonNode data = upload();
            String fileUrl = data.get("file_url").asString();

            assertPresigned(fileUrl);
            HttpResponse<byte[]> response = download(fileUrl);
            assertEquals(200, response.statusCode());
            assertEquals("image/png", response.headers().firstValue("Content-Type").orElse(null));
            assertArrayEquals(PNG, response.body());

            String storedUrl = storedColumn("duong_dan_url", data.get("attachment_id").asLong());
            assertTrue(storedUrl.startsWith(PUBLIC_PREFIX));
            assertFalse(storedUrl.contains("?"), "the signature must not be persisted: " + storedUrl);
        }
    }

    @Nested
    @DisplayName("MEDIA_GET_ATTACHMENTS")
    class GetAttachments {

        @Test
        @DisplayName("[Happy Path] Mỗi lần lấy danh sách trả presigned URL mới, tải được đúng tệp đã upload")
        void listedFileUrl_isFreshlySignedAndDownloadable() throws Exception {
            upload();

            JsonNode items = listAttachments();
            assertEquals(1, items.size());
            String fileUrl = items.get(0).get("file_url").asString();

            assertPresigned(fileUrl);
            HttpResponse<byte[]> response = download(fileUrl);
            assertEquals(200, response.statusCode());
            assertArrayEquals(PNG, response.body());
        }

        @Test
        @DisplayName("[Alternate Path] URL gốc không ký lưu trong DB vẫn bị MinIO từ chối (403) vì bucket private")
        void storedUnsignedUrl_isForbidden() throws Exception {
            JsonNode data = upload();
            String storedUrl = storedColumn("duong_dan_url", data.get("attachment_id").asLong());

            assertEquals(403, download(storedUrl).statusCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Sửa chữ ký trong presigned URL → MinIO trả 403")
        void tamperedSignature_isForbidden() throws Exception {
            upload();
            String fileUrl = listAttachments().get(0).get("file_url").asString();
            int signatureStart = fileUrl.indexOf("X-Amz-Signature=") + "X-Amz-Signature=".length();
            char first = fileUrl.charAt(signatureStart);
            String tampered = fileUrl.substring(0, signatureStart) + (first == '0' ? '1' : '0')
                    + fileUrl.substring(signatureStart + 1);

            assertEquals(403, download(tampered).statusCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Dùng presigned URL của tệp này để đọc tệp khác → MinIO trả 403")
        void presignedUrlForOtherObject_isForbidden() throws Exception {
            upload();
            String fileUrl = listAttachments().get(0).get("file_url").asString();
            String otherObject = fileUrl.replace("/attachments/", "/attachments/other-");

            assertEquals(403, download(otherObject).statusCode());
        }
    }
}
