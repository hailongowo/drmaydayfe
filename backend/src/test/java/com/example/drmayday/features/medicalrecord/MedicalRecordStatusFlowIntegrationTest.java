package com.example.drmayday.features.medicalrecord;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Status flow of a medical record, and the rule that a record with a doctor in charge is never pending. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MedicalRecordStatusFlowIntegrationTest {

    private static final List<String> STATUSES = List.of("draft", "pending", "in_progress", "completed", "cancelled");
    private static final Map<String, Set<String>> FLOW = Map.of(
            "draft", Set.of("pending", "in_progress", "cancelled"),
            "pending", Set.of("in_progress", "cancelled"),
            "in_progress", Set.of("completed", "cancelled"),
            "completed", Set.of(),
            "cancelled", Set.of());

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private long doctorId;
    private String doctor;
    private String otherDoctor;
    private String admin;
    private long patientId;

    @BeforeEach
    void setUp() {
        long branchId = insert("INSERT INTO chinhanh (ten_chi_nhanh, dia_chi) VALUES ('Status Test', 'Hà Nội') "
                + "RETURNING ma_chi_nhanh");
        doctorId = givenEmployee(branchId);
        doctor = tokenFor(doctorId, "bac_si");
        otherDoctor = tokenFor(givenEmployee(branchId), "bac_si");
        admin = tokenFor(givenEmployee(branchId), "quan_tri");
        patientId = givenPerson();
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", patientId);
    }

    static Stream<Arguments> everyChange() {
        return STATUSES.stream().flatMap(from -> STATUSES.stream().map(to -> Arguments.of(from, to)));
    }

    @ParameterizedTest(name = "{0} -> {1}")
    @MethodSource("everyChange")
    @DisplayName("[Happy/Unhappy Path] Bác sĩ phụ trách chỉ chuyển được theo luật, không về pending")
    void doctorInCharge_followsTheFlow(String from, String to) throws Exception {
        long record = givenRecord(from, doctorId);
        boolean allowed = from.equals(to) || FLOW.get(from).contains(to) && !"pending".equals(to);

        setStatus(record, doctor, to).andExpect(status().is(allowed ? 200 : 409));

        assertEquals(allowed ? to : from, statusOf(record));
    }

    @ParameterizedTest(name = "{0} -> {1}")
    @MethodSource("everyChange")
    @DisplayName("[Happy/Unhappy Path] Admin theo cùng luật, và mở lại được hồ sơ completed/cancelled")
    void admin_followsTheFlowAndReopens(String from, String to) throws Exception {
        long record = givenRecord(from, null);
        boolean reopens = Set.of("completed", "cancelled").contains(from) && Set.of("pending", "in_progress").contains(to);
        boolean allowed = from.equals(to) || FLOW.get(from).contains(to) || reopens;

        setStatus(record, admin, to).andExpect(status().is(allowed ? 200 : 409));

        assertEquals(allowed ? to : from, statusOf(record));
        assertNull(doctorOf(record));
    }

    @Test
    @DisplayName("[Alternate Path] Admin mở lại hồ sơ đã có bác sĩ: về in_progress được, về pending thì 409")
    void admin_reopensRecordWithDoctor() throws Exception {
        long record = givenRecord("completed", doctorId);

        setStatus(record, admin, "pending").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("1005"));
        setStatus(record, admin, "in_progress").andExpect(status().isOk());

        assertEquals("in_progress", statusOf(record));
        assertEquals(doctorId, doctorOf(record));
    }

    @Test
    @DisplayName("[Unhappy Path] Admin không mở lại được khi bệnh nhân đã có hồ sơ khác đang mở")
    void admin_cannotReopenBesideAnOpenRecord() throws Exception {
        long closed = givenRecord("completed", null);
        givenRecord("pending", null);

        setStatus(closed, admin, "in_progress").andExpect(status().isConflict());

        assertEquals("completed", statusOf(closed));
    }

    @Test
    @DisplayName("[Unhappy Path] Trạng thái không tồn tại trả 400")
    void unknownStatus_isRejected() throws Exception {
        setStatus(givenRecord("pending", null), admin, "done").andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("[Happy Path] Nút tiếp nhận: chỉ gửi status, bác sĩ thành người phụ trách, bác sĩ khác bị 403")
    void acceptButton_changesStatusAndTakesCharge() throws Exception {
        long record = givenRecord("pending", null);

        setStatus(record, doctor, "in_progress").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("in_progress"));

        assertEquals(doctorId, doctorOf(record));
        setStatus(record, otherDoctor, "in_progress").andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"status\":\"pending\",\"initial_clinic_diagnosis\":\"Mày đay\"}"})
    @DisplayName("[Edge Case] Bác sĩ sửa hồ sơ pending mà không đổi trạng thái: hồ sơ vẫn tự sang in_progress")
    void editingPendingRecord_startsIt(String body) throws Exception {
        long record = givenRecord("pending", null);

        update(record, doctor, body).andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("in_progress"));

        assertEquals("in_progress", statusOf(record));
        assertEquals(doctorId, doctorOf(record));
    }

    @Test
    @DisplayName("[Edge Case] Hồ sơ pending không nhảy thẳng sang completed dù bác sĩ vừa nhận")
    void pendingToCompleted_isRejected() throws Exception {
        setStatus(givenRecord("pending", null), doctor, "completed").andExpect(status().isConflict());
    }

    @ParameterizedTest
    @CsvSource({"pending,in_progress", "draft,draft"})
    @DisplayName("[Happy Path] Nhận hồ sơ qua API khác (tạo phiên khám) cũng chuyển pending sang in_progress, giữ draft")
    void takingChargeElsewhere_startsPendingRecord(String before, String after) throws Exception {
        long record = givenRecord(before, null);

        mockMvc.perform(post("/api/v1/exams").header("Authorization", doctor).contentType(MediaType.APPLICATION_JSON)
                .content("{\"record_id\":" + record + "}")).andExpect(status().is2xxSuccessful());

        assertEquals(after, statusOf(record));
        assertEquals(doctorId, doctorOf(record));
    }

    @ParameterizedTest
    @CsvSource({"doctor,,draft", "doctor,draft,draft", "doctor,pending,in_progress", "doctor,in_progress,in_progress",
            "admin,,draft", "admin,pending,pending"})
    @DisplayName("[Happy Path] Trạng thái khi tạo: bác sĩ tạo thì không bao giờ là pending")
    void create_initialStatus(String caller, String requested, String expected) throws Exception {
        String status = requested == null ? "" : ",\"status\":\"" + requested + "\"";

        mockMvc.perform(post("/api/v1/patients/" + patientId + "/medical-records")
                        .header("Authorization", "doctor".equals(caller) ? doctor : admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"record_type\":\"CAP\"" + status + "}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.data.status").value(expected));
    }

    @Test
    @DisplayName("[Happy Path] Migration V8 chỉ sửa hồ sơ pending đã có bác sĩ")
    void migration_startsOnlyPendingRecordsWithDoctor() throws Exception {
        long wrong = givenRecord("pending", doctorId);
        long waiting = givenRecord("pending", null);
        long draft = givenRecord("draft", doctorId);

        jdbc.execute(new ClassPathResource("db/migration/V8__no_pending_record_with_doctor.sql")
                .getContentAsString(StandardCharsets.UTF_8));

        assertEquals(List.of("in_progress", "pending", "draft"),
                List.of(statusOf(wrong), statusOf(waiting), statusOf(draft)));
    }

    private ResultActions setStatus(long record, String bearer, String status) throws Exception {
        return update(record, bearer, "{\"status\":\"" + status + "\"}");
    }

    private ResultActions update(long record, String bearer, String body) throws Exception {
        return mockMvc.perform(put("/api/v1/medical-records/" + record).header("Authorization", bearer)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String statusOf(long record) {
        return jdbc.queryForObject("SELECT trang_thai FROM hosobenhan WHERE ma_ho_so = ?", String.class, record);
    }

    private Long doctorOf(long record) {
        return jdbc.queryForObject("SELECT ma_bac_si_phu_trach FROM hosobenhan WHERE ma_ho_so = ?", Long.class, record);
    }

    private long givenRecord(String status, Long doctor) {
        long id = insert("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, ma_bac_si_phu_trach) "
                + "VALUES (?, 'CAP', ?, ?) RETURNING ma_ho_so", patientId, status, doctor);
        jdbc.update("INSERT INTO benhanmaydaycap (ma_ho_so) VALUES (?)", id);
        return id;
    }

    private long insert(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    private long givenPerson() {
        String phone = "09" + String.format("%08d", Math.floorMod(UUID.randomUUID().hashCode(), 100_000_000));
        return insert("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Status Test', ?) RETURNING ma_nguoi", phone);
    }

    private long givenEmployee(long branchId) {
        long id = givenPerson();
        jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", id, branchId);
        return id;
    }

    private String tokenFor(long personId, String role) {
        String username = "status-" + UUID.randomUUID().toString().substring(0, 8);
        long account = insert("INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                + "VALUES (?, (SELECT MIN(ma_vai_tro) FROM vaitro WHERE ten_vai_tro = 'bac_si'), ?, 'x') "
                + "RETURNING ma_tai_khoan", personId, username);
        String phone = jdbc.queryForObject("SELECT so_dien_thoai FROM nguoi WHERE ma_nguoi = ?", String.class, personId);
        return "Bearer " + jwtTokenProvider.generateToken(account, personId, username, phone, role);
    }
}
