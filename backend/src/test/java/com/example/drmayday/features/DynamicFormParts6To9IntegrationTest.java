package com.example.drmayday.features;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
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
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end integration tests for dynamic form features (Parts 6–9) running against PostgreSQL,
 * Flyway migrations ({@code V1..V3}), and Hibernate {@code ddl-auto: validate}.
 */
@SpringBootTest(properties = {
        "app.storage.provider=local",
        "app.storage.local.public-base-url=http://api.test",
        "app.storage.local.signed-url-expiry-minutes=15"
})
@AutoConfigureMockMvc
@Transactional
class DynamicFormParts6To9IntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 1, 2, 3, 4};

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

    private long patientId;
    private long fixedRecordId;
    private long dynamicRecordId;
    private long answerId;
    private String templateCode;
    private String patientPhone;
    private String patientName;
    private String patientBearer;
    private String doctorBearer;
    private String nurseBearer;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        patientPhone = randomUnusedPhone();
        patientName = "Bệnh nhân Tích hợp " + suffix;

        patientId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, ngay_sinh, gioi_tinh, so_dien_thoai, dia_chi_tinh_tp) "
                        + "VALUES (?, ?, 'Nu', ?, 'Hà Nội') RETURNING ma_nguoi",
                Long.class, patientName, LocalDate.of(1993, 4, 15), patientPhone);
        jdbcTemplate.update(
                "INSERT INTO benhnhan (ma_benh_nhan, nghe_nghiep, dan_toc, bhyt_so_the) VALUES (?, 'Khac', 'Kinh', 'BHYT-IT-01')",
                patientId);
        long patientAccountId = insertAccount(patientId, "it-pat-" + suffix, patientPhone, "benh_nhan");
        patientBearer = "Bearer " + jwtTokenProvider.generateToken(
                patientAccountId, patientId, "it-pat-" + suffix, patientPhone, "benh_nhan");

        String doctorPhone = randomUnusedPhone();
        long doctorId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Bác sĩ Tích hợp', ?) RETURNING ma_nguoi",
                Long.class, doctorPhone);
        jdbcTemplate.update("WITH b AS (INSERT INTO chinhanh (ten_chi_nhanh, dia_chi) VALUES (?, 'Hà Nội') "
                + "RETURNING ma_chi_nhanh) INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) SELECT ?, ma_chi_nhanh FROM b",
                "Chi nhánh IT " + suffix, doctorId);
        long doctorAccountId = insertAccount(doctorId, "it-doc-" + suffix, doctorPhone, "bac_si");
        doctorBearer = "Bearer " + jwtTokenProvider.generateToken(
                doctorAccountId, doctorId, "it-doc-" + suffix, doctorPhone, "bac_si");

        String nursePhone = randomUnusedPhone();
        long nurseId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Điều dưỡng Tích hợp', ?) RETURNING ma_nguoi",
                Long.class, nursePhone);
        long nurseAccountId = insertAccount(nurseId, "it-nur-" + suffix, nursePhone, "dieu_duong");
        nurseBearer = "Bearer " + jwtTokenProvider.generateToken(
                nurseAccountId, nurseId, "it-nur-" + suffix, nursePhone, "dieu_duong");

        templateCode = "TMPL_IT_" + suffix;
        jdbcTemplate.update(
                "INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES (?, ?)",
                templateCode, "Mẫu khám tích hợp " + suffix);
        long sectionId = jdbcTemplate.queryForObject(
                "INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de, thu_tu) VALUES (?, 'Phần 1', 1) RETURNING ma_phan",
                Long.class, templateCode);
        String questionId = "Q_IT_" + suffix;
        jdbcTemplate.update(
                "INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, thu_tu) "
                        + "VALUES (?, ?, 'Ảnh tổn thương', 'image_upload', 1)",
                questionId, sectionId);

        fixedRecordId = jdbcTemplate.queryForObject(
                "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, thoi_diem_kham_lan_dau) "
                        + "VALUES (?, 'CAP', ?) RETURNING ma_ho_so",
                Long.class, patientId, OffsetDateTime.parse("2026-12-01T08:00:00Z"));
        jdbcTemplate.update("INSERT INTO benhanmaydaycap (ma_ho_so) VALUES (?)", fixedRecordId);

        dynamicRecordId = jdbcTemplate.queryForObject(
                "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, ma_mau_phieu, thoi_diem_kham_lan_dau) "
                        + "VALUES (?, 'MAN', ?, ?) RETURNING ma_ho_so",
                Long.class, patientId, templateCode, OffsetDateTime.parse("2026-12-02T09:00:00Z"));
        jdbcTemplate.update("INSERT INTO benhanmaydayman (ma_ho_so) VALUES (?)", dynamicRecordId);

        answerId = jdbcTemplate.queryForObject(
                "INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, noi_dung_tra_loi, gia_tri_tra_loi) "
                        + "VALUES (?, ?, 'Ghi chú', '{\"selected\":[\"A\"]}'::jsonb) RETURNING ma_cau_tra_loi",
                Long.class, dynamicRecordId, questionId);
    }

    private long insertAccount(long personId, String username, String phone, String roleName) {
        return jdbcTemplate.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'hash') "
                        + "RETURNING ma_tai_khoan",
                Long.class, personId, roleName, username);
    }

    private String randomUnusedPhone() {
        for (int attempt = 0; attempt < 30; attempt++) {
            String candidate = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
            Integer used = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM nguoi WHERE so_dien_thoai = ?", Integer.class, candidate);
            if (used == 0) {
                return candidate;
            }
        }
        throw new IllegalStateException("No unused phone number found");
    }

    private JsonNode uploadAttachment(long recId, String purpose) throws Exception {
        String body = mockMvc.perform(multipart("/api/v1/attachments")
                        .file(new MockMultipartFile("file", "answer-pic.png", "image/png", PNG))
                        .param("record_id", String.valueOf(recId))
                        .param("purpose_category", purpose)
                        .header("Authorization", patientBearer))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return objectMapper.readTree(body).get("data");
    }

    @Nested
    @DisplayName("Part 6 - Fixed record awareness of dynamic templates")
    class Part6MedicalRecordIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Danh sách và chi tiết hồ sơ trả template_id đúng cho cả hồ sơ cố định và form động")
        void listAndDetail_returnTemplateIdCorrectly() throws Exception {
            mockMvc.perform(get("/api/v1/medical-records/" + fixedRecordId)
                            .header("Authorization", doctorBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.template_id").value(nullValue()));

            mockMvc.perform(get("/api/v1/medical-records/" + dynamicRecordId)
                            .header("Authorization", doctorBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.template_id").value(templateCode));

            mockMvc.perform(get("/api/v1/medical-records")
                            .param("patient_id", String.valueOf(patientId))
                            .header("Authorization", doctorBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content.length()").value(2));
        }

        @Test
        @DisplayName("[Happy Path] Xóa hồ sơ form động xóa luôn câu trả lời liên quan trong cautraloi")
        void deleteMedicalRecord_removesDynamicFormAnswers() throws Exception {
            Integer before = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM cautraloi WHERE ma_ho_so = ?", Integer.class, dynamicRecordId);
            assertEquals(1, before);

            mockMvc.perform(delete("/api/v1/medical-records/" + dynamicRecordId)
                            .header("Authorization", doctorBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));

            Integer afterAnswers = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM cautraloi WHERE ma_ho_so = ?", Integer.class, dynamicRecordId);
            Integer afterRecords = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM hosobenhan WHERE ma_ho_so = ?", Integer.class, dynamicRecordId);
            assertEquals(0, afterAnswers);
            assertEquals(0, afterRecords);
        }
    }

    @Nested
    @DisplayName("Part 7 - Answer images")
    class Part7AnswerImageIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Gắn ảnh answer_image vào câu trả lời, chặn gắn trùng 409, gỡ liên kết giữ nguyên tệp")
        void linkDuplicateCheckAndUnlinkAnswerImage() throws Exception {
            long attachmentId = uploadAttachment(dynamicRecordId, "answer_image").get("attachment_id").asLong();

            String payload = "{\"answer_id\":" + answerId + ",\"attachment_id\":" + attachmentId + ",\"option_value\":\"YES\"}";
            String createBody = mockMvc.perform(post("/api/v1/answer-images")
                            .header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.answer_id").value(answerId))
                    .andExpect(jsonPath("$.data.attachment_id").value(attachmentId))
                    .andExpect(jsonPath("$.data.option_value").value("YES"))
                    .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

            long answerImageId = objectMapper.readTree(createBody).get("data").get("answer_image_id").asLong();
            assertTrue(objectMapper.readTree(createBody).get("data").get("file_url").asString().contains("/api/v1/files/attachments/"));

            String listBody = mockMvc.perform(get("/api/v1/answer-images/" + answerId)
                            .header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.length()").value(1))
                    .andExpect(jsonPath("$.data[0].id").value(answerImageId))
                    .andExpect(jsonPath("$.data[0].option_value").value("YES"))
                    .andExpect(jsonPath("$.data[0].attachment.attachment_id").value(attachmentId))
                    .andExpect(jsonPath("$.data[0].attachment.file_name").value("answer-pic.png"))
                    .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
            String listedFileUrl = objectMapper.readTree(listBody)
                    .get("data").get(0).get("attachment").get("file_url").asString();
            assertTrue(listedFileUrl.startsWith("http://api.test/api/v1/files/attachments/"), listedFileUrl);

            MockHttpServletResponse downloadedAttachment = mockMvc.perform(
                            get(listedFileUrl.substring("http://api.test".length())))
                    .andExpect(status().isOk())
                    .andReturn().getResponse();
            assertArrayEquals(PNG, downloadedAttachment.getContentAsByteArray());

            mockMvc.perform(get("/api/v1/answer-images/999999999")
                            .header("Authorization", patientBearer))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));

            mockMvc.perform(post("/api/v1/answer-images")
                            .header("Authorization", patientBearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"));

            mockMvc.perform(delete("/api/v1/answer-images/" + answerImageId)
                            .header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));

            mockMvc.perform(get("/api/v1/answer-images/" + answerId)
                            .header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.length()").value(0));

            Integer attachmentCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM tepdinhkem WHERE ma_tep_dinh_kem = ?", Integer.class, attachmentId);
            assertEquals(1, attachmentCount);
            String storagePath = jdbcTemplate.queryForObject(
                    "SELECT duong_dan_luu_tru FROM tepdinhkem WHERE ma_tep_dinh_kem = ?", String.class, attachmentId);
            assertTrue(Files.isRegularFile(uploadDir.resolve(Path.of(storagePath).getFileName())));
        }
    }

    @Nested
    @DisplayName("Part 8 - Person avatar")
    class Part8AvatarIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Upload, thay thế, tải qua signed URL không cần JWT và xóa avatar")
        void uploadReplaceDownloadAndDeleteAvatar() throws Exception {
            String firstBody = mockMvc.perform(multipart(HttpMethod.PUT, "/api/v1/profile/avatar")
                            .file(new MockMultipartFile("file", "avatar1.png", "image/png", PNG))
                            .header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
            String firstUrl = objectMapper.readTree(firstBody).get("data").get("avatar_url").asString();
            assertTrue(firstUrl.startsWith("http://api.test/api/v1/files/avatars/"), firstUrl);

            String firstPath = jdbcTemplate.queryForObject(
                    "SELECT duong_dan_anh_dai_dien FROM nguoi WHERE ma_nguoi = ?", String.class, patientId);
            assertTrue(firstPath.startsWith("avatars/"));
            Path firstFileOnDisk = uploadDir.resolve("avatars").resolve(Path.of(firstPath).getFileName());
            assertTrue(Files.isRegularFile(firstFileOnDisk));

            MockHttpServletResponse downloadRes = mockMvc.perform(
                            get(firstUrl.substring("http://api.test".length())))
                    .andExpect(status().isOk())
                    .andReturn().getResponse();
            assertArrayEquals(PNG, downloadRes.getContentAsByteArray());

            mockMvc.perform(get("/api/v1/profile/person").header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.avatar_url").value(org.hamcrest.Matchers.startsWith("http://api.test/api/v1/files/avatars/")));

            mockMvc.perform(multipart(HttpMethod.PUT, "/api/v1/profile/avatar")
                            .file(new MockMultipartFile("file", "avatar2.png", "image/png", PNG))
                            .header("Authorization", patientBearer))
                    .andExpect(status().isOk());
            assertFalse(Files.exists(firstFileOnDisk));

            String secondPath = jdbcTemplate.queryForObject(
                    "SELECT duong_dan_anh_dai_dien FROM nguoi WHERE ma_nguoi = ?", String.class, patientId);
            Path secondFileOnDisk = uploadDir.resolve("avatars").resolve(Path.of(secondPath).getFileName());
            assertTrue(Files.isRegularFile(secondFileOnDisk));

            mockMvc.perform(delete("/api/v1/profile/avatar").header("Authorization", patientBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));
            assertFalse(Files.exists(secondFileOnDisk));
            assertNull(jdbcTemplate.queryForObject(
                    "SELECT duong_dan_anh_dai_dien FROM nguoi WHERE ma_nguoi = ?", String.class, patientId));
        }

        @Test
        @DisplayName("[Unhappy Path] Upload avatar không phải định dạng ảnh bị chặn 415")
        void uploadAvatar_nonImage_returns415() throws Exception {
            mockMvc.perform(multipart(HttpMethod.PUT, "/api/v1/profile/avatar")
                            .file(new MockMultipartFile("file", "doc.pdf", "application/pdf", new byte[]{1, 2}))
                            .header("Authorization", patientBearer))
                    .andExpect(status().isUnsupportedMediaType())
                    .andExpect(jsonPath("$.code").value("1010"));
        }
    }

    @Nested
    @DisplayName("Part 9 - Doctor & nurse patient lookup")
    class Part9DoctorPatientIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Bác sĩ và điều dưỡng tra cứu được bệnh nhân; bệnh nhân bị chặn 403")
        void searchAndGetPatientDetail_enforcesRolesAndOmitsAccountData() throws Exception {
            mockMvc.perform(get("/api/v1/doctor/patients/search")
                            .param("q", patientPhone)
                            .header("Authorization", nurseBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.items[0].patient_id").value(patientId))
                    .andExpect(jsonPath("$.data.items[0].full_name").value(patientName))
                    .andExpect(jsonPath("$.data.items[0].year_of_birth").value(1993));

            mockMvc.perform(get("/api/v1/doctor/patients/" + patientId)
                            .header("Authorization", doctorBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.patient_id").value(patientId))
                    .andExpect(jsonPath("$.data.date_of_birth").value("1993-04-15"))
                    .andExpect(jsonPath("$.data.health_insurance_number").value("BHYT-IT-01"))
                    .andExpect(jsonPath("$.data.current_record.first_examination_at").value("2026-12-02T09:00:00Z"))
                    .andExpect(jsonPath("$.data.username").doesNotExist());

            mockMvc.perform(get("/api/v1/doctor/patients/search")
                            .param("q", patientPhone)
                            .header("Authorization", patientBearer))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("1003"));
        }
    }
}
