package com.example.drmayday.features.medicalrecord;

import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.features.security.JwtTokenProvider;
import com.example.drmayday.repository.MedicalRecordRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Only the doctor in charge of a medical record may write it or anything that belongs to it.
 * The exams are held by the outsider on purpose: examining a patient does not make a doctor in charge.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MedicalRecordWriteAccessIntegrationTest {

    /** Every endpoint through which a doctor can change a record or its data. */
    enum Write {
        UPDATE_RECORD, DELETE_RECORD, SELF_HISTORY, ALLERGY_CONTEXT, PREVIOUS_EPISODES, INFECTION_STATUS,
        ACUTE_DIAGNOSIS, CHRONIC_DIAGNOSIS, CREATE_EXAM, UPDATE_EXAM, ACUTE_FINDINGS, CHRONIC_FINDINGS,
        VITAL_SIGNS, ADD_LESIONS, UPDATE_ACUTE_LESION, UPDATE_WHEAL, DELETE_ACUTE_LESION, DELETE_WHEAL,
        ACTIVITY_ASSESSMENT, PROMS, LAB_RESULTS, CREATE_PRESCRIPTION, UPDATE_PRESCRIPTION, STOP_MEDICATION,
        FORM_ANSWERS, CREATE_ANSWER_IMAGE, DELETE_ANSWER_IMAGE, CREATE_ATTACHMENT, DELETE_ATTACHMENT,
        CINDU_SESSION, CINDU_ADD_RESULTS, CINDU_UPDATE_RESULT, CINDU_DELETE_RESULT, UAS7_DAILY_SCORE
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtTokenProvider jwtTokenProvider;
    @Autowired private MedicalRecordRepository recordRepository;

    private long inChargeId;
    private String inCharge;
    private long outsiderId;
    private String outsider;
    private String admin;
    private long patientId;

    private long acuteRecord;
    private long chronicRecord;
    private long emptyRecord;
    private long acuteExam;
    private long chronicExam;
    private long acuteLesion;
    private long wheal;
    private long prescription;
    private String questionId;
    private long answer;
    private long linkedAttachment;
    private long freeAttachment;
    private long answerImage;
    private long testType;
    private long stimulationResult;
    private long uasLog;

    @BeforeEach
    void setUp() {
        long branchId = insert("INSERT INTO chinhanh (ten_chi_nhanh, dia_chi) VALUES ('Access Test', 'Hà Nội') "
                + "RETURNING ma_chi_nhanh");
        inChargeId = givenEmployee(branchId);
        inCharge = tokenFor(inChargeId, "bac_si");
        outsiderId = givenEmployee(branchId);
        outsider = tokenFor(outsiderId, "bac_si");
        admin = tokenFor(givenEmployee(branchId), "quan_tri");
        patientId = givenPerson();
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", patientId);

        acuteRecord = givenRecord("CAP", "CAP_TU_KHAI");
        chronicRecord = givenRecord("MAN", null);
        emptyRecord = givenRecord("CAP", null);
        acuteExam = givenExam(acuteRecord, "CAP");
        chronicExam = givenExam(chronicRecord, "MAN");

        acuteLesion = insert("INSERT INTO chitiettonthuongcaptinh (ma_phien_kham) VALUES (?) "
                + "RETURNING ma_chi_tiet_ton_thuong_cap_tinh", acuteExam);
        wheal = insert("INSERT INTO chitiettonthuongsanphu (ma_phien_kham) VALUES (?) "
                + "RETURNING ma_chi_tiet_ton_thuong", chronicExam);
        prescription = insert("INSERT INTO donthuoc (ma_ho_so, ma_phien_kham) VALUES (?, ?) RETURNING ma_don_thuoc",
                chronicRecord, chronicExam);

        questionId = jdbc.queryForObject("SELECT q.ma_cau_hoi FROM cauhoimauphieu q JOIN phanmauphieu p USING (ma_phan) "
                + "WHERE p.ma_mau_phieu = 'CAP_TU_KHAI' AND q.loai_cau_hoi = 'radio' ORDER BY 1 LIMIT 1", String.class);
        answer = insert("INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi) VALUES (?, ?) RETURNING ma_cau_tra_loi",
                acuteRecord, questionId);
        linkedAttachment = givenAttachment();
        freeAttachment = givenAttachment();
        answerImage = insert("INSERT INTO anhcautraloi (ma_cau_tra_loi, ma_tep_dinh_kem) VALUES (?, ?) "
                + "RETURNING ma_anh_cau_tra_loi", answer, linkedAttachment);

        testType = insert("INSERT INTO loainghiemphap (ten_nghiem_phap) VALUES (?) RETURNING ma_nghiem_phap",
                "Test " + UUID.randomUUID());
        long session = insert("INSERT INTO phiennghiemphapkichthich (ma_phien_kham, ngung_khang_histamine, "
                + "ngung_corticoid) VALUES (?, FALSE, FALSE) RETURNING ma_phien_nghiem_phap", chronicExam);
        stimulationResult = insert("INSERT INTO chitietketquanghiemphap (ma_phien_nghiem_phap, loai_nghiem_phap, "
                + "ket_qua) VALUES (?, ?, 'Am tinh') RETURNING ma_chi_tiet_ket_qua_nghiem_phap", session, testType);
        uasLog = insert("INSERT INTO nhatkyuashangngay (ma_ho_so_man, ma_benh_nhan, ngay_cham_diem, diem_san_phu_hss, "
                + "diem_ngua_iss) VALUES (?, ?, CURRENT_DATE, 1, 1) RETURNING ma_nhat_ky_uas", chronicRecord, patientId);
    }

    @ParameterizedTest
    @EnumSource(Write.class)
    @DisplayName("[Unhappy Path] Bác sĩ không phụ trách bệnh án bị 403")
    void otherDoctor_isForbidden(Write write) throws Exception {
        assignAll(inChargeId);

        MockHttpServletResponse response = send(write, outsider);

        assertEquals(403, response.getStatus(), body(response));
        assertTrue(body(response).contains("\"1003\""), body(response));
    }

    @ParameterizedTest
    // CREATE_ATTACHMENT would write a real file; AttachmentServiceTest covers its happy path.
    @EnumSource(value = Write.class, names = "CREATE_ATTACHMENT", mode = EnumSource.Mode.EXCLUDE)
    @DisplayName("[Happy Path] Bác sĩ phụ trách ghi được")
    void doctorInCharge_isAllowed(Write write) throws Exception {
        assignAll(inChargeId);

        MockHttpServletResponse response = send(write, inCharge);

        assertEquals(2, response.getStatus() / 100, body(response));
    }

    @Test
    @DisplayName("[Happy Path] Bác sĩ đầu tiên ghi vào bệnh án chưa phân công trở thành bác sĩ phụ trách")
    void unassignedRecord_isClaimedByFirstWriter() throws Exception {
        assertEquals(200, send(Write.UPDATE_EXAM, inCharge).getStatus());

        assertEquals(inChargeId, assignedDoctor(acuteRecord));
        assertEquals(403, send(Write.UPDATE_RECORD, outsider).getStatus());
    }

    @Test
    @DisplayName("[Alternate Path] Admin ghi được mọi bệnh án và không trở thành người phụ trách")
    void admin_writesWithoutClaiming() throws Exception {
        assertEquals(200, send(Write.UPDATE_RECORD, admin).getStatus());

        assertNull(assignedDoctor(acuteRecord));
    }

    @Test
    @DisplayName("[Happy Path] Đọc bệnh án không bị giới hạn và không nhận phụ trách")
    void reading_staysOpenAndDoesNotClaim() throws Exception {
        mockMvc.perform(get("/api/v1/medical-records/" + acuteRecord).header("Authorization", outsider))
                .andExpect(status().isOk());

        assertNull(assignedDoctor(acuteRecord));
    }

    @Test
    @DisplayName("[Happy Path] Bác sĩ phụ trách đọc được phiên test CIndU do bác sĩ khác khám")
    void doctorInCharge_readsStimulationSession() throws Exception {
        assignAll(inChargeId);

        mockMvc.perform(get(sessionPath()).header("Authorization", inCharge)).andExpect(status().isOk());
    }

    @Test
    @DisplayName("[Happy Path] Bác sĩ tạo bệnh án là bác sĩ phụ trách bệnh án đó")
    void creatingDoctor_isInCharge() throws Exception {
        jdbc.update("UPDATE hosobenhan SET trang_thai = 'completed' WHERE ma_benh_nhan = ?", patientId);

        mockMvc.perform(post("/api/v1/patients/" + patientId + "/medical-records").header("Authorization", inCharge)
                .contentType(MediaType.APPLICATION_JSON).content("{\"record_type\":\"MAN\"}"))
                .andExpect(status().isCreated());

        assertEquals(inChargeId, assignedDoctor(insert(
                "SELECT MAX(ma_ho_so) FROM hosobenhan WHERE ma_benh_nhan = ?", patientId)));
    }

    @Test
    @DisplayName("[Edge Case] Lưu bản đọc cũ của bệnh án không xoá mất bác sĩ vừa nhận phụ trách")
    void savingStaleRecord_keepsAssignedDoctor() {
        MedicalRecord stale = recordRepository.findById(acuteRecord).orElseThrow();
        assignAll(inChargeId);

        stale.setInitialClinicDiagnosis("Mày đay cấp");
        recordRepository.saveAndFlush(stale);

        assertEquals(inChargeId, assignedDoctor(acuteRecord));
    }

    private MockHttpServletResponse send(Write write, String bearer) throws Exception {
        return mockMvc.perform(request(write).header("Authorization", bearer)).andReturn().getResponse();
    }

    private AbstractMockHttpServletRequestBuilder<?> request(Write write) {
        String acuteRecordBody = "{\"record_id\":" + acuteRecord + "}";
        String chronicRecordBody = "{\"record_id\":" + chronicRecord + "}";
        String acuteExamBody = "{\"exam_id\":" + acuteExam + "}";
        String chronicExamBody = "{\"exam_id\":" + chronicExam + "}";
        return switch (write) {
            case UPDATE_RECORD -> json(put("/api/v1/medical-records/" + acuteRecord), "{}");
            case DELETE_RECORD -> delete("/api/v1/medical-records/" + emptyRecord);
            case SELF_HISTORY -> json(put("/api/v1/self-history"), acuteRecordBody);
            case ALLERGY_CONTEXT -> json(put("/api/v1/allergy-context"), acuteRecordBody);
            case PREVIOUS_EPISODES -> json(put("/api/v1/previous-episodes"), chronicRecordBody);
            case INFECTION_STATUS -> json(put("/api/v1/infection-status"), acuteRecordBody);
            case ACUTE_DIAGNOSIS -> json(put("/api/v1/acute-diagnosis"), acuteRecordBody);
            case CHRONIC_DIAGNOSIS -> json(put("/api/v1/chronic-diagnosis"), chronicRecordBody);
            case CREATE_EXAM -> json(post("/api/v1/exams"), acuteRecordBody);
            case UPDATE_EXAM -> json(put("/api/v1/exams/" + acuteExam), "{\"visit_summary\":\"Ổn định\"}");
            case ACUTE_FINDINGS -> json(put("/api/v1/acute-exam-findings"), acuteExamBody);
            case CHRONIC_FINDINGS -> json(put("/api/v1/chronic-exam-findings"), chronicExamBody);
            case VITAL_SIGNS -> json(post("/api/v1/vital-signs"), acuteExamBody);
            case ADD_LESIONS -> json(post("/api/v1/lesion-details"),
                    "{\"exam_id\":" + chronicExam + ",\"items\":[{\"quantity\":2}]}");
            case UPDATE_ACUTE_LESION -> json(put("/api/v1/lesion-details/CAP/" + acuteLesion), "{\"wheal_count\":3}");
            case UPDATE_WHEAL -> json(put("/api/v1/lesion-details/MAN/" + wheal), "{\"quantity\":3}");
            case DELETE_ACUTE_LESION -> delete("/api/v1/lesion-details/CAP/" + acuteLesion);
            case DELETE_WHEAL -> delete("/api/v1/lesion-details/MAN/" + wheal);
            case ACTIVITY_ASSESSMENT -> json(put("/api/v1/activity-assessments"), chronicExamBody);
            case PROMS -> json(put("/api/v1/proms"), chronicExamBody);
            case LAB_RESULTS -> json(put("/api/v1/lab-results"),
                    "{\"record_id\":" + chronicRecord + ",\"exam_id\":" + chronicExam + ",\"crp\":3.5}");
            case CREATE_PRESCRIPTION -> json(post("/api/v1/prescriptions"),
                    "{\"record_id\":" + chronicRecord + ",\"exam_id\":" + chronicExam + ",\"items\":[{"
                            + "\"custom_medicine_name\":\"A\",\"dosage\":\"1 viên\",\"duration\":\"7 ngày\"}]}");
            case UPDATE_PRESCRIPTION -> json(put("/api/v1/prescriptions/" + prescription),
                    "{\"treatment_notes\":\"Uống sau ăn\"}");
            case STOP_MEDICATION -> json(put("/api/v1/stop-instructions"),
                    "{\"prescription_id\":" + prescription + ",\"instructions\":[]}");
            case FORM_ANSWERS -> json(put("/api/v1/medical_records/" + acuteRecord + "/answers"),
                    "{\"answers\":[{\"question_id\":\"" + questionId + "\"}]}");
            case CREATE_ANSWER_IMAGE -> json(post("/api/v1/answer-images"),
                    "{\"answer_id\":" + answer + ",\"attachment_id\":" + freeAttachment + "}");
            case DELETE_ANSWER_IMAGE -> delete("/api/v1/answer-images/" + answerImage);
            // Only sent by the outsider: the access check runs before the file is stored.
            case CREATE_ATTACHMENT -> multipart("/api/v1/attachments")
                    .file(new MockMultipartFile("file", "a.txt", "text/plain", "x".getBytes(StandardCharsets.UTF_8)))
                    .param("record_id", String.valueOf(acuteRecord));
            case DELETE_ATTACHMENT -> delete("/api/v1/attachments/" + freeAttachment);
            case CINDU_SESSION -> json(put(sessionPath()),
                    "{\"antihistamine_discontinued\":false,\"corticosteroid_discontinued\":false}");
            case CINDU_ADD_RESULTS -> json(post(sessionPath() + "/results"),
                    "{\"items\":[{\"test_type_id\":" + testType + ",\"result\":\"Am tinh\"}]}");
            case CINDU_UPDATE_RESULT -> json(put("/api/v1/stimulation-test-results/" + stimulationResult),
                    "{\"result\":\"Duong tinh\"}");
            case CINDU_DELETE_RESULT -> delete("/api/v1/stimulation-test-results/" + stimulationResult);
            case UAS7_DAILY_SCORE -> json(put("/api/v1/uas7-scores/" + uasLog), "{\"hss_score\":2}");
        };
    }

    private static AbstractMockHttpServletRequestBuilder<?> json(
            AbstractMockHttpServletRequestBuilder<?> builder, String content) {
        return builder.contentType(MediaType.APPLICATION_JSON).content(content);
    }

    private static String body(MockHttpServletResponse response) throws Exception {
        return response.getContentAsString(StandardCharsets.UTF_8);
    }

    private String sessionPath() {
        return "/api/v1/medical-records/" + chronicRecord + "/exams/" + chronicExam + "/stimulation-test-session";
    }

    private void assignAll(long doctorId) {
        jdbc.update("UPDATE hosobenhan SET ma_bac_si_phu_trach = ? WHERE ma_benh_nhan = ?", doctorId, patientId);
    }

    private Long assignedDoctor(long recordId) {
        return jdbc.queryForObject("SELECT ma_bac_si_phu_trach FROM hosobenhan WHERE ma_ho_so = ?", Long.class, recordId);
    }

    private long insert(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    private long givenPerson() {
        String phone = "09" + String.format("%08d", Math.floorMod(UUID.randomUUID().hashCode(), 100_000_000));
        return insert("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Access Test', ?) RETURNING ma_nguoi", phone);
    }

    private long givenEmployee(long branchId) {
        long id = givenPerson();
        jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", id, branchId);
        return id;
    }

    private String tokenFor(long personId, String role) {
        String username = "access-" + UUID.randomUUID().toString().substring(0, 8);
        long account = insert("INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                + "VALUES (?, (SELECT MIN(ma_vai_tro) FROM vaitro WHERE ten_vai_tro = 'bac_si'), ?, 'x') "
                + "RETURNING ma_tai_khoan", personId, username);
        String phone = jdbc.queryForObject("SELECT so_dien_thoai FROM nguoi WHERE ma_nguoi = ?", String.class, personId);
        return "Bearer " + jwtTokenProvider.generateToken(account, personId, username, phone, role);
    }

    private long givenRecord(String type, String templateId) {
        String subtype = "CAP".equals(type) ? "benhanmaydaycap" : "benhanmaydayman";
        long id = insert("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, ma_mau_phieu) "
                + "VALUES (?, ?, 'in_progress', ?) RETURNING ma_ho_so", patientId, type, templateId);
        jdbc.update("INSERT INTO " + subtype + " (ma_ho_so) VALUES (?)", id);
        return id;
    }

    private long givenExam(long recordId, String type) {
        String subtype = "CAP".equals(type) ? "phienkhamcap" : "phienkhamman";
        long id = insert("INSERT INTO phienkham (ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu) "
                + "VALUES (?, ?, ?, CURRENT_DATE, 1) RETURNING ma_phien_kham", recordId, outsiderId, type);
        jdbc.update("INSERT INTO " + subtype + " (ma_phien_kham) VALUES (?)", id);
        return id;
    }

    private long givenAttachment() {
        return insert("INSERT INTO tepdinhkem (ma_ho_so, ten_tep_goc, duong_dan_luu_tru, loai_phuong_tien, "
                + "phan_loai_muc_dich) VALUES (?, 'a.jpg', ?, 'IMAGE', 'answer_image') RETURNING ma_tep_dinh_kem",
                acuteRecord, "attachments/access-test-" + UUID.randomUUID() + ".jpg");
    }
}
