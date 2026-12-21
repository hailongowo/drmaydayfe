package com.example.drmayday.features.notification;

import com.example.drmayday.features.notification.scheduler.FollowUpReminderScheduler;
import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Notifications created by the system, against PostgreSQL. Not @Transactional on purpose: the
 * listener writes only after the request's transaction commits, so every row is removed in {@link #cleanUp()}.
 */
@SpringBootTest
@AutoConfigureMockMvc
class NotificationTriggerIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtTokenProvider jwtTokenProvider;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private FollowUpReminderScheduler reminderScheduler;

    private long branchId;
    private long doctorId;
    private long patientId;
    private long otherId;
    private long patientAccount;
    private long recordId;
    private long examId;
    private String doctorBearer;
    private String patientBearer;
    private String otherBearer;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        branchId = jdbc.queryForObject(
                "INSERT INTO chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai) "
                        + "VALUES (?, 'Hà Nội', ?, TRUE) RETURNING ma_chi_nhanh",
                Long.class, "Chi Nhánh TB " + suffix, randomUnusedPhone());

        String doctorPhone = randomUnusedPhone();
        doctorId = insertPerson("BS. TB " + suffix, doctorPhone);
        jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", doctorId, branchId);
        long doctorAccount = insertAccount(doctorId, "doc_tb_" + suffix, "bac_si");
        doctorBearer = "Bearer " + jwtTokenProvider.generateToken(
                doctorAccount, doctorId, "doc_tb_" + suffix, doctorPhone, "bac_si");

        String patientPhone = randomUnusedPhone();
        patientId = insertPerson("BN. TB " + suffix, patientPhone);
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", patientId);
        patientAccount = insertAccount(patientId, "pat_tb_" + suffix, "benh_nhan");
        patientBearer = "Bearer " + jwtTokenProvider.generateToken(
                patientAccount, patientId, "pat_tb_" + suffix, patientPhone, "benh_nhan");

        String otherPhone = randomUnusedPhone();
        otherId = insertPerson("BN. Khác TB " + suffix, otherPhone);
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", otherId);
        long otherAccount = insertAccount(otherId, "oth_tb_" + suffix, "benh_nhan");
        otherBearer = "Bearer " + jwtTokenProvider.generateToken(
                otherAccount, otherId, "oth_tb_" + suffix, otherPhone, "benh_nhan");

        transactionTemplate.executeWithoutResult(tx -> {
            recordId = jdbc.queryForObject(
                    "INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, thoi_diem_kham_lan_dau) "
                            + "VALUES (?, 'MAN', 'in_progress', ?) RETURNING ma_ho_so",
                    Long.class, patientId, OffsetDateTime.parse("2026-12-01T08:30:00Z"));
            jdbc.update("INSERT INTO benhanmaydayman (ma_ho_so) VALUES (?)", recordId);
            examId = insertChronicExam(1, LocalDate.of(2026, 12, 1), null);
        });
    }

    @AfterEach
    void cleanUp() {
        transactionTemplate.executeWithoutResult(tx -> {
            jdbc.update("DELETE FROM thongbao WHERE ma_tai_khoan IN "
                    + "(SELECT ma_tai_khoan FROM taikhoan WHERE ma_nguoi IN (?, ?, ?))", doctorId, patientId, otherId);
            jdbc.update("DELETE FROM chitietdonthuoc WHERE ma_don_thuoc IN "
                    + "(SELECT ma_don_thuoc FROM donthuoc WHERE ma_ho_so = ?)", recordId);
            jdbc.update("DELETE FROM donthuoc WHERE ma_ho_so = ?", recordId);
            String results = "SELECT k.ma_ket_qua_can_lam_sang FROM ketquacanlamsang k "
                    + "JOIN phienkham p ON p.ma_phien_kham = k.ma_phien_kham WHERE p.ma_ho_so = ?";
            jdbc.update("DELETE FROM ketquacanlamsangman WHERE ma_ket_qua_can_lam_sang IN (" + results + ")", recordId);
            jdbc.update("DELETE FROM ketquacanlamsang WHERE ma_ket_qua_can_lam_sang IN (" + results + ")", recordId);
            jdbc.update("DELETE FROM phienkhamman WHERE ma_phien_kham IN "
                    + "(SELECT ma_phien_kham FROM phienkham WHERE ma_ho_so = ?)", recordId);
            jdbc.update("DELETE FROM phienkham WHERE ma_ho_so = ?", recordId);
            jdbc.update("DELETE FROM benhanmaydayman WHERE ma_ho_so = ?", recordId);
            jdbc.update("DELETE FROM hosobenhan WHERE ma_ho_so = ?", recordId);
            jdbc.update("DELETE FROM taikhoan WHERE ma_nguoi IN (?, ?, ?)", doctorId, patientId, otherId);
            jdbc.update("DELETE FROM nhanvien WHERE ma_nhan_vien = ?", doctorId);
            jdbc.update("DELETE FROM benhnhan WHERE ma_benh_nhan IN (?, ?)", patientId, otherId);
            jdbc.update("DELETE FROM nguoi WHERE ma_nguoi IN (?, ?, ?)", doctorId, patientId, otherId);
            jdbc.update("DELETE FROM chinhanh WHERE ma_chi_nhanh = ?", branchId);
        });
    }

    @Test
    @DisplayName("[Happy Path] Hẹn rồi đổi lịch tái khám tạo 2 thông báo appointment; gửi lại cùng ngày thì không")
    void followUpDate_createsAppointmentNotifications() throws Exception {
        updateExam("{\"follow_up_date\":\"2027-01-15\"}").andExpect(status().isOk());
        updateExam("{\"follow_up_date\":\"2027-01-15\"}").andExpect(status().isOk());
        updateExam("{\"follow_up_date\":\"2027-01-20\"}").andExpect(status().isOk());

        List<Map<String, Object>> rows = notifications();
        assertEquals(2, rows.size());
        assertEquals("Lịch hẹn tái khám", rows.get(0).get("tieu_de"));
        assertEquals("Lịch tái khám đã thay đổi", rows.get(1).get("tieu_de"));
        assertEquals("appointment", rows.get(1).get("loai"));
        assertEquals(String.valueOf(examId), rows.get(1).get("ma_tham_chieu"));
        assertTrue(((String) rows.get(1).get("noi_dung")).contains("20/01/2027"));

        mockMvc.perform(get("/api/v1/notifications").header("Authorization", patientBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].title").value("Lịch tái khám đã thay đổi"))
                .andExpect(jsonPath("$.data.content[0].type").value("appointment"))
                .andExpect(jsonPath("$.data.content[0].reference_id").value(String.valueOf(examId)))
                .andExpect(jsonPath("$.data.content[0].is_read").value(false));
    }

    @Test
    @DisplayName("[Exception Path] Request bị từ chối thì không tạo thông báo")
    void rejectedRequest_createsNothing() throws Exception {
        updateExam("{\"follow_up_date\":\"2026-11-01\"}").andExpect(status().isBadRequest());

        assertEquals(0, notifications().size());
    }

    @Test
    @DisplayName("[Happy Path] Lưu kết quả cận lâm sàng báo lab_result; bệnh nhân đọc được kết quả của mình, người khác thì không")
    void labResults_notifyAndPatientCanRead() throws Exception {
        String body = "{\"record_id\":%d,\"exam_id\":%d,\"crp\":3.5}".formatted(recordId, examId);
        mockMvc.perform(put("/api/v1/lab-results").header("Authorization", doctorBearer)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());
        mockMvc.perform(put("/api/v1/lab-results").header("Authorization", doctorBearer)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());

        List<Map<String, Object>> rows = notifications();
        assertEquals(2, rows.size());
        assertEquals("Đã có kết quả cận lâm sàng", rows.get(0).get("tieu_de"));
        assertEquals("Kết quả cận lâm sàng được cập nhật", rows.get(1).get("tieu_de"));
        assertEquals("lab_result", rows.get(0).get("loai"));
        assertEquals(String.valueOf(examId), rows.get(0).get("ma_tham_chieu"));

        mockMvc.perform(get("/api/v1/lab-results").param("exam_id", String.valueOf(examId))
                        .header("Authorization", patientBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.crp").value(3.5));
        mockMvc.perform(get("/api/v1/lab-results").param("exam_id", String.valueOf(examId))
                        .header("Authorization", otherBearer))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("1003"));
    }

    @Test
    @DisplayName("[Happy Path] Kê đơn trong phiên khám: lưu ma_phien_kham và báo general kèm thuốc cần ngừng")
    void prescription_savedWithExamAndNotifies() throws Exception {
        String body = """
                {"record_id":%d,"exam_id":%d,"stop_medication_next_time":true,
                 "medications_to_stop_before_follow_up":"Cetirizin 3 ngày",
                 "items":[{"custom_medicine_name":"Thuốc A","dosage":"1 viên/ngày","duration":"7 ngày"}]}
                """.formatted(recordId, examId);
        var result = mockMvc.perform(post("/api/v1/prescriptions").header("Authorization", doctorBearer)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse();
        String response = result.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertEquals(201, result.getStatus(), response);
        Map<String, Object> saved = jdbc.queryForMap(
                "SELECT ma_don_thuoc, ma_phien_kham FROM donthuoc WHERE ma_ho_so = ?", recordId);
        assertEquals(examId, ((Number) saved.get("ma_phien_kham")).longValue());
        assertTrue(response.contains("\"exam_id\":\"" + examId + "\""), response);

        List<Map<String, Object>> rows = notifications();
        assertEquals(1, rows.size());
        assertEquals("Đơn thuốc mới", rows.get(0).get("tieu_de"));
        assertEquals("general", rows.get(0).get("loai"));
        assertEquals(String.valueOf(saved.get("ma_don_thuoc")), rows.get(0).get("ma_tham_chieu"));
        assertTrue(((String) rows.get(0).get("noi_dung")).contains("Cetirizin 3 ngày"));

        long otherExamId = transactionTemplate.execute(tx -> insertChronicExam(2, LocalDate.of(2026, 12, 20), null));
        mockMvc.perform(get("/api/v1/prescriptions").param("exam_id", String.valueOf(examId))
                        .header("Authorization", patientBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].exam_id").value(String.valueOf(examId)));
        mockMvc.perform(get("/api/v1/prescriptions").param("exam_id", String.valueOf(otherExamId))
                        .header("Authorization", doctorBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(0));
        mockMvc.perform(get("/api/v1/prescriptions").param("exam_id", String.valueOf(examId))
                        .header("Authorization", otherBearer))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("1003"));
    }

    @Test
    @DisplayName("[Exception Path] Kê đơn với phiên khám không thuộc hồ sơ trả 404 và không lưu gì")
    void prescription_examOfAnotherRecord() throws Exception {
        String body = """
                {"record_id":%d,"exam_id":%d,
                 "items":[{"custom_medicine_name":"Thuốc A","dosage":"1 viên/ngày","duration":"7 ngày"}]}
                """.formatted(recordId, Long.MAX_VALUE);
        mockMvc.perform(post("/api/v1/prescriptions").header("Authorization", doctorBearer)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM donthuoc WHERE ma_ho_so = ?", Integer.class, recordId));
        assertEquals(0, notifications().size());
    }

    @Test
    @DisplayName("[Happy Path] Job nhắc lịch: nhắc một lần, bỏ qua lịch đã có phiên tái khám")
    void reminder_sentOnceAndSkipsHeldFollowUps() {
        // A date no other data uses, so the job only touches this test's rows.
        LocalDate date = LocalDate.of(2090, 1, 1).plusDays(ThreadLocalRandom.current().nextInt(3000));
        transactionTemplate.executeWithoutResult(tx ->
                jdbc.update("UPDATE phienkham SET ngay_hen_tai_kham = ? WHERE ma_phien_kham = ?", date, examId));

        assertEquals(1, reminderScheduler.sendReminders(date));
        assertEquals(0, reminderScheduler.sendReminders(date));
        List<Map<String, Object>> rows = notifications();
        assertEquals(1, rows.size());
        assertEquals("Nhắc lịch tái khám", rows.get(0).get("tieu_de"));
        assertEquals(String.valueOf(examId), rows.get(0).get("ma_tham_chieu"));

        jdbc.update("DELETE FROM thongbao WHERE ma_tai_khoan = ?", patientAccount);
        transactionTemplate.executeWithoutResult(tx -> insertChronicExam(2, date, null));
        assertEquals(0, reminderScheduler.sendReminders(date));
        assertEquals(0, notifications().size());
    }

    private org.springframework.test.web.servlet.ResultActions updateExam(String body) throws Exception {
        return mockMvc.perform(put("/api/v1/exams/" + examId).header("Authorization", doctorBearer)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private List<Map<String, Object>> notifications() {
        return jdbc.queryForList("SELECT tieu_de, noi_dung, loai, ma_tham_chieu FROM thongbao "
                + "WHERE ma_tai_khoan = ? ORDER BY ma_thong_bao", patientAccount);
    }

    private long insertChronicExam(int visitNumber, LocalDate examDate, LocalDate followUp) {
        long id = jdbc.queryForObject(
                "INSERT INTO phienkham (ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu, trang_thai, "
                        + "ngay_hen_tai_kham) VALUES (?, ?, 'MAN', ?, ?, 'draft', ?) RETURNING ma_phien_kham",
                Long.class, recordId, doctorId, examDate, visitNumber, followUp);
        jdbc.update("INSERT INTO phienkhamman (ma_phien_kham) VALUES (?)", id);
        return id;
    }

    private long insertPerson(String name, String phone) {
        return jdbc.queryForObject("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES (?, ?) RETURNING ma_nguoi",
                Long.class, name, phone);
    }

    private long insertAccount(long personId, String username, String roleName) {
        return jdbc.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'hash') "
                        + "RETURNING ma_tai_khoan",
                Long.class, personId, roleName, username);
    }

    private String randomUnusedPhone() {
        for (int attempt = 0; attempt < 30; attempt++) {
            String candidate = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
            Integer used = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM nguoi WHERE so_dien_thoai = ?", Integer.class, candidate);
            if (used != null && used == 0) {
                return candidate;
            }
        }
        throw new IllegalStateException("No unused phone number found");
    }
}
