package com.example.drmayday.features.notification;

import com.example.drmayday.features.admin.config.DatabaseSeeder;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Tags;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * Notification inbox and FCM tokens from HTTP to PostgreSQL. Each test registers its own users (new inboxes
 * start empty) and removes the notification and token rows it created.
 */
@SpringBootTest
@AutoConfigureMockMvc
class NotificationApiIntegrationTest {

    private static final String BASE = "/api/v1/notifications";
    private static final String PASSWORD = "Passw0rd!123";

    @Autowired MockMvc mockMvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper objectMapper;
    @Autowired DatabaseSeeder databaseSeeder;

    private final List<Long> accountIds = new ArrayList<>();
    private final List<String> tokens = new ArrayList<>();

    private long accountA;
    private long accountB;
    private String bearerA;
    private String bearerB;

    @BeforeEach
    void users() throws Exception {
        String[] a = newUser();
        String[] b = newUser();
        accountA = Long.parseLong(a[0]);
        bearerA = "Bearer " + a[1];
        accountB = Long.parseLong(b[0]);
        bearerB = "Bearer " + b[1];
    }

    @AfterEach
    void cleanUp() {
        for (String token : tokens) {
            jdbc.update("DELETE FROM tokenthietbi WHERE fcm_token = ?", token);
        }
        for (Long id : accountIds) {
            jdbc.update("DELETE FROM thongbao WHERE ma_tai_khoan = ?", id);
            jdbc.update("DELETE FROM tokenthietbi WHERE ma_tai_khoan = ?", id);
        }
    }

    private String[] newUser() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String phone = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
        String username = "it-notif-" + suffix;
        JsonNode reg = body(mockMvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"full_name":"Người dùng Thông báo","phone_number":"%s","username":"%s",
                         "password":"%s","confirm_password":"%s","date_of_birth":"1990-01-02",
                         "gender":"Nu","province_city":"Hà Nội"}
                        """.formatted(phone, username, PASSWORD, PASSWORD))).andReturn());
        long id = reg.get("data").get("user_id").asLong();
        accountIds.add(id);
        JsonNode login = body(mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"login_identifier\":\"%s\",\"password\":\"%s\"}".formatted(username, PASSWORD))).andReturn());
        return new String[]{String.valueOf(id), login.get("data").get("access_token").asString()};
    }

    private JsonNode body(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private long insertNotification(long account, String title, OffsetDateTime createdAt) {
        return jdbc.queryForObject("INSERT INTO thongbao (ma_tai_khoan, tieu_de, noi_dung, thoi_diem_tao, thoi_diem_cap_nhat) "
                + "VALUES (?, ?, 'nd', ?, ?) RETURNING ma_thong_bao", Long.class, account, title, createdAt, createdAt);
    }

    private MvcResult sendToken(String bearer, String token, String deviceType) throws Exception {
        tokens.add(token);
        return mockMvc.perform(post(BASE + "/token").header("Authorization", bearer)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fcm_token\":\"%s\",\"device_type\":\"%s\"}".formatted(token, deviceType))).andReturn();
    }

    private static <T> List<T> runTogether(List<Callable<T>> jobs) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(jobs.size());
        try {
            List<Future<T>> futures = pool.invokeAll(jobs);
            List<T> out = new ArrayList<>();
            for (Future<T> f : futures) {
                out.add(f.get());
            }
            return out;
        } finally {
            pool.shutdown();
        }
    }

    @Nested
    @DisplayName("Xác thực")
    class Auth {
        @Test
        @Tag("AC-9")
        @DisplayName("[Unhappy Path] Không có bearer token trả 401 cho cả bốn API")
        void noToken_returns401() throws Exception {
            assertEquals(401, mockMvc.perform(get(BASE)).andReturn().getResponse().getStatus());
            assertEquals(401, mockMvc.perform(post(BASE + "/token").contentType(MediaType.APPLICATION_JSON)
                    .content("{}")).andReturn().getResponse().getStatus());
            assertEquals(401, mockMvc.perform(put(BASE + "/1/read")).andReturn().getResponse().getStatus());
            assertEquals(401, mockMvc.perform(delete(BASE + "/1")).andReturn().getResponse().getStatus());
        }

        @Test
        @Tag("AC-9")
        @DisplayName("[Happy Path] Tài khoản admin dùng được cả bốn API")
        void adminCanUseAllEndpoints() throws Exception {
            JsonNode login = body(mockMvc.perform(post("/api/v1/auth/login")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"login_identifier\":\"0900000001\",\"password\":\"Admin@123\"}"))
                    .andReturn());
            String bearer = "Bearer " + login.get("data").get("access_token").asString();
            String token = "admin-tok-" + UUID.randomUUID();

            assertEquals(201, sendToken(bearer, token, "web").getResponse().getStatus());
            assertEquals(200, mockMvc.perform(get(BASE).header("Authorization", bearer))
                    .andReturn().getResponse().getStatus());

            Long adminId = jdbc.queryForObject("SELECT ma_tai_khoan FROM taikhoan WHERE ten_dang_nhap = ?",
                    Long.class, "0900000001");
            long notificationId = insertNotification(adminId, "admin", OffsetDateTime.now());
            assertEquals(200, mockMvc.perform(put(BASE + "/" + notificationId + "/read")
                    .header("Authorization", bearer)).andReturn().getResponse().getStatus());
            assertEquals(200, mockMvc.perform(delete(BASE + "/" + notificationId)
                    .header("Authorization", bearer)).andReturn().getResponse().getStatus());
        }

        @Test
        @Tag("AC-9")
        @DisplayName("[Happy Path] Mọi vai trò đều dùng được cả bốn API")
        void everyRoleCanUseAllEndpoints() throws Exception {
            for (String role : List.of("admin", "bac_si", "dieu_duong", "benh_nhan")) {
                jdbc.update("UPDATE taikhoan SET ma_vai_tro = "
                                + "(SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?) WHERE ma_tai_khoan = ?",
                        role, accountA);
                String username = jdbc.queryForObject(
                        "SELECT ten_dang_nhap FROM taikhoan WHERE ma_tai_khoan = ?", String.class, accountA);
                MvcResult login = mockMvc.perform(post("/api/v1/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"login_identifier\":\"%s\",\"password\":\"%s\"}"
                                        .formatted(username, PASSWORD)))
                        .andReturn();
                assertEquals(200, login.getResponse().getStatus(), role);
                String bearer = "Bearer " + body(login).get("data").get("access_token").asString();
                String token = "role-" + role + "-" + UUID.randomUUID();

                assertEquals(201, sendToken(bearer, token, "web").getResponse().getStatus(), role);
                assertEquals(200, mockMvc.perform(get(BASE).header("Authorization", bearer))
                        .andReturn().getResponse().getStatus(), role);

                long notificationId = insertNotification(accountA, role, OffsetDateTime.now());
                assertEquals(200, mockMvc.perform(put(BASE + "/" + notificationId + "/read")
                        .header("Authorization", bearer)).andReturn().getResponse().getStatus(), role);
                assertEquals(200, mockMvc.perform(delete(BASE + "/" + notificationId)
                        .header("Authorization", bearer)).andReturn().getResponse().getStatus(), role);
            }
        }
    }

    @Nested
    @DisplayName("NOTIFICATIONS_SET_DEVTOKEN")
    class SetDevToken {

        @Test
        @Tags({@Tag("AC-1"), @Tag("AC-2")})
        @DisplayName("[Happy Path] Token mới trả 201, gửi lại trả 200 và vẫn chỉ một dòng")
        void newThenRepeat() throws Exception {
            String token = "tok-" + UUID.randomUUID();
            MvcResult first = sendToken(bearerA, token, "android");
            assertEquals(201, first.getResponse().getStatus());
            JsonNode data = body(first).get("data");
            assertEquals(accountA, data.get("user_id").asLong());
            assertEquals(token, data.get("fcm_token").asString());
            assertEquals("android", data.get("device_type").asString());
            assertTrue(data.hasNonNull("created_at"));
            assertTrue(data.hasNonNull("updated_at"));

            MvcResult second = sendToken(bearerA, token, "ios");
            assertEquals(200, second.getResponse().getStatus());
            assertEquals("ios", body(second).get("data").get("device_type").asString());
            assertEquals(data.get("id").asLong(), body(second).get("data").get("id").asLong());
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM tokenthietbi WHERE fcm_token = ?", Integer.class, token));
            OffsetDateTime created = OffsetDateTime.parse(body(second).get("data").get("created_at").asString());
            OffsetDateTime updated = OffsetDateTime.parse(body(second).get("data").get("updated_at").asString());
            assertFalse(updated.isBefore(created));
        }

        @Test
        @Tag("AC-2")
        @DisplayName("[Alternate Path] Người khác gửi cùng token thì dòng chuyển sang họ")
        void tokenMovesToOtherUser() throws Exception {
            String token = "tok-" + UUID.randomUUID();
            assertEquals(201, sendToken(bearerA, token, "android").getResponse().getStatus());
            MvcResult moved = sendToken(bearerB, token, "android");
            assertEquals(200, moved.getResponse().getStatus());
            assertEquals(accountB, body(moved).get("data").get("user_id").asLong());
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM tokenthietbi WHERE fcm_token = ?", Integer.class, token));
            assertEquals(accountB, jdbc.queryForObject(
                    "SELECT ma_tai_khoan FROM tokenthietbi WHERE fcm_token = ?", Long.class, token));
        }

        @Test
        @Tag("AC-2")
        @DisplayName("[Exception Path] Hai lần gửi đồng thời cùng token mới đều thành công và chỉ còn một dòng")
        void concurrentSends() throws Exception {
            String token = "tok-" + UUID.randomUUID();
            tokens.add(token);
            List<Callable<Integer>> jobs = List.of(
                    () -> sendToken(bearerA, token, "web").getResponse().getStatus(),
                    () -> sendToken(bearerB, token, "web").getResponse().getStatus());
            List<Integer> statuses = runTogether(jobs);
            assertTrue(statuses.stream().allMatch(s -> s == 200 || s == 201), statuses.toString());
            assertEquals(1, statuses.stream().filter(s -> s == 201).count());
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM tokenthietbi WHERE fcm_token = ?", Integer.class, token));
        }

        @Test
        @Tag("AC-3")
        @DisplayName("[Unhappy Path] device_type sai, token trống, có khoảng trắng hoặc quá dài trả 400 và không lưu gì")
        void invalidInputs() throws Exception {
            assertEquals(400, sendToken(bearerA, "tok-" + UUID.randomUUID(), "Android").getResponse().getStatus());
            assertEquals(400, sendToken(bearerA, "", "web").getResponse().getStatus());
            assertEquals(400, sendToken(bearerA, "has space", "web").getResponse().getStatus());
            assertEquals(400, sendToken(bearerA, "a".repeat(513), "web").getResponse().getStatus());
            MvcResult bad = mockMvc.perform(post(BASE + "/token").header("Authorization", bearerA)
                    .contentType(MediaType.APPLICATION_JSON).content("not json")).andReturn();
            assertEquals(400, bad.getResponse().getStatus());
            assertEquals("1001", body(bad).get("code").asString());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM tokenthietbi WHERE ma_tai_khoan = ?", Integer.class, accountA));
        }
    }

    @Nested
    @DisplayName("NOTIFICATIONS_GET_NOTIFICATION")
    class GetNotifications {

        @Test
        @Tag("AC-4")
        @DisplayName("[Happy Path] Chỉ thấy thông báo của mình, mới nhất trước, đúng phân trang")
        void ownRowsNewestFirst() throws Exception {
            OffsetDateTime now = OffsetDateTime.now();
            long oldest = insertNotification(accountA, "cu", now.minusHours(2));
            long earlierIdAtSameTime = insertNotification(accountA, "moi", now);
            long newest = insertNotification(accountA, "moi-moi", now);
            long middle = insertNotification(accountA, "giua", now.minusHours(1));
            insertNotification(accountB, "cua-nguoi-khac", now);

            JsonNode all = body(mockMvc.perform(get(BASE).header("Authorization", bearerA)).andReturn()).get("data");
            assertEquals(4, all.get("total_elements").asInt());
            assertEquals(1, all.get("page").asInt());
            assertEquals(20, all.get("size").asInt());
            assertEquals(newest, all.get("content").get(0).get("id").asLong());
            assertEquals(earlierIdAtSameTime, all.get("content").get(1).get("id").asLong());
            assertEquals(middle, all.get("content").get(2).get("id").asLong());
            assertEquals(oldest, all.get("content").get(3).get("id").asLong());
            assertFalse(all.get("content").get(0).get("is_read").asBoolean());

            JsonNode page2 = body(mockMvc.perform(get(BASE + "?page=2&page_size=2").header("Authorization", bearerA)).andReturn()).get("data");
            assertEquals(2, page2.get("content").size());
            assertEquals(2, page2.get("total_pages").asInt());
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Alternate Path] Trang vượt quá cuối trả content rỗng với 200")
        void pastTheEnd() throws Exception {
            insertNotification(accountA, "x", OffsetDateTime.now());
            MvcResult result = mockMvc.perform(get(BASE + "?page=9").header("Authorization", bearerA)).andReturn();
            assertEquals(200, result.getResponse().getStatus());
            assertEquals(0, body(result).get("data").get("content").size());
            assertEquals(1, body(result).get("data").get("total_elements").asInt());
        }

        @Test
        @Tag("AC-4")
        @DisplayName("[Unhappy Path] page, page_size sai khoảng hoặc không phải số trả 400")
        void invalidParams() throws Exception {
            for (String q : new String[]{"?page=0", "?page_size=0", "?page_size=101", "?page=abc", "?page_size=x"}) {
                MvcResult r = mockMvc.perform(get(BASE + q).header("Authorization", bearerA)).andReturn();
                assertEquals(400, r.getResponse().getStatus(), q);
                assertEquals("1001", body(r).get("code").asString(), q);
            }
        }
    }

    @Nested
    @DisplayName("NOTIFICATION_SET_READ_NOTIFICATION")
    class SetRead {

        @Test
        @Tag("AC-5")
        @DisplayName("[Happy Path] Đánh dấu đã đọc, gọi lại giữ nguyên read_at và updated_at")
        void idempotent() throws Exception {
            long id = insertNotification(accountA, "x", OffsetDateTime.now().minusMinutes(5));
            JsonNode first = body(mockMvc.perform(put(BASE + "/" + id + "/read").header("Authorization", bearerA)).andReturn()).get("data");
            assertTrue(first.get("is_read").asBoolean());
            assertFalse(first.get("read_at").isNull());
            Thread.sleep(20);
            MvcResult again = mockMvc.perform(put(BASE + "/" + id + "/read").header("Authorization", bearerA)).andReturn();
            assertEquals(200, again.getResponse().getStatus());
            JsonNode second = body(again).get("data");
            assertEquals(OffsetDateTime.parse(first.get("read_at").asString()).toInstant(),
                    OffsetDateTime.parse(second.get("read_at").asString()).toInstant());
            assertEquals(OffsetDateTime.parse(first.get("updated_at").asString()).toInstant(),
                    OffsetDateTime.parse(second.get("updated_at").asString()).toInstant());
        }

        @Test
        @Tag("AC-5")
        @DisplayName("[Exception Path] Hai lần đọc đồng thời đều trả 200 và read_at là của lần đầu")
        void concurrentReads() throws Exception {
            long id = insertNotification(accountA, "x", OffsetDateTime.now());
            List<Callable<MvcResult>> jobs = List.of(
                    () -> mockMvc.perform(put(BASE + "/" + id + "/read").header("Authorization", bearerA)).andReturn(),
                    () -> mockMvc.perform(put(BASE + "/" + id + "/read").header("Authorization", bearerA)).andReturn());
            List<MvcResult> results = runTogether(jobs);
            for (MvcResult r : results) {
                assertEquals(200, r.getResponse().getStatus());
            }
            OffsetDateTime stored = jdbc.queryForObject("SELECT thoi_diem_doc FROM thongbao WHERE ma_thong_bao = ?",
                    OffsetDateTime.class, id);
            for (MvcResult r : results) {
                assertEquals(stored.toInstant(), OffsetDateTime.parse(body(r).get("data").get("read_at").asString()).toInstant());
            }
        }

        @Test
        @Tags({@Tag("AC-7"), @Tag("AC-8")})
        @DisplayName("[Unhappy Path] Thông báo của người khác hoặc không tồn tại trả 404 mã 1004 và không đổi dữ liệu")
        void notOwned() throws Exception {
            long id = insertNotification(accountA, "x", OffsetDateTime.now());
            MvcResult other = mockMvc.perform(put(BASE + "/" + id + "/read").header("Authorization", bearerB)).andReturn();
            assertEquals(404, other.getResponse().getStatus());
            assertEquals("1004", body(other).get("code").asString());
            assertFalse(jdbc.queryForObject("SELECT da_doc FROM thongbao WHERE ma_thong_bao = ?", Boolean.class, id));
            MvcResult missing = mockMvc.perform(put(BASE + "/987654321/read").header("Authorization", bearerA)).andReturn();
            assertEquals(404, missing.getResponse().getStatus());
            assertEquals(body(other).get("message").asString(), body(missing).get("message").asString());
            assertEquals(404, mockMvc.perform(put(BASE + "/0/read").header("Authorization", bearerA)).andReturn().getResponse().getStatus());
            assertEquals(404, mockMvc.perform(put(BASE + "/-5/read").header("Authorization", bearerA)).andReturn().getResponse().getStatus());
        }

        @Test
        @Tag("AC-8")
        @DisplayName("[Unhappy Path] id không phải số hoặc vượt long trả 400")
        void badId() throws Exception {
            assertEquals(400, mockMvc.perform(put(BASE + "/abc/read").header("Authorization", bearerA)).andReturn().getResponse().getStatus());
            assertEquals(400, mockMvc.perform(put(BASE + "/99999999999999999999/read").header("Authorization", bearerA)).andReturn().getResponse().getStatus());
        }
    }

    @Nested
    @DisplayName("NOTIFICATION_DELETE_NOTIFICATION")
    class DeleteNotification {

        @Test
        @Tag("AC-6")
        @DisplayName("[Happy Path] Xóa cứng, lần xóa thứ hai trả 404")
        void deleteThenAgain() throws Exception {
            long id = insertNotification(accountA, "x", OffsetDateTime.now());
            MvcResult first = mockMvc.perform(delete(BASE + "/" + id).header("Authorization", bearerA)).andReturn();
            assertEquals(200, first.getResponse().getStatus());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM thongbao WHERE ma_thong_bao = ?", Integer.class, id));
            MvcResult second = mockMvc.perform(delete(BASE + "/" + id).header("Authorization", bearerA)).andReturn();
            assertEquals(404, second.getResponse().getStatus());
            assertEquals("1004", body(second).get("code").asString());
        }

        @Test
        @Tag("AC-6")
        @DisplayName("[Exception Path] Hai lần xóa đồng thời cho một 200 và một 404")
        void concurrentDeletes() throws Exception {
            long id = insertNotification(accountA, "x", OffsetDateTime.now());
            List<Callable<Integer>> jobs = List.of(
                    () -> mockMvc.perform(delete(BASE + "/" + id).header("Authorization", bearerA)).andReturn().getResponse().getStatus(),
                    () -> mockMvc.perform(delete(BASE + "/" + id).header("Authorization", bearerA)).andReturn().getResponse().getStatus());
            List<Integer> statuses = runTogether(jobs);
            assertEquals(1, statuses.stream().filter(s -> s == 200).count(), statuses.toString());
            assertEquals(1, statuses.stream().filter(s -> s == 404).count(), statuses.toString());
        }

        @Test
        @Tags({@Tag("AC-7"), @Tag("AC-8")})
        @DisplayName("[Unhappy Path] Xóa thông báo của người khác trả 404 và dòng vẫn còn")
        void notOwned() throws Exception {
            long id = insertNotification(accountA, "x", OffsetDateTime.now());
            assertEquals(404, mockMvc.perform(delete(BASE + "/" + id).header("Authorization", bearerB)).andReturn().getResponse().getStatus());
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM thongbao WHERE ma_thong_bao = ?", Integer.class, id));
            assertEquals(400, mockMvc.perform(delete(BASE + "/abc").header("Authorization", bearerA)).andReturn().getResponse().getStatus());
        }
    }

    @Nested
    @DisplayName("Seeder và schema")
    class SeederAndSchema {

        @Test
        @Tags({@Tag("AC-10"), @Tag("AC-11")})
        @DisplayName("[Happy Path] Tài khoản seed có đúng 3 thông báo mẫu, một dòng general đã đọc")
        void seededAccountsHaveSamples() {
            for (String username : new String[]{"0900000001", "0912345678"}) {
                Long id = jdbc.queryForObject("SELECT ma_tai_khoan FROM taikhoan WHERE ten_dang_nhap = ?", Long.class, username);
                assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM thongbao WHERE ma_tai_khoan = ?", Integer.class, id));
                assertEquals(1, jdbc.queryForObject(
                        "SELECT count(*) FROM thongbao WHERE ma_tai_khoan = ? AND loai = 'appointment' AND NOT da_doc AND thoi_diem_doc IS NULL",
                        Integer.class, id));
                assertEquals(1, jdbc.queryForObject(
                        "SELECT count(*) FROM thongbao WHERE ma_tai_khoan = ? AND loai = 'lab_result' AND NOT da_doc AND thoi_diem_doc IS NULL",
                        Integer.class, id));
                assertEquals(1, jdbc.queryForObject(
                        "SELECT count(*) FROM thongbao WHERE ma_tai_khoan = ? AND loai = 'general' AND da_doc AND thoi_diem_doc IS NOT NULL",
                        Integer.class, id));
                OffsetDateTime appointmentAt = jdbc.queryForObject(
                        "SELECT thoi_diem_tao FROM thongbao WHERE ma_tai_khoan = ? AND loai = 'appointment'",
                        OffsetDateTime.class, id);
                OffsetDateTime labResultAt = jdbc.queryForObject(
                        "SELECT thoi_diem_tao FROM thongbao WHERE ma_tai_khoan = ? AND loai = 'lab_result'",
                        OffsetDateTime.class, id);
                OffsetDateTime generalAt = jdbc.queryForObject(
                        "SELECT thoi_diem_tao FROM thongbao WHERE ma_tai_khoan = ? AND loai = 'general'",
                        OffsetDateTime.class, id);
                assertEquals(java.time.Duration.ofHours(1), java.time.Duration.between(labResultAt, appointmentAt));
                assertEquals(java.time.Duration.ofHours(1), java.time.Duration.between(generalAt, labResultAt));
            }

            databaseSeeder.run();
            for (String username : new String[]{"0900000001", "0912345678"}) {
                Long id = jdbc.queryForObject("SELECT ma_tai_khoan FROM taikhoan WHERE ten_dang_nhap = ?", Long.class, username);
                assertEquals(3, jdbc.queryForObject(
                        "SELECT count(*) FROM thongbao WHERE ma_tai_khoan = ?", Integer.class, id));
            }
        }
    }

    @Nested
    @DisplayName("V4 migration")
    class NotificationMigration {

        @Test
        @Tag("AC-10")
        @DisplayName("[Happy Path] Migration tạo đủ bảng, giới hạn và chỉ mục thông báo")
        void migrationCreatesNotificationSchema() {
            assertEquals(1, jdbc.queryForObject(
                    "SELECT count(*) FROM flyway_schema_history WHERE version = '4' AND success",
                    Integer.class));
            assertEquals(2, jdbc.queryForObject(
                    "SELECT count(*) FROM information_schema.tables "
                            + "WHERE table_schema = 'public' AND table_name IN ('thongbao', 'tokenthietbi')",
                    Integer.class));
            assertEquals(4, jdbc.queryForObject(
                    "SELECT count(*) FROM pg_constraint WHERE connamespace = 'public'::regnamespace "
                            + "AND conname IN ('ck_thongbao_loai', 'ck_thongbao_da_doc', "
                            + "'ck_tokenthietbi_loai_thiet_bi', 'uq_tokenthietbi_fcm_token')",
                    Integer.class));
            assertEquals(2, jdbc.queryForObject(
                    "SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' "
                            + "AND indexname IN ('idx_thongbao_taikhoan_tao', 'idx_tokenthietbi_taikhoan')",
                    Integer.class));
        }
    }
}
