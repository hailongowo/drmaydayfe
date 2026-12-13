package com.example.drmayday.features.media;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full-stack tests for the STORAGE_PROVIDER=local fallback: MEDIA_CREATE_ATTACHMENT / MEDIA_GET_ATTACHMENTS return a
 * signed {@code file_url}, and MEDIA_DOWNLOAD_LOCAL_FILE serves it without a JWT. Runs against the real PostgreSQL
 * schema (rolled back by {@link Transactional}); files go to a JUnit temporary directory.
 */
@SpringBootTest(properties = {
        "app.storage.provider=local",
        "app.storage.local.public-base-url=http://api.test",
        "app.storage.local.signed-url-expiry-minutes=15"
})
@AutoConfigureMockMvc
@Transactional
class LocalStorageSignedUrlIntegrationTest {

    private static final String ATTACHMENTS = "/api/v1/attachments";
    private static final String DOWNLOAD_PREFIX = "http://api.test/api/v1/files/attachments/";
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 1, 2, 3};

    @TempDir
    static Path uploadDir;

    @DynamicPropertySource
    static void storageDirectory(DynamicPropertyRegistry registry) {
        registry.add("app.storage.upload-dir", () -> uploadDir.toString());
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JwtTokenProvider jwtTokenProvider;
    @Autowired private ObjectMapper objectMapper;

    private long recordId;
    private String bearer;

    @BeforeEach
    void setUp() {
        String phone = randomUnusedPhone();
        String username = "it-local-" + UUID.randomUUID().toString().substring(0, 8);
        long patientId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Bệnh nhân Lưu trữ local', ?) RETURNING ma_nguoi",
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
        return objectMapper.readTree(body).get("data");
    }

    private String listedFileUrl() throws Exception {
        String body = mockMvc.perform(get(ATTACHMENTS)
                        .param("record_id", String.valueOf(recordId))
                        .header("Authorization", bearer))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return objectMapper.readTree(body).get("data").get(0).get("file_url").asString();
    }

    /** Requests a signed URL the way a browser/<img> would: no Authorization header. */
    private org.springframework.test.web.servlet.ResultActions openWithoutJwt(String fileUrl) throws Exception {
        return mockMvc.perform(get(fileUrl.substring("http://api.test".length())));
    }

    private static void assertSigned(String fileUrl) {
        assertTrue(fileUrl.startsWith(DOWNLOAD_PREFIX), fileUrl);
        assertTrue(fileUrl.contains("?expires="), fileUrl);
        assertTrue(fileUrl.contains("&signature="), fileUrl);
    }

    // ------------------------------------------------------------------ tests

    @Nested
    @DisplayName("MEDIA_CREATE_ATTACHMENT / MEDIA_GET_ATTACHMENTS (local)")
    class SignedFileUrl {

        @Test
        @DisplayName("[Happy Path] file_url khi upload là link ký, mở không cần JWT được đúng tệp và content-type")
        void createdFileUrl_isDownloadableWithoutJwt() throws Exception {
            String fileUrl = upload().get("file_url").asString();
            assertSigned(fileUrl);

            MockHttpServletResponse response = openWithoutJwt(fileUrl)
                    .andExpect(status().isOk())
                    .andReturn().getResponse();

            assertEquals("image/png", response.getContentType());
            assertEquals("nosniff", response.getHeader("X-Content-Type-Options"));
            assertTrue(response.getHeader("Cache-Control").contains("no-store"));
            assertArrayEquals(PNG, response.getContentAsByteArray());
        }

        @Test
        @DisplayName("[Happy Path] file_url trong danh sách tệp mở được, tệp nằm trong thư mục upload-dir")
        void listedFileUrl_isDownloadable() throws Exception {
            JsonNode created = upload();
            String fileUrl = listedFileUrl();
            assertSigned(fileUrl);

            byte[] body = openWithoutJwt(fileUrl).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsByteArray();

            assertArrayEquals(PNG, body);
            String storagePath = jdbcTemplate.queryForObject(
                    "SELECT duong_dan_luu_tru FROM tepdinhkem WHERE ma_tep_dinh_kem = ?", String.class,
                    created.get("attachment_id").asLong());
            assertTrue(Files.isRegularFile(uploadDir.resolve(Path.of(storagePath).getFileName())));
        }
    }

    @Nested
    @DisplayName("MEDIA_DOWNLOAD_LOCAL_FILE")
    class DownloadLocalFile {

        @Test
        @DisplayName("[Unhappy Path] Bỏ chữ ký khỏi link → 403 FILE_URL_SIGNATURE_INVALID")
        void withoutSignature_isForbidden() throws Exception {
            String fileUrl = upload().get("file_url").asString();

            openWithoutJwt(fileUrl.substring(0, fileUrl.indexOf('?')))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"))
                    .andExpect(jsonPath("$.data").doesNotExist());
        }

        @Test
        @DisplayName("[Unhappy Path] Sửa chữ ký hoặc kéo dài expires → 403")
        void tamperedLink_isForbidden() throws Exception {
            String fileUrl = upload().get("file_url").asString();
            String expires = fileUrl.substring(fileUrl.indexOf("expires=") + 8, fileUrl.indexOf('&'));
            String extended = fileUrl.replace("expires=" + expires, "expires=" + (Long.parseLong(expires) + 86_400));

            openWithoutJwt(fileUrl + "x").andExpect(status().isForbidden());
            openWithoutJwt(extended).andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("[Unhappy Path] Dùng chữ ký của tệp này để tải tệp khác → 403")
        void signatureOfAnotherFile_isForbidden() throws Exception {
            String first = upload().get("file_url").asString();
            String second = upload().get("file_url").asString();
            String otherPath = second.substring(0, second.indexOf('?')) + first.substring(first.indexOf('?'));

            openWithoutJwt(otherPath).andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("[Alternate Path] Link còn hạn nhưng tệp đã bị xóa qua MEDIA_DELETE_ATTACHMENT → 404")
        void deletedAttachment_isNotFound() throws Exception {
            JsonNode created = upload();
            String fileUrl = created.get("file_url").asString();
            mockMvc.perform(delete(ATTACHMENTS + "/" + created.get("attachment_id").asLong())
                            .header("Authorization", bearer))
                    .andExpect(status().isOk());

            openWithoutJwt(fileUrl)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"))
                    .andExpect(jsonPath("$.data").doesNotExist());
        }
    }
}
