package com.example.drmayday.features.form;

import com.example.drmayday.features.security.JwtTokenProvider;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full stack tests of the three form record APIs (spec 0009) against PostgreSQL and the real security chain.
 * Every test is transactional, so no record is left behind. The persistence context is flushed and cleared before
 * each request, because all requests of one test share it.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class FormRecordApiIntegrationTest {

    private static final String BASE = "/api/v1/medical_records";

    @Autowired MockMvc mockMvc;
    @Autowired JwtTokenProvider jwtTokenProvider;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired EntityManager em;

    record Caller(String token, long personId, long accountId) {
    }

    private Caller admin;
    private Caller doctor;
    private Caller doctorWithoutProfile;
    private Caller nurse;
    private Caller patient;
    private Caller otherPatient;
    private Caller patientWithoutProfile;

    private String tid;
    private String qText;
    private String qDate;
    private String qNum;
    private String qRadio;
    private String qCheck;
    private String qImg;
    private String qMix;
    private String qLabel;
    private String qDoctorOnly;
    private String qPatientOnly;
    private long optYes;
    private long optNo;

    @BeforeEach
    void setUp() {
        String s = String.valueOf(System.nanoTime() % 100_000_000L) + "00000000";
        long branch = jdbc.queryForObject(
                "INSERT INTO chinhanh (ten_chi_nhanh, dia_chi) VALUES ('Chi nhánh thử', 'Hà Nội') RETURNING ma_chi_nhanh",
                Long.class);
        admin = caller("admin", "0980" + s.substring(0, 6), false, false, branch);
        doctor = caller("bac_si", "0981" + s.substring(1, 7), false, true, branch);
        doctorWithoutProfile = caller("bac_si", "0982" + s.substring(2, 8), false, false, branch);
        nurse = caller("dieu_duong", "0983" + s.substring(0, 6), false, false, branch);
        patient = caller("benh_nhan", "0984" + s.substring(1, 7), true, false, branch);
        otherPatient = caller("benh_nhan", "0985" + s.substring(2, 8), true, false, branch);
        patientWithoutProfile = caller("benh_nhan", "0986" + s.substring(0, 6), false, false, branch);
        buildTemplate();
    }

    private Caller caller(String role, String phone, boolean asPatient, boolean asEmployee, long branch) {
        long personId = jdbc.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Form Record User', ?) RETURNING ma_nguoi",
                Long.class, phone);
        if (asPatient) {
            jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", personId);
        }
        if (asEmployee) {
            jdbc.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)", personId, branch);
        }
        String username = "form-rec-" + personId;
        long accountId = jdbc.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'x') "
                        + "RETURNING ma_tai_khoan",
                Long.class, personId, role, username);
        return new Caller(jwtTokenProvider.generateToken(accountId, personId, username, phone, role), personId, accountId);
    }

    private void buildTemplate() {
        String u = UUID.randomUUID().toString().substring(0, 8);
        tid = "REC_" + u;
        jdbc.update("INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES (?, 'Phiếu thử')", tid);
        long both = section("Chung", "both");
        long doctorSec = section("Bác sĩ", "doctor");
        long patientSec = section("Bệnh nhân", "patient");
        qText = question(both, "t_" + u, "text");
        qDate = question(both, "d_" + u, "date");
        qNum = question(both, "n_" + u, "number");
        qRadio = question(both, "r_" + u, "radio");
        qCheck = question(both, "c_" + u, "checkbox");
        qImg = question(both, "i_" + u, "image_upload");
        qMix = question(both, "m_" + u, "mix_text_image");
        qLabel = question(both, "l_" + u, "label");
        qDoctorOnly = question(doctorSec, "x_" + u, "text");
        qPatientOnly = question(patientSec, "p_" + u, "text");
        optYes = option(qRadio, "YES", true);
        optNo = option(qRadio, "NO", false);
        option(qCheck, "A", false);
        option(qCheck, "B", true);
    }

    private long section(String title, String filledBy) {
        return jdbc.queryForObject("INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de, nguoi_dien) VALUES (?, ?, ?) "
                + "RETURNING ma_phan", Long.class, tid, title, filledBy);
    }

    private String question(long section, String id, String type) {
        jdbc.update("INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi) VALUES (?, ?, 'Hỏi', ?)",
                id, section, type);
        return id;
    }

    private long option(String question, String value, boolean extra) {
        return jdbc.queryForObject("INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, "
                + "cho_nhap_them) VALUES (?, ?, ?, ?) RETURNING ma_lua_chon", Long.class, question, value, value, extra);
    }

    // ── Request helpers ──

    private ResultActions send(MockHttpServletRequestBuilder request, Caller caller, String body) throws Exception {
        em.flush();
        em.clear();
        if (caller != null) {
            request.header("Authorization", "Bearer " + caller.token());
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private String createBody(String template, String type, Long patientId, String answers) {
        return "{\"template_id\":\"" + template + "\",\"loai_benh_an\":\"" + type + "\""
                + (patientId == null ? "" : ",\"patient_id\":" + patientId)
                + (answers == null ? "" : ",\"answers\":" + answers) + "}";
    }

    private ResultActions create(Caller caller, Long patientId, String answers) throws Exception {
        return send(post(BASE), caller, createBody(tid, "CAP", patientId, answers));
    }

    private long createRecord(Caller caller, Long patientId) throws Exception {
        String body = create(caller, patientId, null).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).path("data").path("medical_record_id").asLong();
    }

    private ResultActions putAnswers(long recordId, Caller caller, String answers) throws Exception {
        return send(put(BASE + "/" + recordId + "/answers"), caller, "{\"answers\":" + answers + "}");
    }

    private ResultActions read(String recordId, Caller caller) throws Exception {
        return send(get(BASE + "/" + recordId + "/answers"), caller, null);
    }

    private static String item(String question, String option, String text, String value) {
        StringBuilder sb = new StringBuilder("{\"question_id\":\"" + question + "\"");
        if (option != null) sb.append(",\"question_option_id\":").append(option);
        if (text != null) sb.append(",\"answer_text\":").append(text);
        if (value != null) sb.append(",\"answer_value\":").append(value);
        return sb.append("}").toString();
    }

    private static String list(String... items) {
        return "[" + String.join(",", items) + "]";
    }

    private int count(String table, String where, Object... args) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + where, Integer.class, args);
    }

    private JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    // ── Create ──

    @Nested
    @DisplayName("MEDICAL_RECORDS_CREATE_FORM_RECORD")
    class CreateFormRecord {

        @Test
        @DisplayName("[Happy Path] Bác sĩ tạo hồ sơ CAP theo mẫu, nhận 201 và dòng subtype rỗng")
        void doctorCreates() throws Exception {
            create(doctor, patient.personId(), null)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.patient_id").value(patient.personId()))
                    .andExpect(jsonPath("$.data.record_type").value("CAP"))
                    .andExpect(jsonPath("$.data.template_id").value(tid))
                    .andExpect(jsonPath("$.data.assigned_doctor_id").value(doctor.personId()))
                    .andExpect(jsonPath("$.data.created_by").value(doctor.accountId()))
                    .andExpect(jsonPath("$.data.status").value("in_progress"))
                    .andExpect(jsonPath("$.data.instructions").doesNotExist())
                    .andExpect(jsonPath("$.data.created_at").isNotEmpty());
            assertEquals(1, count("hosobenhan", "ma_mau_phieu = ?", tid));
            assertEquals(1, count("benhanmaydaycap",
                    "ma_ho_so IN (SELECT ma_ho_so FROM hosobenhan WHERE ma_mau_phieu = ?)", tid));
        }

        @Test
        @DisplayName("[Happy Path] Hồ sơ MAN tạo dòng subtype mạn tính")
        void chronicSubtype() throws Exception {
            send(post(BASE), doctor, createBody(tid, "MAN", patient.personId(), null)).andExpect(status().isCreated());
            assertEquals(1, count("benhanmaydayman",
                    "ma_ho_so IN (SELECT ma_ho_so FROM hosobenhan WHERE ma_mau_phieu = ?)", tid));
        }

        @Test
        @DisplayName("[Alternate Path] Bệnh nhân tạo cho chính mình, bỏ qua patient_id trong body, không có bác sĩ phụ trách")
        void patientCreatesForSelf() throws Exception {
            create(patient, otherPatient.personId(), null)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.patient_id").value(patient.personId()))
                    .andExpect(jsonPath("$.data.status").value("pending"))
                    .andExpect(jsonPath("$.data.assigned_doctor_id").doesNotExist());
        }

        @Test
        @DisplayName("[Alternate Path] Admin tạo với patient_id, không có bác sĩ phụ trách")
        void adminCreates() throws Exception {
            create(admin, patient.personId(), null)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.assigned_doctor_id").doesNotExist())
                    .andExpect(jsonPath("$.data.created_by").value(admin.accountId()));
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ hoặc admin thiếu patient_id bị 400")
        void missingPatientId() throws Exception {
            create(doctor, null, null).andExpect(status().isBadRequest());
            create(admin, null, null).andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] patient_id không tồn tại hoặc tài khoản bệnh nhân chưa có hồ sơ bệnh nhân bị 404")
        void patientNotFound() throws Exception {
            create(doctor, 999_999_999L, null).andExpect(status().isNotFound());
            create(patientWithoutProfile, null, null).andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] Tài khoản bác sĩ chưa có hồ sơ nhân viên bị 404")
        void doctorWithoutEmployee() throws Exception {
            create(doctorWithoutProfile, patient.personId(), null).andExpect(status().isNotFound());
            assertEquals(0, count("hosobenhan", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Alternate Path] Bệnh nhân tạo hồ sơ MẠN không có mẫu: 201, hồ sơ trơn kèm dòng subtype mạn tính")
        void patientCreatesChronicWithoutTemplate() throws Exception {
            long id = body(send(post(BASE), patient, "{\"loai_benh_an\":\"MAN\"}")
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.patient_id").value(patient.personId()))
                    .andExpect(jsonPath("$.data.record_type").value("MAN"))
                    .andExpect(jsonPath("$.data.template_id").doesNotExist()))
                    .path("data").path("medical_record_id").asLong();
            assertEquals(1, count("hosobenhan", "ma_ho_so = ? AND ma_mau_phieu IS NULL", id));
            assertEquals(1, count("benhanmaydayman", "ma_ho_so = ?", id));
        }

        @Test
        @DisplayName("[Unhappy Path] Không có mẫu mà gửi kèm câu trả lời bị 400 và không tạo hồ sơ")
        void answersWithoutTemplate() throws Exception {
            send(post(BASE), patient, "{\"loai_benh_an\":\"MAN\",\"answers\":"
                    + list(item("q", null, "\"x\"", null)) + "}")
                    .andExpect(status().isBadRequest());
            assertEquals(0, count("hosobenhan", "ma_benh_nhan = ?", patient.personId()));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu loai_benh_an, hoặc loai_benh_an sai giá trị, bị 400")
        void badFields() throws Exception {
            send(post(BASE), doctor, "{\"template_id\":\"" + tid + "\",\"patient_id\":" + patient.personId() + "}")
                    .andExpect(status().isBadRequest());
            send(post(BASE), doctor, createBody(tid, "XYZ", patient.personId(), null))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại bị 404, mẫu đã ngừng dùng bị 409 và không ghi gì")
        void templateProblems() throws Exception {
            send(post(BASE), doctor, createBody("NOPE_" + tid, "CAP", patient.personId(), null))
                    .andExpect(status().isNotFound());
            jdbc.update("UPDATE mauphieukham SET dang_hoat_dong = FALSE WHERE ma_mau_phieu = ?", tid);
            create(doctor, patient.personId(), null).andExpect(status().isConflict());
            assertEquals(0, count("hosobenhan", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân đã có hồ sơ đang mở (theo mẫu hoặc cố định) bị 409")
        void openRecordBlocks() throws Exception {
            createRecord(doctor, patient.personId());
            create(doctor, patient.personId(), null).andExpect(status().isConflict());

            em.flush();
            jdbc.update("UPDATE hosobenhan SET trang_thai = 'completed' WHERE ma_benh_nhan = ?", patient.personId());
            jdbc.update("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai) VALUES (?, 'MAN', 'draft')",
                    patient.personId());
            create(doctor, patient.personId(), null).andExpect(status().isConflict());
        }

        @Test
        @DisplayName("[Happy Path] Tạo kèm câu trả lời ban đầu thì ghi từng câu với người trả lời là người gọi")
        void createsWithAnswers() throws Exception {
            create(doctor, patient.personId(), list(
                    item(qText, null, "\"Xin chào\"", null),
                    item(qRadio, String.valueOf(optYes), "\"ghi rõ\"", null),
                    item(qCheck, null, null, "[\"A\",\"B\"]"),
                    item(qNum, null, null, "12.5")))
                    .andExpect(status().isCreated());
            assertEquals(4, count("cautraloi", "ma_nguoi_tra_loi = ?", doctor.accountId()));
        }

        @Test
        @DisplayName("[Unhappy Path] Một câu trả lời sai thì không có hồ sơ, subtype hay câu trả lời nào được ghi")
        void badAnswerWritesNothing() throws Exception {
            create(doctor, patient.personId(), list(
                    item(qText, null, "\"ok\"", null),
                    item(qNum, null, "\"abc\"", null)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(containsString(qNum)));
            assertEquals(0, count("hosobenhan", "ma_mau_phieu = ?", tid));
            assertEquals(0, count("cautraloi", "ma_cau_hoi = ?", qText));
        }

        @Test
        @DisplayName("[Unhappy Path] Câu trả lời sai vẫn được báo 400 dù bệnh nhân đã có hồ sơ mở")
        void badAnswerBeforeOpenRecord() throws Exception {
            createRecord(doctor, patient.personId());
            create(doctor, patient.personId(), list(item(qNum, null, "\"abc\"", null)))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân điền vào phần của bác sĩ bị 403 và không có hồ sơ nào được tạo")
        void patientIntoDoctorSection() throws Exception {
            create(patient, null, list(item(qDoctorOnly, null, "\"x\"", null))).andExpect(status().isForbidden());
            assertEquals(0, count("hosobenhan", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Điều dưỡng bị 403, không token bị 401")
        void authFailures() throws Exception {
            create(nurse, patient.personId(), null).andExpect(status().isForbidden());
            create(null, patient.personId(), null).andExpect(status().isUnauthorized());
        }
    }

    // ── Upsert ──

    @Nested
    @DisplayName("MEDICAL_RECORDS_UPSERT_ANSWERS")
    class UpsertAnswers {

        @Test
        @DisplayName("[Happy Path] Thêm mới rồi ghi đè giữ nguyên dòng, câu không có trong request không bị đổi, người trả lời chuyển sang người ghi sau")
        void insertThenOverwrite() throws Exception {
            long record = createRecord(doctor, patient.personId());
            putAnswers(record, patient, list(item(qText, null, "\"một\"", null), item(qNum, null, null, "3")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.count").value(2));
            em.flush();
            long answerId = jdbc.queryForObject(
                    "SELECT ma_cau_tra_loi FROM cautraloi WHERE ma_ho_so = ? AND ma_cau_hoi = ?", Long.class, record, qText);

            putAnswers(record, doctor, list(item(qText, null, "\"hai\"", null))).andExpect(status().isOk());
            em.flush();
            assertEquals(2, count("cautraloi", "ma_ho_so = ?", record));
            assertEquals(1, count("cautraloi", "ma_cau_tra_loi = ? AND noi_dung_tra_loi = 'hai' AND ma_nguoi_tra_loi = ?",
                    answerId, doctor.accountId()));
            assertEquals(1, count("cautraloi", "ma_ho_so = ? AND ma_cau_hoi = ? AND ma_nguoi_tra_loi = ?",
                    record, qNum, patient.accountId()));
        }

        @Test
        @DisplayName("[Happy Path] Radio lưu giá trị lựa chọn, checkbox lưu mảng, đọc lại đúng kiểu JSON và theo thứ tự id")
        void storedShapes() throws Exception {
            long record = createRecord(doctor, patient.personId());
            putAnswers(record, doctor, list(
                    item(qRadio, String.valueOf(optYes), "\"ghi chú\"", null),
                    item(qCheck, null, null, "[\"A\",\"B\"]"),
                    item(qNum, null, null, "12.5"),
                    item(qDate, null, "\"2026-02-28\"", null),
                    item(qText, null, "\"Tiếng Việt có dấu\"", null))).andExpect(status().isOk());

            JsonNode answers = body(read(String.valueOf(record), doctor).andExpect(status().isOk())).path("data");
            assertEquals(5, answers.size());
            for (JsonNode a : answers) {
                String q = a.path("question_id").asString();
                if (q.equals(qRadio)) {
                    assertEquals("YES", a.path("answer_value").asString());
                    assertEquals(optYes, a.path("question_option_id").asLong());
                    assertEquals("ghi chú", a.path("answer_text").asString());
                } else if (q.equals(qCheck)) {
                    assertEquals("[\"A\",\"B\"]", a.path("answer_value").toString());
                } else if (q.equals(qNum)) {
                    assertEquals(true, a.path("answer_value").isNumber());
                    assertEquals(12.5, a.path("answer_value").doubleValue());
                } else if (q.equals(qText)) {
                    assertEquals("Tiếng Việt có dấu", a.path("answer_text").asString());
                }
            }
            for (int i = 1; i < answers.size(); i++) {
                assertEquals(true, answers.get(i).path("id").asLong() > answers.get(i - 1).path("id").asLong());
            }
        }

        @Test
        @DisplayName("[Happy Path] Item không có giá trị xóa câu trả lời và liên kết ảnh, hoặc không làm gì khi chưa có")
        void emptyItemDeletes() throws Exception {
            long record = createRecord(doctor, patient.personId());
            putAnswers(record, doctor, list(item(qText, null, "\"x\"", null))).andExpect(status().isOk());
            em.flush();
            long answerId = jdbc.queryForObject("SELECT ma_cau_tra_loi FROM cautraloi WHERE ma_ho_so = ?", Long.class, record);
            long file = jdbc.queryForObject("INSERT INTO tepdinhkem (ma_ho_so, ten_tep_goc, duong_dan_luu_tru) "
                    + "VALUES (?, 'a.png', 'a.png') RETURNING ma_tep_dinh_kem", Long.class, record);
            jdbc.update("INSERT INTO anhcautraloi (ma_cau_tra_loi, ma_tep_dinh_kem) VALUES (?, ?)", answerId, file);

            putAnswers(record, doctor, list(item(qText, null, null, null), item(qNum, null, null, null)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.count").value(2));
            em.flush();
            assertEquals(0, count("cautraloi", "ma_ho_so = ?", record));
            assertEquals(0, count("anhcautraloi", "ma_cau_tra_loi = ?", answerId));
        }

        @Test
        @DisplayName("[Alternate Path] image_upload tạo dòng rỗng rồi giữ nguyên, mix_text_image không có chữ giữ dòng và xóa chữ")
        void imageRows() throws Exception {
            long record = createRecord(doctor, patient.personId());
            putAnswers(record, doctor, list(item(qImg, null, null, null), item(qMix, null, null, null)))
                    .andExpect(status().isOk());
            em.flush();
            assertEquals(2, count("cautraloi", "ma_ho_so = ?", record));

            putAnswers(record, doctor, list(item(qMix, null, "\"có chữ\"", null))).andExpect(status().isOk());
            putAnswers(record, patient, list(item(qImg, null, null, null), item(qMix, null, null, null)))
                    .andExpect(status().isOk());
            em.flush();
            assertEquals(2, count("cautraloi", "ma_ho_so = ?", record));
            assertEquals(1, count("cautraloi",
                    "ma_ho_so = ? AND ma_cau_hoi = ? AND noi_dung_tra_loi IS NULL AND ma_nguoi_tra_loi = ?",
                    record, qMix, patient.accountId()));
            assertEquals(1, count("cautraloi", "ma_ho_so = ? AND ma_cau_hoi = ? AND ma_nguoi_tra_loi = ?",
                    record, qImg, doctor.accountId()));
        }

        @Test
        @DisplayName("[Unhappy Path] Mỗi quy tắc về dạng câu trả lời bị 400 kèm mã câu hỏi và không ghi gì")
        void shapeRules() throws Exception {
            long record = createRecord(doctor, patient.personId());
            List<String> bad = List.of(
                    item("NOPE", null, "\"x\"", null),
                    item(qLabel, null, "\"x\"", null),
                    item(qText, null, "\"x\"", "1"),
                    item(qNum, null, null, "\"5\""),
                    item(qNum, null, "\"5\"", null),
                    item(qDate, null, "\"2026-02-30\"", null),
                    item(qDate, null, "\"28/02/2026\"", null),
                    item(qRadio, String.valueOf(optYes + 100_000), null, null),
                    item(qRadio, null, "\"chỉ chữ\"", null),
                    item(qRadio, String.valueOf(optNo), "\"không cho nhập\"", null),
                    item(qRadio, String.valueOf(optYes), null, "[\"A\"]"),
                    item(qCheck, null, null, "[\"A\",\"A\"]"),
                    item(qCheck, null, null, "[\"Z\"]"),
                    item(qCheck, null, null, "[1]"),
                    item(qCheck, null, null, "\"A\""),
                    item(qCheck, null, "\"chữ\"", "[\"A\"]"),
                    item(qImg, null, "\"x\"", null),
                    item(qMix, null, null, "1"));
            for (String badItem : bad) {
                putAnswers(record, doctor, list(item(qPatientOnly, null, "\"ghi thử\"", null), badItem))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.message").value(containsString("câu hỏi")));
            }
            em.flush();
            assertEquals(0, count("cautraloi", "ma_ho_so = ?", record));
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi của mẫu khác bị 400")
        void questionOfAnotherTemplate() throws Exception {
            long record = createRecord(doctor, patient.personId());
            String home = tid;
            buildTemplate();
            String foreign = qText;
            tid = home;
            putAnswers(record, doctor, list(item(foreign, null, "\"x\"", null))).andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ đã hoàn tất bị 409, đã hủy bị 409, draft và in_progress được ghi")
        void statusGates() throws Exception {
            long record = createRecord(doctor, patient.personId());
            String ok = list(item(qText, null, "\"x\"", null));
            for (String open : List.of("draft", "in_progress", "pending")) {
                em.flush();
                jdbc.update("UPDATE hosobenhan SET trang_thai = ? WHERE ma_ho_so = ?", open, record);
                putAnswers(record, doctor, ok).andExpect(status().isOk());
            }
            em.flush();
            jdbc.update("UPDATE hosobenhan SET trang_thai = 'completed' WHERE ma_ho_so = ?", record);
            putAnswers(record, doctor, ok).andExpect(status().isConflict());
            jdbc.update("UPDATE hosobenhan SET trang_thai = 'cancelled' WHERE ma_ho_so = ?", record);
            putAnswers(record, doctor, ok).andExpect(status().isConflict());
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ cố định (không theo mẫu) bị 400")
        void fixedRecord() throws Exception {
            long fixed = jdbc.queryForObject("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an) VALUES (?, 'MAN') "
                    + "RETURNING ma_ho_so", Long.class, patient.personId());
            jdbc.update("INSERT INTO benhanmaydayman (ma_ho_so) VALUES (?)", fixed);
            putAnswers(fixed, doctor, list(item(qText, null, "\"x\"", null))).andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] answers thiếu, rỗng, quá 200 phần tử, trùng question_id hoặc thiếu question_id bị 400")
        void limits() throws Exception {
            long record = createRecord(doctor, patient.personId());
            send(put(BASE + "/" + record + "/answers"), doctor, "{}").andExpect(status().isBadRequest());
            send(put(BASE + "/" + record + "/answers"), doctor, "{\"answers\":null}").andExpect(status().isBadRequest());
            putAnswers(record, doctor, "[]").andExpect(status().isBadRequest());
            putAnswers(record, doctor, "[null]").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("1001"));
            String many = list(IntStream.range(0, 201).mapToObj(i -> item(qText, null, "\"x\"", null)).toArray(String[]::new));
            putAnswers(record, doctor, many).andExpect(status().isBadRequest());
            putAnswers(record, doctor, list(item(qText, null, "\"a\"", null), item(qText, null, "\"b\"", null)))
                    .andExpect(status().isBadRequest());
            putAnswers(record, doctor, "[{\"answer_text\":\"x\"}]").andExpect(status().isBadRequest());
            em.flush();
            assertEquals(0, count("cautraloi", "ma_ho_so = ?", record));
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân ghi vào hồ sơ người khác bị 403, vào phần của bác sĩ bị 403, bác sĩ vào phần bệnh nhân thì được")
        void permissions() throws Exception {
            long record = createRecord(doctor, patient.personId());
            putAnswers(record, otherPatient, list(item(qText, null, "\"x\"", null))).andExpect(status().isForbidden());
            putAnswers(record, patient, list(item(qDoctorOnly, null, "\"x\"", null))).andExpect(status().isForbidden());
            em.flush();
            assertEquals(0, count("cautraloi", "ma_ho_so = ?", record));
            putAnswers(record, doctor, list(item(qPatientOnly, null, "\"x\"", null))).andExpect(status().isOk());
            putAnswers(record, patient, list(item(qPatientOnly, null, "\"y\"", null))).andExpect(status().isOk());
            putAnswers(record, nurse, list(item(qText, null, "\"x\"", null))).andExpect(status().isForbidden());
            putAnswers(record, null, list(item(qText, null, "\"x\"", null))).andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ không tồn tại hoặc id không phải số bị 404")
        void unknownRecord() throws Exception {
            putAnswers(999_999_999L, doctor, list(item(qText, null, "\"x\"", null))).andExpect(status().isNotFound());
            send(put(BASE + "/abc/answers"), doctor, "{\"answers\":" + list(item(qText, null, "\"x\"", null)) + "}")
                    .andExpect(status().isNotFound());
        }
    }

    // ── Read ──

    @Nested
    @DisplayName("MEDICAL_RECORDS_GET_ANSWERS")
    class GetAnswers {

        @Test
        @DisplayName("[Happy Path] Hồ sơ mới chưa có câu trả lời trả mảng rỗng, bệnh nhân chủ hồ sơ đọc được")
        void emptyThenOwner() throws Exception {
            long record = createRecord(doctor, patient.personId());
            read(String.valueOf(record), patient).andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.length()").value(0));
        }

        @Test
        @DisplayName("[Alternate Path] Hồ sơ cố định trả mảng rỗng")
        void fixedRecordIsEmpty() throws Exception {
            long fixed = jdbc.queryForObject("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an) VALUES (?, 'MAN') "
                    + "RETURNING ma_ho_so", Long.class, patient.personId());
            read(String.valueOf(fixed), admin).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân đọc hồ sơ người khác bị 403, điều dưỡng bị 403, không token bị 401")
        void permissions() throws Exception {
            long record = createRecord(doctor, patient.personId());
            read(String.valueOf(record), otherPatient).andExpect(status().isForbidden());
            read(String.valueOf(record), nurse).andExpect(status().isForbidden());
            read(String.valueOf(record), null).andExpect(status().isUnauthorized());
            read(String.valueOf(record), admin).andExpect(status().isOk());
        }

        @Test
        @DisplayName("[Unhappy Path] Hồ sơ không tồn tại hoặc id không phải số bị 404")
        void unknownRecord() throws Exception {
            read("999999999", doctor).andExpect(status().isNotFound());
            read("abc", doctor).andExpect(status().isNotFound());
        }
    }
}
