package com.example.drmayday.features.auth;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full-stack tests for AUTH_REGISTER_PATIENT and AUTH_REFRESH_TOKEN against the real PostgreSQL schema and Redis.
 * Database rows are rolled back by {@link Transactional}; Redis keys created here are removed in {@link #cleanUpRedis()}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AuthRegistrationAndRefreshTokenIntegrationTest {

    private static final String AUTH = "/api/v1/auth";
    private static final String PASSWORD = "Secret123";
    private static final String REFRESH_KEY_PREFIX = "auth:refresh-token:";

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private StringRedisTemplate redisTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private EntityManager entityManager;

    /** Raw refresh tokens and account IDs seen by a test, so their Redis keys can be removed afterwards. */
    private final List<String> issuedRefreshTokens = new ArrayList<>();
    private final List<Long> accountIds = new ArrayList<>();

    private String username;
    private String phone;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        username = "it-auth-" + suffix;
        phone = randomUnusedPhone();
    }

    @AfterEach
    void cleanUpRedis() {
        for (String token : issuedRefreshTokens) {
            redisTemplate.delete(REFRESH_KEY_PREFIX + sha256(token));
        }
        for (Long accountId : accountIds) {
            redisTemplate.delete("jwt:user-version:" + accountId);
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

    private String registerBody(String user, String phoneNumber) {
        return """
                {"full_name":"Bệnh nhân Tích hợp","phone_number":"%s","username":"%s",
                 "password":"%s","confirm_password":"%s",
                 "date_of_birth":"1990-01-02","gender":"Nu","province_city":"Hà Nội",
                 "role_id":1,"role_name":"admin"}
                """.formatted(phoneNumber, user, PASSWORD, PASSWORD);
    }

    private JsonNode register() throws Exception {
        JsonNode data = json(mockMvc.perform(post(AUTH + "/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerBody(username, phone)))
                .andExpect(status().isCreated()))
                .get("data");
        accountIds.add(data.get("user_id").asLong());
        return data;
    }

    private JsonNode login(String identifier) throws Exception {
        JsonNode data = json(mockMvc.perform(post(AUTH + "/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"login_identifier\":\"%s\",\"password\":\"%s\"}".formatted(identifier, PASSWORD)))
                .andExpect(status().isOk()))
                .get("data");
        issuedRefreshTokens.add(data.get("refresh_token").asString());
        return data;
    }

    private ResultActions refresh(String refreshToken) throws Exception {
        return mockMvc.perform(post(AUTH + "/refresh-token")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"refresh_token\":\"%s\"}".formatted(refreshToken)));
    }

    private JsonNode refreshOk(String refreshToken) throws Exception {
        JsonNode data = json(refresh(refreshToken).andExpect(status().isOk())).get("data");
        issuedRefreshTokens.add(data.get("refresh_token").asString());
        return data;
    }

    private void expectRefreshRejected(String refreshToken) throws Exception {
        refresh(refreshToken)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("1008"))
                .andExpect(jsonPath("$.data").doesNotExist());
    }

    private JsonNode json(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    // ------------------------------------------------------------------ AUTH_REGISTER_PATIENT

    @Nested
    @DisplayName("AUTH_REGISTER_PATIENT")
    class RegisterPatientIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Đăng ký tạo đủ nguoi + benhnhan + taikhoan với vai trò benh_nhan dù client gửi role admin")
        void register_createsPersonPatientAndPatientAccount() throws Exception {
            JsonNode data = register();

            long personId = data.get("person_id").asLong();
            long userId = data.get("user_id").asLong();
            assertEquals("benh_nhan", data.get("role_name").asString());
            assertTrue(data.get("is_active").asBoolean());
            assertTrue(data.get("access_token") == null || data.get("access_token").isNull());

            Map<String, Object> person = jdbcTemplate.queryForMap(
                    "SELECT ho_ten, so_dien_thoai, ngay_sinh, gioi_tinh FROM nguoi WHERE ma_nguoi = ?", personId);
            assertEquals("Bệnh nhân Tích hợp", person.get("ho_ten"));
            assertEquals(phone, person.get("so_dien_thoai"));
            assertEquals("1990-01-02", person.get("ngay_sinh").toString());
            assertEquals("Nu", person.get("gioi_tinh"));

            assertEquals(1, jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM benhnhan WHERE ma_benh_nhan = ?", Integer.class, personId));

            Map<String, Object> account = jdbcTemplate.queryForMap("""
                    SELECT tk.ma_nguoi, tk.ten_dang_nhap, tk.mat_khau_ma_hoa, tk.trang_thai_hoat_dong, vt.ten_vai_tro
                    FROM taikhoan tk JOIN vaitro vt ON vt.ma_vai_tro = tk.ma_vai_tro
                    WHERE tk.ma_tai_khoan = ?
                    """, userId);
            assertEquals(personId, ((Number) account.get("ma_nguoi")).longValue());
            assertEquals(username, account.get("ten_dang_nhap"));
            assertEquals("benh_nhan", account.get("ten_vai_tro"));
            assertEquals(Boolean.TRUE, account.get("trang_thai_hoat_dong"));
            String hash = (String) account.get("mat_khau_ma_hoa");
            assertNotEquals(PASSWORD, hash);
            assertTrue(hash.startsWith("$2"), "password must be stored as a BCrypt hash");
        }

        @Test
        @DisplayName("[Happy Path] Tài khoản vừa đăng ký đăng nhập được bằng username và số điện thoại; phiên sau đá phiên trước")
        void register_thenLoginWithUsernameAndPhone() throws Exception {
            JsonNode registered = register();

            JsonNode byUsername = login(username);
            assertEquals(registered.get("user_id").asLong(), byUsername.get("user").get("user_id").asLong());
            // The first session works before a second login replaces it.
            mockMvc.perform(get("/api/v1/profile/patient")
                            .header("Authorization", "Bearer " + byUsername.get("access_token").asString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.person_id").value(registered.get("person_id").asLong()));

            JsonNode byPhone = login(phone);
            assertEquals("benh_nhan", byPhone.get("user").get("role_name").asString());
            // Single-device login: the second login works while the first access token is immediately rejected.
            mockMvc.perform(get("/api/v1/profile/patient")
                            .header("Authorization", "Bearer " + byPhone.get("access_token").asString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.person_id").value(registered.get("person_id").asLong()));
            mockMvc.perform(get("/api/v1/profile/patient")
                            .header("Authorization", "Bearer " + byUsername.get("access_token").asString()))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("1002"));
        }

        @Test
        @DisplayName("[Unhappy Path] Username trùng (khác hoa thường) → 409, không tạo thêm người")
        void register_duplicateUsername_returnsConflict() throws Exception {
            register();
            Integer personsBefore = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM nguoi", Integer.class);

            mockMvc.perform(post(AUTH + "/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody(username.toUpperCase(), randomUnusedPhone())))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"))
                    .andExpect(jsonPath("$.data").doesNotExist());

            assertEquals(personsBefore, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM nguoi", Integer.class));
        }

        @Test
        @DisplayName("[Unhappy Path] Số điện thoại đã có tài khoản → 409")
        void register_phoneAlreadyHasAccount_returnsConflict() throws Exception {
            register();

            mockMvc.perform(post(AUTH + "/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody(username + "-2", phone)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("1005"))
                    .andExpect(jsonPath("$.data").doesNotExist());
        }

        @Test
        @DisplayName("[Unhappy Path] Mật khẩu xác nhận không khớp → 400, không ghi DB")
        void register_passwordMismatch_returnsBadRequest() throws Exception {
            mockMvc.perform(post(AUTH + "/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"full_name":"A","phone_number":"%s","username":"%s",
                                     "password":"Secret123","confirm_password":"Secret999"}
                                    """.formatted(phone, username)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));

            assertEquals(0, jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM taikhoan WHERE lower(ten_dang_nhap) = lower(?)", Integer.class, username));
        }
    }

    // ------------------------------------------------------------------ AUTH_REFRESH_TOKEN

    @Nested
    @DisplayName("AUTH_REFRESH_TOKEN")
    class RefreshTokenIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Login trả refresh token; Redis chỉ lưu hash kèm TTL; refresh cấp access token mới dùng được")
        void login_storesHashedRefreshTokenInRedis_andRefreshIssuesUsableAccessToken() throws Exception {
            JsonNode registered = register();
            JsonNode loginData = login(username);
            String refreshToken = loginData.get("refresh_token").asString();
            long userId = registered.get("user_id").asLong();

            String key = REFRESH_KEY_PREFIX + sha256(refreshToken);
            String stored = redisTemplate.opsForValue().get(key);
            assertNotNull(stored, "refresh token must be stored in Redis");
            assertTrue(stored.startsWith(userId + ":"));
            Long ttl = redisTemplate.getExpire(key);
            assertTrue(ttl != null && ttl > 0 && ttl <= loginData.get("refresh_expires_in").asLong());
            assertFalse(redisTemplate.hasKey(REFRESH_KEY_PREFIX + refreshToken), "raw token must never be a key");

            JsonNode refreshed = refreshOk(refreshToken);

            assertNotEquals(refreshToken, refreshed.get("refresh_token").asString());
            assertEquals(userId, refreshed.get("user").get("user_id").asLong());
            assertNull(redisTemplate.opsForValue().get(key), "used refresh token must be deleted");
            mockMvc.perform(get("/api/v1/profile/person")
                            .header("Authorization", "Bearer " + refreshed.get("access_token").asString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.person_id").value(registered.get("person_id").asLong()));
        }

        @Test
        @DisplayName("[Unhappy Path] Refresh token đã dùng (xoay vòng) không dùng lại được; token mới vẫn dùng được")
        void refreshToken_isSingleUse() throws Exception {
            register();
            String first = login(username).get("refresh_token").asString();
            String second = refreshOk(first).get("refresh_token").asString();

            expectRefreshRejected(first);
            refreshOk(second);
        }

        @Test
        @DisplayName("[Unhappy Path] Refresh token không tồn tại → 401")
        void refreshToken_unknownToken_rejected() throws Exception {
            expectRefreshRejected("not-a-real-refresh-token");
        }

        @Test
        @DisplayName("[Alternate Path] Logout kèm refresh_token thu hồi luôn refresh token")
        void logoutWithRefreshToken_revokesIt() throws Exception {
            register();
            JsonNode loginData = login(username);
            String refreshToken = loginData.get("refresh_token").asString();

            mockMvc.perform(post(AUTH + "/logout")
                            .header("Authorization", "Bearer " + loginData.get("access_token").asString())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"refresh_token\":\"%s\"}".formatted(refreshToken)))
                    .andExpect(status().isOk());

            expectRefreshRejected(refreshToken);
        }

        @Test
        @DisplayName("[Alternate Path] Logout không kèm refresh_token thì refresh token vẫn còn hiệu lực")
        void logoutWithoutRefreshToken_keepsIt() throws Exception {
            register();
            JsonNode loginData = login(username);

            mockMvc.perform(post(AUTH + "/logout")
                            .header("Authorization", "Bearer " + loginData.get("access_token").asString()))
                    .andExpect(status().isOk());

            refreshOk(loginData.get("refresh_token").asString());
        }

        @Test
        @DisplayName("[Unhappy Path] Đổi mật khẩu thu hồi mọi refresh token phát hành trước đó")
        void changePassword_revokesEarlierRefreshTokens() throws Exception {
            register();
            JsonNode loginData = login(username);
            String refreshToken = loginData.get("refresh_token").asString();

            mockMvc.perform(put(AUTH + "/change-password")
                            .header("Authorization", "Bearer " + loginData.get("access_token").asString())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"current_password":"%s","new_password":"NewSecret456","confirm_password":"NewSecret456"}
                                    """.formatted(PASSWORD)))
                    .andExpect(status().isOk());

            expectRefreshRejected(refreshToken);
        }

        @Test
        @DisplayName("[Unhappy Path] Tài khoản bị vô hiệu hóa không refresh được")
        void deactivatedAccount_cannotRefresh() throws Exception {
            JsonNode registered = register();
            String refreshToken = login(username).get("refresh_token").asString();

            entityManager.flush();
            jdbcTemplate.update("UPDATE taikhoan SET trang_thai_hoat_dong = FALSE WHERE ma_tai_khoan = ?",
                    registered.get("user_id").asLong());
            entityManager.clear(); // drop the cached account so the service sees the change

            expectRefreshRejected(refreshToken);
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu refresh_token → 400")
        void refreshToken_missing_returnsBadRequest() throws Exception {
            mockMvc.perform(post(AUTH + "/refresh-token")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"));
        }
    }

    // ------------------------------------------------------------------ AUTH_SINGLE_DEVICE_LOGIN

    @Nested
    @DisplayName("AUTH_SINGLE_DEVICE_LOGIN")
    class SingleDeviceLoginIntegrationTests {

        @Test
        @DisplayName("[Happy Path] Đăng nhập trên thiết bị thứ hai vô hiệu hóa access token và refresh token của thiết bị đầu")
        void secondLogin_invalidatesFirstDeviceTokens() throws Exception {
            register();
            JsonNode first = login(username);
            JsonNode second = login(phone);

            mockMvc.perform(get("/api/v1/profile/person")
                            .header("Authorization", "Bearer " + first.get("access_token").asString()))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("1002"))
                    .andExpect(jsonPath("$.message").value(
                            "Phiên đăng nhập đã hết hiệu lực do tài khoản được đăng nhập trên thiết bị khác hoặc mật khẩu đã thay đổi"));

            expectRefreshRejected(first.get("refresh_token").asString());

            mockMvc.perform(get("/api/v1/profile/person")
                            .header("Authorization", "Bearer " + second.get("access_token").asString()))
                    .andExpect(status().isOk());
            JsonNode refreshed = refreshOk(second.get("refresh_token").asString());
            mockMvc.perform(get("/api/v1/profile/person")
                            .header("Authorization", "Bearer " + second.get("access_token").asString()))
                    .andExpect(status().isOk());
            mockMvc.perform(get("/api/v1/profile/person")
                            .header("Authorization", "Bearer " + refreshed.get("access_token").asString()))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("[Unhappy Path] Đăng nhập sai mật khẩu trên thiết bị thứ hai không làm mất phiên thiết bị đầu")
        void failedSecondLogin_keepsFirstDeviceSession() throws Exception {
            register();
            JsonNode first = login(username);

            mockMvc.perform(post(AUTH + "/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"login_identifier\":\"%s\",\"password\":\"WrongPass999\"}".formatted(phone)))
                    .andExpect(status().isUnauthorized());

            mockMvc.perform(get("/api/v1/profile/person")
                            .header("Authorization", "Bearer " + first.get("access_token").asString()))
                    .andExpect(status().isOk());
        }
    }
}
