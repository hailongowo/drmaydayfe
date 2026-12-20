package com.example.drmayday.features.form;

import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.security.JwtTokenProvider;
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

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full stack tests of the edit and delete APIs for sections and questions (spec 0010) against PostgreSQL and the
 * real security chain. Every test is transactional, so nothing is left behind.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class FormTemplateEditApiIntegrationTest {

    private static final String BASE = "/api/v1/templates";

    @Autowired MockMvc mockMvc;
    @Autowired JwtTokenProvider jwtTokenProvider;
    @Autowired JdbcTemplate jdbc;

    private String adminToken;
    private String doctorToken;
    private String nurseToken;
    private String patientToken;
    private String tid;

    @BeforeEach
    void setUp() {
        String suffix = String.valueOf(System.nanoTime() % 1_000_000_000L);
        adminToken = tokenFor("admin", "0970" + suffix.substring(0, 6));
        doctorToken = tokenFor("bac_si", "0971" + suffix.substring(0, 6));
        nurseToken = tokenFor("dieu_duong", "0972" + suffix.substring(0, 6));
        patientToken = tokenFor("benh_nhan", "0973" + suffix.substring(0, 6));
        tid = "TMPL_" + UUID.randomUUID().toString().substring(0, 8);
        jdbc.update("INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES (?, 'Phiếu sửa xóa')", tid);
    }

    private String tokenFor(String role, String phone) {
        long personId = jdbc.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Template Edit User', ?) RETURNING ma_nguoi",
                Long.class, phone);
        String username = "tmpl-edit-" + personId;
        long accountId = jdbc.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = ?), ?, 'x') "
                        + "RETURNING ma_tai_khoan",
                Long.class, personId, role, username);
        return jwtTokenProvider.generateToken(accountId, personId, username, phone, role);
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String token, String body) throws Exception {
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private long addSection(String title, int order, boolean required, String filledBy) {
        return jdbc.queryForObject(
                "INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de, thu_tu, bat_buoc, nguoi_dien) VALUES (?, ?, ?, ?, ?) "
                        + "RETURNING ma_phan", Long.class, tid, title, order, required, filledBy);
    }

    private String addQuestion(long sectionId, String type, String parentId) {
        String id = "Q_" + UUID.randomUUID().toString().substring(0, 8);
        jdbc.update("INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, thu_tu, ma_cau_hoi_cha) "
                + "VALUES (?, ?, 'Hỏi', ?, 1, ?)", id, sectionId, type, parentId);
        return id;
    }

    private long addOption(String questionId, String value) {
        return jdbc.queryForObject("INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu) "
                + "VALUES (?, ?, ?, 1) RETURNING ma_lua_chon", Long.class, questionId, "Nhãn " + value, value);
    }

    private long addRecord() {
        long personId = jdbc.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Record Owner', ?) RETURNING ma_nguoi",
                Long.class, "0974" + String.valueOf(System.nanoTime() % 1_000_000_000L).substring(0, 6));
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", personId);
        return jdbc.queryForObject("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, ma_mau_phieu) "
                + "VALUES (?, 'MAN', 'draft', ?) RETURNING ma_ho_so", Long.class, personId, tid);
    }

    /** Stores a text answer, so the question counts as answered. */
    private void addTextAnswer(String questionId) {
        jdbc.update("INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, noi_dung_tra_loi) VALUES (?, ?, 'x')",
                addRecord(), questionId);
    }

    private long addRadioAnswer(String questionId, long optionId, String value) {
        return jdbc.queryForObject("INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, ma_lua_chon, gia_tri_tra_loi) "
                + "VALUES (?, ?, ?, to_jsonb(?::text)) RETURNING ma_cau_tra_loi", Long.class,
                addRecord(), questionId, optionId, value);
    }

    private long addCheckboxAnswer(String questionId, String jsonArray) {
        return jdbc.queryForObject("INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, gia_tri_tra_loi) "
                + "VALUES (?, ?, ?::jsonb) RETURNING ma_cau_tra_loi", Long.class, addRecord(), questionId, jsonArray);
    }

    /** An answer to the question with one attached image that stores the given choice value. */
    private void addImageAnswer(String questionId, String optionValue) {
        long answerId = jdbc.queryForObject("INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi) VALUES (?, ?) "
                + "RETURNING ma_cau_tra_loi", Long.class, addRecord(), questionId);
        long recordId = jdbc.queryForObject("SELECT ma_ho_so FROM cautraloi WHERE ma_cau_tra_loi = ?", Long.class, answerId);
        long fileId = jdbc.queryForObject("INSERT INTO tepdinhkem (ma_ho_so, ten_tep_goc, duong_dan_luu_tru) "
                + "VALUES (?, 'a.jpg', ?) RETURNING ma_tep_dinh_kem", Long.class, recordId,
                "edit/" + UUID.randomUUID() + ".jpg");
        jdbc.update("INSERT INTO anhcautraloi (ma_cau_tra_loi, ma_tep_dinh_kem, gia_tri_lua_chon) VALUES (?, ?, ?)",
                answerId, fileId, optionValue);
    }

    private Map<String, Object> questionRow(String questionId) {
        return jdbc.queryForMap("SELECT * FROM cauhoimauphieu WHERE ma_cau_hoi = ?", questionId);
    }

    private String optionValues(String questionId) {
        return String.join(",", jdbc.queryForList(
                "SELECT gia_tri_lua_chon FROM luachoncauhoi WHERE ma_cau_hoi = ? ORDER BY ma_lua_chon",
                String.class, questionId));
    }

    private ResultActions putQuestion(String questionId, String body) throws Exception {
        return send(put(BASE + "/questions/" + questionId), adminToken, body);
    }

    private int count(String table, String where, Object... args) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + where, Integer.class, args);
    }

    private Map<String, Object> sectionRow(long sectionId) {
        return jdbc.queryForMap("SELECT * FROM phanmauphieu WHERE ma_phan = ?", sectionId);
    }

    @Nested
    @DisplayName("TEMPLATES_UPDATE_SECTION")
    class UpdateSection {

        @Test
        @DisplayName("[Happy Path] Sửa một phần các trường, trường không gửi giữ nguyên và trả đúng dạng sec01")
        void partialEdit() throws Exception {
            long id = addSection("Phần cũ", 3, true, "doctor");
            send(put(BASE + "/sections/" + id), adminToken, "{\"title\":\"  Phần mới  \",\"order\":7}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.message").value("Cập nhật phần của mẫu phiếu thành công"))
                    .andExpect(jsonPath("$.data.section_id").value(id))
                    .andExpect(jsonPath("$.data.template_id").value(tid))
                    .andExpect(jsonPath("$.data.title").value("Phần mới"))
                    .andExpect(jsonPath("$.data.order").value(7))
                    .andExpect(jsonPath("$.data.is_required").value(true))
                    .andExpect(jsonPath("$.data.filled_by").value("doctor"));
            assertEquals("Phần mới", sectionRow(id).get("tieu_de"));
            assertEquals("doctor", sectionRow(id).get("nguoi_dien"));
        }

        @Test
        @DisplayName("[Happy Path] Sửa được cả bốn trường trong một lần gọi")
        void fullEdit() throws Exception {
            long id = addSection("Phần cũ", 3, true, "doctor");
            send(put(BASE + "/sections/" + id), adminToken,
                    "{\"title\":\"X\",\"order\":0,\"is_required\":false,\"filled_by\":\"patient\"}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.order").value(0))
                    .andExpect(jsonPath("$.data.is_required").value(false))
                    .andExpect(jsonPath("$.data.filled_by").value("patient"));
        }

        @Test
        @DisplayName("[Alternate Path] Body rỗng không đổi gì và trả phần hiện tại, section_id và template_id trong body bị bỏ qua")
        void emptyBodyChangesNothing() throws Exception {
            long id = addSection("Giữ", 2, false, "both");
            send(put(BASE + "/sections/" + id), adminToken, "{}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.title").value("Giữ"));
            send(put(BASE + "/sections/" + id), adminToken,
                    "{\"section_id\":999999,\"template_id\":\"KHAC\",\"title\":\"Giữ 2\"}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.section_id").value(id))
                    .andExpect(jsonPath("$.data.template_id").value(tid));
            assertEquals(tid, sectionRow(id).get("ma_mau_phieu"));
        }

        @Test
        @DisplayName("[Unhappy Path] Giá trị null tường minh ở bất kỳ trường nào trả 400 và không ghi gì")
        void explicitNullRefused() throws Exception {
            long id = addSection("Giữ", 2, true, "both");
            for (String field : new String[]{"title", "order", "is_required", "filled_by"}) {
                send(put(BASE + "/sections/" + id), adminToken, "{\"" + field + "\":null}")
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.message").value("Trường " + field + " không được để null"));
            }
            assertEquals("Giữ", sectionRow(id).get("tieu_de"));
            assertEquals(2, sectionRow(id).get("thu_tu"));
        }

        @Test
        @DisplayName("[Unhappy Path] Tiêu đề trống, quá dài, thứ tự âm, filled_by sai trả 400 với thông báo cụ thể")
        void invalidValuesRefused() throws Exception {
            long id = addSection("Giữ", 2, true, "both");
            send(put(BASE + "/sections/" + id), adminToken, "{\"title\":\"   \"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Tiêu đề phần không được để trống"));
            send(put(BASE + "/sections/" + id), adminToken, "{\"title\":\"" + "a".repeat(256) + "\"}")
                    .andExpect(status().isBadRequest());
            send(put(BASE + "/sections/" + id), adminToken, "{\"order\":-1}")
                    .andExpect(status().isBadRequest());
            send(put(BASE + "/sections/" + id), adminToken, "{\"filled_by\":\"nurse\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Người điền phải là patient, doctor hoặc both"));
            assertEquals("Giữ", sectionRow(id).get("tieu_de"));
            assertEquals("both", sectionRow(id).get("nguoi_dien"));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã phần không tồn tại trả 404 TEMPLATE_SECTION_NOT_FOUND")
        void unknownSection() throws Exception {
            send(put(BASE + "/sections/999999999"), adminToken, "{\"title\":\"X\"}")
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Alternate Path] Phần đã có câu trả lời vẫn đổi được filled_by và câu trả lời cũ còn nguyên, mẫu tắt và đã có hồ sơ vẫn sửa được")
        void answeredSectionAndUsedTemplate() throws Exception {
            jdbc.update("UPDATE mauphieukham SET dang_hoat_dong = FALSE WHERE ma_mau_phieu = ?", tid);
            long id = addSection("Phần", 1, false, "both");
            String q = addQuestion(id, "text", null);
            addTextAnswer(q);
            send(put(BASE + "/sections/" + id), adminToken, "{\"filled_by\":\"doctor\"}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.filled_by").value("doctor"));
            assertEquals("doctor", sectionRow(id).get("nguoi_dien"));
            assertEquals(1, count("cautraloi", "ma_cau_hoi = ?", q));
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ, điều dưỡng và bệnh nhân bị chặn 403, không token trả 401 và dữ liệu không đổi")
        void authorization() throws Exception {
            long id = addSection("Giữ", 1, false, "both");
            for (String token : new String[]{doctorToken, nurseToken, patientToken}) {
                send(put(BASE + "/sections/" + id), token, "{\"title\":\"Đổi\"}")
                        .andExpect(status().isForbidden());
            }
            send(put(BASE + "/sections/" + id), null, "{\"title\":\"Đổi\"}").andExpect(status().isUnauthorized());
            assertEquals("Giữ", sectionRow(id).get("tieu_de"));
        }
    }
    @Nested
    @DisplayName("TEMPLATES_DELETE_QUESTION")
    class DeleteQuestion {

        @Test
        @DisplayName("[Happy Path] Xóa câu hỏi chưa ai trả lời kèm các lựa chọn, trả 200 với data rỗng")
        void deletesUnanswered() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String q = addQuestion(sec, "radio", null);
            addOption(q, "A");
            addOption(q, "B");
            send(delete(BASE + "/questions/" + q), adminToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.message").value("Xóa câu hỏi thành công"))
                    .andExpect(jsonPath("$.data").isEmpty());
            assertEquals(0, count("cauhoimauphieu", "ma_cau_hoi = ?", q));
            assertEquals(0, count("luachoncauhoi", "ma_cau_hoi = ?", q));
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi đã có câu trả lời trả 409 và câu trả lời vẫn còn")
        void refusesAnswered() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String q = addQuestion(sec, "text", null);
            addTextAnswer(q);
            send(delete(BASE + "/questions/" + q), adminToken, null)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value(ErrorCode.QUESTION_HAS_ANSWERS.getMessage()));
            assertEquals(1, count("cautraloi", "ma_cau_hoi = ?", q));
            assertEquals(1, count("cauhoimauphieu", "ma_cau_hoi = ?", q));
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi đang là cha của câu hỏi khác trả 409 và nêu tên câu con có mã nhỏ nhất")
        void refusesParent() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String parent = addQuestion(sec, "radio", null);
            long other = addSection("Q", 2, false, "both");
            String childB = addQuestion(other, "text", parent);
            String childA = addQuestion(sec, "text", parent);
            String lowest = childA.compareTo(childB) < 0 ? childA : childB;
            send(delete(BASE + "/questions/" + parent), adminToken, null)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value(ErrorCode.QUESTION_HAS_CHILDREN.getCode()))
                    .andExpect(jsonPath("$.message").value("Câu hỏi đang là câu hỏi cha của câu hỏi " + lowest));
            assertEquals(1, count("cauhoimauphieu", "ma_cau_hoi = ?", parent));
        }

        @Test
        @DisplayName("[Unhappy Path] Vừa đã trả lời vừa là cha thì lỗi đã trả lời được ưu tiên")
        void answersWinOverChildren() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String parent = addQuestion(sec, "text", null);
            addQuestion(sec, "text", parent);
            addTextAnswer(parent);
            send(delete(BASE + "/questions/" + parent), adminToken, null)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value(ErrorCode.QUESTION_HAS_ANSWERS.getMessage()));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã câu hỏi không tồn tại trả 404")
        void unknownQuestion() throws Exception {
            send(delete(BASE + "/questions/KHONG_CO_" + tid), adminToken, null)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Alternate Path] Xóa được câu hỏi của mẫu đã tắt hoặc mẫu đã có hồ sơ dùng")
        void worksOnUsedTemplate() throws Exception {
            jdbc.update("UPDATE mauphieukham SET dang_hoat_dong = FALSE WHERE ma_mau_phieu = ?", tid);
            addRecord();
            long sec = addSection("P", 1, false, "both");
            String q = addQuestion(sec, "text", null);
            send(delete(BASE + "/questions/" + q), adminToken, null).andExpect(status().isOk());
            assertEquals(0, count("cauhoimauphieu", "ma_cau_hoi = ?", q));
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ, điều dưỡng, bệnh nhân bị chặn 403 và không token trả 401")
        void authorization() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String q = addQuestion(sec, "text", null);
            for (String token : new String[]{doctorToken, nurseToken, patientToken}) {
                send(delete(BASE + "/questions/" + q), token, null).andExpect(status().isForbidden());
            }
            send(delete(BASE + "/questions/" + q), null, null).andExpect(status().isUnauthorized());
            assertEquals(1, count("cauhoimauphieu", "ma_cau_hoi = ?", q));
        }
    }

    @Nested
    @DisplayName("TEMPLATES_DELETE_SECTION")
    class DeleteSection {

        @Test
        @DisplayName("[Happy Path] Xóa phần chưa ai trả lời kèm câu hỏi và lựa chọn, cha và con cùng phần xóa cùng nhau")
        void deletesWholeTree() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String parent = addQuestion(sec, "radio", null);
            addOption(parent, "A");
            String child = addQuestion(sec, "text", parent);
            send(delete(BASE + "/sections/" + sec), adminToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.message").value("Xóa phần của mẫu phiếu thành công"))
                    .andExpect(jsonPath("$.data").isEmpty());
            assertEquals(0, count("phanmauphieu", "ma_phan = ?", sec));
            assertEquals(0, count("cauhoimauphieu", "ma_cau_hoi IN (?, ?)", parent, child));
            assertEquals(0, count("luachoncauhoi", "ma_cau_hoi = ?", parent));
        }

        @Test
        @DisplayName("[Alternate Path] Xóa được phần rỗng chưa có câu hỏi nào")
        void deletesEmptySection() throws Exception {
            long sec = addSection("P", 1, false, "both");
            send(delete(BASE + "/sections/" + sec), adminToken, null).andExpect(status().isOk());
            assertEquals(0, count("phanmauphieu", "ma_phan = ?", sec));
        }

        @Test
        @DisplayName("[Unhappy Path] Phần có câu hỏi đã được trả lời trả 409 và không xóa gì")
        void refusesAnswered() throws Exception {
            long sec = addSection("P", 1, false, "both");
            addQuestion(sec, "text", null);
            String answered = addQuestion(sec, "text", null);
            addTextAnswer(answered);
            send(delete(BASE + "/sections/" + sec), adminToken, null)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value(ErrorCode.SECTION_HAS_ANSWERS.getMessage()));
            assertEquals(1, count("phanmauphieu", "ma_phan = ?", sec));
            assertEquals(2, count("cauhoimauphieu", "ma_phan = ?", sec));
            assertEquals(1, count("cautraloi", "ma_cau_hoi = ?", answered));
        }

        @Test
        @DisplayName("[Unhappy Path] Có câu hỏi là cha của câu hỏi ở phần khác trả 409 và nêu tên câu con")
        void refusesOutsideChild() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String parent = addQuestion(sec, "radio", null);
            long other = addSection("Q", 2, false, "both");
            String child = addQuestion(other, "text", parent);
            send(delete(BASE + "/sections/" + sec), adminToken, null)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value(ErrorCode.QUESTION_HAS_CHILDREN.getCode()))
                    .andExpect(jsonPath("$.message").value(
                            "Một câu hỏi của phần này đang là câu hỏi cha của câu hỏi " + child + " ở phần khác"));
            assertEquals(1, count("phanmauphieu", "ma_phan = ?", sec));
            assertEquals(1, count("cauhoimauphieu", "ma_cau_hoi = ?", parent));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã phần không tồn tại trả 404")
        void unknownSection() throws Exception {
            send(delete(BASE + "/sections/999999999"), adminToken, null)
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ, điều dưỡng, bệnh nhân bị chặn 403 và không token trả 401")
        void authorization() throws Exception {
            long sec = addSection("P", 1, false, "both");
            for (String token : new String[]{doctorToken, nurseToken, patientToken}) {
                send(delete(BASE + "/sections/" + sec), token, null).andExpect(status().isForbidden());
            }
            send(delete(BASE + "/sections/" + sec), null, null).andExpect(status().isUnauthorized());
            assertEquals(1, count("phanmauphieu", "ma_phan = ?", sec));
        }
    }
    @Nested
    @DisplayName("TEMPLATES_UPDATE_QUESTION")
    class UpdateQuestion {

        private long sec;

        @BeforeEach
        void section() {
            sec = addSection("P", 1, false, "both");
        }

        @Test
        @DisplayName("[Happy Path] Sửa nội dung và thay danh sách lựa chọn: một sửa, một thêm, một xóa, kết quả đã sắp xếp")
        void editsTextAndReplacesOptions() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            long b = addOption(q, "B");
            putQuestion(q, "{\"question_text\":\"  Hỏi mới  \",\"options\":["
                    + "{\"option_text\":\"Mới\",\"option_value\":\"C\",\"order\":1},"
                    + "{\"id\":" + a + ",\"option_text\":\"A sửa\",\"option_value\":\"A\",\"order\":2,"
                    + "\"has_text_input\":true}]}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.message").value("Cập nhật câu hỏi thành công"))
                    .andExpect(jsonPath("$.data.question_id").value(q))
                    .andExpect(jsonPath("$.data.question_text").value("Hỏi mới"))
                    .andExpect(jsonPath("$.data.options.length()").value(2))
                    .andExpect(jsonPath("$.data.options[0].option_value").value("C"))
                    .andExpect(jsonPath("$.data.options[1].id").value(a))
                    .andExpect(jsonPath("$.data.options[1].option_text").value("A sửa"))
                    .andExpect(jsonPath("$.data.options[1].has_text_input").value(true));
            assertEquals("A,C", String.join(",", jdbc.queryForList(
                    "SELECT gia_tri_lua_chon FROM luachoncauhoi WHERE ma_cau_hoi = ? ORDER BY gia_tri_lua_chon",
                    String.class, q)));
            assertEquals(0, count("luachoncauhoi", "ma_lua_chon = ?", b));
        }

        @Test
        @DisplayName("[Alternate Path] Body rỗng không đổi gì, question_id và section_id trong body bị bỏ qua, options vắng giữ nguyên lựa chọn")
        void emptyBodyKeepsEverything() throws Exception {
            String q = addQuestion(sec, "radio", null);
            addOption(q, "A");
            addOption(q, "B");
            putQuestion(q, "{}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.options.length()").value(2));
            putQuestion(q, "{\"question_id\":\"KHAC\",\"section_id\":1,\"draft_response\":\"x\",\"options\":null}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.question_id").value(q))
                    .andExpect(jsonPath("$.data.section_id").value(sec))
                    .andExpect(jsonPath("$.data.options.length()").value(2));
            assertEquals("A,B", optionValues(q));
        }

        @Test
        @DisplayName("[Alternate Path] null tường minh xóa show_if_answer, condition_rules, parent, placeholder, help_text thành NULL của SQL")
        void explicitNullClears() throws Exception {
            String parent = addQuestion(sec, "text", null);
            String q = addQuestion(sec, "text", parent);
            jdbc.update("UPDATE cauhoimauphieu SET dieu_kien_hien_thi = '{\"a\":1}'::jsonb, "
                    + "quy_tac_dieu_kien = '{\"b\":2}'::jsonb, goi_y_nhap = 'g', van_ban_tro_giup = 'h' "
                    + "WHERE ma_cau_hoi = ?", q);
            putQuestion(q, "{\"show_if_answer\":null,\"condition_rules\":null,\"parent_question_id\":null,"
                    + "\"placeholder\":null,\"help_text\":null}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.show_if_answer").isEmpty())
                    .andExpect(jsonPath("$.data.parent_question_id").isEmpty());
            Map<String, Object> row = questionRow(q);
            assertNull(row.get("dieu_kien_hien_thi"));
            assertNull(row.get("quy_tac_dieu_kien"));
            assertNull(row.get("ma_cau_hoi_cha"));
            assertNull(row.get("goi_y_nhap"));
            assertNull(row.get("van_ban_tro_giup"));
        }

        @Test
        @DisplayName("[Alternate Path] placeholder và help_text trống lưu thành NULL")
        void blankFreeTextBecomesNull() throws Exception {
            String q = addQuestion(sec, "text", null);
            jdbc.update("UPDATE cauhoimauphieu SET goi_y_nhap = 'g', van_ban_tro_giup = 'h' WHERE ma_cau_hoi = ?", q);
            putQuestion(q, "{\"placeholder\":\"  \",\"help_text\":\"\"}").andExpect(status().isOk());
            assertNull(questionRow(q).get("goi_y_nhap"));
            assertNull(questionRow(q).get("van_ban_tro_giup"));
        }

        @Test
        @DisplayName("[Unhappy Path] null tường minh ở question_text, type_question, order, is_required, allow_image trả 400")
        void explicitNullRefused() throws Exception {
            String q = addQuestion(sec, "text", null);
            for (String field : new String[]{"question_text", "type_question", "order", "is_required", "allow_image"}) {
                putQuestion(q, "{\"" + field + "\":null}")
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.message").value("Trường " + field + " không được để null"));
            }
            assertEquals("Hỏi", questionRow(q).get("noi_dung"));
        }

        @Test
        @DisplayName("[Unhappy Path] Nội dung trống, loại sai, label bắt buộc, JSON không phải đối tượng, order âm trả 400 và không ghi gì")
        void invalidValues() throws Exception {
            String q = addQuestion(sec, "text", null);
            putQuestion(q, "{\"question_text\":\"  \"}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"type_question\":\"video\"}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"type_question\":\"label\",\"is_required\":true}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"show_if_answer\":[1]}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"condition_rules\":\"x\"}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"order\":-1}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"placeholder\":\"" + "a".repeat(256) + "\"}").andExpect(status().isBadRequest());
            assertEquals("text", questionRow(q).get("loai_cau_hoi"));
            assertEquals("Hỏi", questionRow(q).get("noi_dung"));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã câu hỏi không tồn tại trả 404")
        void unknownQuestion() throws Exception {
            putQuestion("KHONG_CO_" + tid, "{}").andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("1004"));
        }

        @Test
        @DisplayName("[Unhappy Path] Đổi radio sang text mà không gửi options rỗng trả 400, gửi options rỗng thì thành công")
        void radioToText() throws Exception {
            String q = addQuestion(sec, "radio", null);
            addOption(q, "A");
            addOption(q, "B");
            putQuestion(q, "{\"type_question\":\"text\"}").andExpect(status().isBadRequest());
            assertEquals("A,B", optionValues(q));
            putQuestion(q, "{\"type_question\":\"text\",\"options\":[]}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.type_question").value("text"))
                    .andExpect(jsonPath("$.data.options.length()").value(0));
            assertEquals("", optionValues(q));
        }

        @Test
        @DisplayName("[Unhappy Path] Đổi text sang radio phải gửi kèm lựa chọn trong cùng yêu cầu, ít hơn 2 lựa chọn trả 400")
        void textToRadio() throws Exception {
            String q = addQuestion(sec, "text", null);
            putQuestion(q, "{\"type_question\":\"radio\"}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"type_question\":\"radio\",\"options\":[{\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1}]}")
                    .andExpect(status().isBadRequest());
            putQuestion(q, "{\"type_question\":\"radio\",\"options\":[{\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1},"
                    + "{\"option_text\":\"B\",\"option_value\":\"B\",\"order\":2}]}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.options.length()").value(2));
            assertEquals("A,B", optionValues(q));
        }

        @Test
        @DisplayName("[Unhappy Path] Hai lựa chọn trùng giá trị, text kèm lựa chọn, hơn 50 lựa chọn trả 400")
        void optionRules() throws Exception {
            String q = addQuestion(sec, "checkbox", null);
            addOption(q, "A");
            putQuestion(q, "{\"options\":[{\"option_text\":\"x\",\"option_value\":\"V\",\"order\":1},"
                    + "{\"option_text\":\"y\",\"option_value\":\" V \",\"order\":2}]}")
                    .andExpect(status().isBadRequest());
            StringBuilder many = new StringBuilder("{\"options\":[");
            for (int i = 0; i < 51; i++) {
                many.append(i == 0 ? "" : ",")
                        .append("{\"option_text\":\"x\",\"option_value\":\"v").append(i).append("\",\"order\":1}");
            }
            putQuestion(q, many.append("]}").toString()).andExpect(status().isBadRequest());
            String text = addQuestion(sec, "text", null);
            putQuestion(text, "{\"options\":[{\"option_text\":\"x\",\"option_value\":\"v\",\"order\":1}]}")
                    .andExpect(status().isBadRequest());
            assertEquals("A", optionValues(q));
        }

        @Test
        @DisplayName("[Unhappy Path] id lựa chọn không thuộc câu hỏi này hoặc bị lặp trả 400 và không ghi gì")
        void foreignOrDuplicateOptionId() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            addOption(q, "B");
            String other = addQuestion(sec, "radio", null);
            long foreign = addOption(other, "Z");
            putQuestion(q, "{\"options\":[{\"id\":" + foreign + ",\"option_text\":\"x\",\"option_value\":\"Z\",\"order\":1}]}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Lựa chọn " + foreign + " không thuộc câu hỏi này"));
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"x\",\"option_value\":\"A\",\"order\":1},"
                    + "{\"id\":" + a + ",\"option_text\":\"y\",\"option_value\":\"B\",\"order\":2}]}")
                    .andExpect(status().isBadRequest());
            assertEquals("A,B", optionValues(q));
            assertEquals("Z", optionValues(other));
        }

        @Test
        @DisplayName("[Alternate Path] Cờ lựa chọn không gửi quay về mặc định false và nhãn ảnh về NULL")
        void optionFlagsFallBackToDefaults() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            addOption(q, "B");
            jdbc.update("UPDATE luachoncauhoi SET cho_nhap_them = TRUE, yeu_cau_tai_anh = TRUE, nhan_tai_anh = 'x' "
                    + "WHERE ma_lua_chon = ?", a);
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1},"
                    + "{\"option_text\":\"B2\",\"option_value\":\"B2\",\"order\":2}]}")
                    .andExpect(status().isOk());
            Map<String, Object> row = jdbc.queryForMap("SELECT * FROM luachoncauhoi WHERE ma_lua_chon = ?", a);
            assertEquals(false, row.get("cho_nhap_them"));
            assertEquals(false, row.get("yeu_cau_tai_anh"));
            assertNull(row.get("nhan_tai_anh"));
        }

        @Test
        @DisplayName("[Alternate Path] Hai lựa chọn hoán đổi giá trị trong một yêu cầu trên câu hỏi chưa có câu trả lời")
        void swapValues() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "x");
            long b = addOption(q, "y");
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"y\",\"order\":1},"
                    + "{\"id\":" + b + ",\"option_text\":\"B\",\"option_value\":\"x\",\"order\":2}]}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.options[0].option_value").value("y"))
                    .andExpect(jsonPath("$.data.options[1].option_value").value("x"));
            assertEquals("y", jdbc.queryForObject("SELECT gia_tri_lua_chon FROM luachoncauhoi WHERE ma_lua_chon = ?",
                    String.class, a));
            assertEquals("x", jdbc.queryForObject("SELECT gia_tri_lua_chon FROM luachoncauhoi WHERE ma_lua_chon = ?",
                    String.class, b));
        }

        @Test
        @DisplayName("[Alternate Path] Đổi giá trị một lựa chọn sang giá trị của lựa chọn bị xóa trong cùng yêu cầu")
        void reuseDeletedValue() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "x");
            addOption(q, "y");
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"y\",\"order\":1},"
                    + "{\"option_text\":\"C\",\"option_value\":\"x\",\"order\":2}]}")
                    .andExpect(status().isOk());
            assertEquals(2, count("luachoncauhoi", "ma_cau_hoi = ?", q));
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi đã có câu trả lời không đổi được loại câu hỏi")
        void answeredQuestionKeepsType() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            addOption(q, "B");
            addRadioAnswer(q, a, "A");
            putQuestion(q, "{\"type_question\":\"checkbox\"}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Câu hỏi đã có câu trả lời nên không đổi được loại câu hỏi"));
            assertEquals("radio", questionRow(q).get("loai_cau_hoi"));
        }

        @Test
        @DisplayName("[Alternate Path] Câu hỏi đã trả lời vẫn sửa được chữ, thứ tự, cờ, nhãn lựa chọn và thêm lựa chọn mới")
        void answeredQuestionAllowsSafeEdits() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            long b = addOption(q, "B");
            addRadioAnswer(q, a, "A");
            putQuestion(q, "{\"question_text\":\"Sửa\",\"order\":9,\"is_required\":true,\"allow_image\":true,"
                    + "\"options\":[{\"id\":" + a + ",\"option_text\":\"Nhãn mới\",\"option_value\":\"A\",\"order\":1},"
                    + "{\"id\":" + b + ",\"option_text\":\"B\",\"option_value\":\"B\",\"order\":2},"
                    + "{\"option_text\":\"Thêm\",\"option_value\":\"C\",\"order\":3}]}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.options.length()").value(3));
            assertEquals("Sửa", questionRow(q).get("noi_dung"));
        }

        @Test
        @DisplayName("[Unhappy Path] Đổi giá trị của lựa chọn giữ lại trên câu hỏi đã trả lời trả 409 và không ghi gì")
        void answeredQuestionKeepsValues() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            long b = addOption(q, "B");
            addRadioAnswer(q, a, "A");
            putQuestion(q, "{\"question_text\":\"Đổi\",\"options\":["
                    + "{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1},"
                    + "{\"id\":" + b + ",\"option_text\":\"B\",\"option_value\":\"B2\",\"order\":2}]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value(
                            "Câu hỏi đã có câu trả lời nên không đổi được giá trị của lựa chọn " + b));
            assertEquals("A,B", optionValues(q));
            assertEquals("Hỏi", questionRow(q).get("noi_dung"));
        }

        @Test
        @DisplayName("[Unhappy Path] Xóa lựa chọn mà câu trả lời radio đang trỏ tới trả 409 OPTION_IN_USE và không ghi gì")
        void removingRadioChoiceInUse() throws Exception {
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            addOption(q, "B");
            addOption(q, "C");
            addRadioAnswer(q, a, "A");
            putQuestion(q, "{\"question_text\":\"Đổi\",\"options\":["
                    + "{\"option_text\":\"B\",\"option_value\":\"B\",\"order\":1},"
                    + "{\"option_text\":\"C\",\"option_value\":\"C\",\"order\":2}]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Lựa chọn A đã được dùng trong câu trả lời nên không xóa được"));
            assertEquals("A,B,C", optionValues(q));
            assertEquals("Hỏi", questionRow(q).get("noi_dung"));
        }

        @Test
        @DisplayName("[Unhappy Path] Xóa lựa chọn mà câu trả lời checkbox chứa giá trị của nó trả 409, lựa chọn chưa ai dùng thì xóa được")
        void removingCheckboxChoiceInUse() throws Exception {
            String q = addQuestion(sec, "checkbox", null);
            long a = addOption(q, "A");
            long b = addOption(q, "B");
            addOption(q, "C");
            addCheckboxAnswer(q, "[\"B\",\"A\"]");
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1}]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Lựa chọn B đã được dùng trong câu trả lời nên không xóa được"));
            assertEquals("A,B,C", optionValues(q));
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1},"
                    + "{\"id\":" + b + ",\"option_text\":\"B\",\"option_value\":\"B\",\"order\":2}]}")
                    .andExpect(status().isOk());
            assertEquals("A,B", optionValues(q));
        }

        @Test
        @DisplayName("[Unhappy Path] Nhiều lựa chọn đang dùng bị xóa thì thông báo nêu lựa chọn có mã nhỏ nhất, không theo thứ tự hiển thị")
        void namesLowestUsedChoiceId() throws Exception {
            String q = addQuestion(addSection("P", 1, false, "both"), "checkbox", null);
            long a = addOption(q, "A");
            long b = addOption(q, "B");
            long c = addOption(q, "C");
            jdbc.update("UPDATE luachoncauhoi SET thu_tu = 9 WHERE ma_lua_chon = ?", b);
            jdbc.update("UPDATE luachoncauhoi SET thu_tu = 1 WHERE ma_lua_chon = ?", c);
            addCheckboxAnswer(q, "[\"B\",\"C\"]");
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1}]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Lựa chọn B đã được dùng trong câu trả lời nên không xóa được"));
        }

        @Test
        @DisplayName("[Unhappy Path] Xóa lựa chọn mà ảnh câu trả lời lưu giá trị của nó trả 409 OPTION_IN_USE")
        void removingChoiceUsedByImage() throws Exception {
            String q = addQuestion(sec, "checkbox", null);
            long a = addOption(q, "A");
            addOption(q, "B");
            addImageAnswer(q, "B");
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1}]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Lựa chọn B đã được dùng trong câu trả lời nên không xóa được"));
            assertEquals("A,B", optionValues(q));
        }

        @Test
        @DisplayName("[Alternate Path] Đặt cha hợp lệ thành công, cha cùng mẫu khác phần cũng được")
        void setsValidParent() throws Exception {
            String parent = addQuestion(sec, "radio", null);
            long other = addSection("Q", 2, false, "both");
            String q = addQuestion(other, "text", null);
            putQuestion(q, "{\"parent_question_id\":\"" + parent + "\",\"show_if_answer\":{\"equals\":\"A\"}}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.parent_question_id").value(parent))
                    .andExpect(jsonPath("$.data.show_if_answer.equals").value("A"));
            assertEquals(parent, questionRow(q).get("ma_cau_hoi_cha"));
        }

        @Test
        @DisplayName("[Unhappy Path] Cha không tồn tại trả 404, cha ở mẫu khác, chính nó hoặc tạo vòng lặp trả 400")
        void invalidParents() throws Exception {
            String q = addQuestion(sec, "text", null);
            putQuestion(q, "{\"parent_question_id\":\"KHONG_CO\"}").andExpect(status().isNotFound());
            String otherTemplate = "TMPL_" + UUID.randomUUID().toString().substring(0, 8);
            jdbc.update("INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES (?, 'Khác')", otherTemplate);
            long otherSec = jdbc.queryForObject(
                    "INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de) VALUES (?, 'K') RETURNING ma_phan", Long.class, otherTemplate);
            String foreign = addQuestion(otherSec, "text", null);
            putQuestion(q, "{\"parent_question_id\":\"" + foreign + "\"}").andExpect(status().isBadRequest());
            putQuestion(q, "{\"parent_question_id\":\"" + q + "\"}").andExpect(status().isBadRequest());
            String child = addQuestion(sec, "text", q);
            String grandChild = addQuestion(sec, "text", child);
            putQuestion(q, "{\"parent_question_id\":\"" + grandChild + "\"}")
                    .andExpect(status().isBadRequest());
            putQuestion(q, "{\"parent_question_id\":\"" + child + "\"}").andExpect(status().isBadRequest());
            assertNull(questionRow(q).get("ma_cau_hoi_cha"));
        }

        @Test
        @DisplayName("[Alternate Path] Sửa được câu hỏi của mẫu đã tắt và mẫu đã có hồ sơ dùng")
        void worksOnUsedTemplate() throws Exception {
            jdbc.update("UPDATE mauphieukham SET dang_hoat_dong = FALSE WHERE ma_mau_phieu = ?", tid);
            addRecord();
            String q = addQuestion(sec, "text", null);
            putQuestion(q, "{\"question_text\":\"Mới\"}").andExpect(status().isOk());
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ, điều dưỡng, bệnh nhân bị chặn 403 và không token trả 401")
        void authorization() throws Exception {
            String q = addQuestion(sec, "text", null);
            for (String token : new String[]{doctorToken, nurseToken, patientToken}) {
                send(put(BASE + "/questions/" + q), token, "{\"question_text\":\"Đổi\"}")
                        .andExpect(status().isForbidden());
            }
            send(put(BASE + "/questions/" + q), null, "{\"question_text\":\"Đổi\"}")
                    .andExpect(status().isUnauthorized());
            assertEquals("Hỏi", questionRow(q).get("noi_dung"));
        }
    }
    @Nested
    @DisplayName("Thứ tự kiểm tra lỗi của bốn API (D12)")
    class CheckOrder {

        @Test
        @DisplayName("[Unhappy Path] sec02: null tường minh (400) thắng không tìm thấy (404), không tìm thấy thắng filled_by sai (400)")
        void updateSectionOrder() throws Exception {
            send(put(BASE + "/sections/999999999"), adminToken, "{\"order\":null,\"filled_by\":\"x\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Trường order không được để null"));
            send(put(BASE + "/sections/999999999"), adminToken, "{\"filled_by\":\"x\"}")
                    .andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] sec03: không tìm thấy (404) thắng đã trả lời (409), đã trả lời thắng câu con ở phần khác")
        void deleteSectionOrder() throws Exception {
            send(delete(BASE + "/sections/999999999"), adminToken, null).andExpect(status().isNotFound());
            long sec = addSection("P", 1, false, "both");
            String parent = addQuestion(sec, "text", null);
            long other = addSection("Q", 2, false, "both");
            addQuestion(other, "text", parent);
            addTextAnswer(parent);
            send(delete(BASE + "/sections/" + sec), adminToken, null)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value(ErrorCode.SECTION_HAS_ANSWERS.getMessage()));
        }

        @Test
        @DisplayName("[Unhappy Path] ques02: null tường minh (400) thắng không tìm thấy (404), không tìm thấy thắng nội dung trống (400)")
        void updateQuestionNullBeforeLookup() throws Exception {
            putQuestion("KHONG_CO_" + tid, "{\"order\":null}").andExpect(status().isBadRequest());
            putQuestion("KHONG_CO_" + tid, "{\"question_text\":\"  \"}").andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] ques02: id lựa chọn lạ (400) thắng luật trạng thái cuối (400) và thắng lỗi đã trả lời (409)")
        void updateQuestionChoiceOwnershipFirst() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            addOption(q, "B");
            addRadioAnswer(q, a, "A");
            putQuestion(q, "{\"type_question\":\"text\",\"options\":[{\"id\":999999999,\"option_text\":\"x\","
                    + "\"option_value\":\"x\",\"order\":1}]}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Lựa chọn 999999999 không thuộc câu hỏi này"));
        }

        @Test
        @DisplayName("[Unhappy Path] ques02: luật trạng thái cuối (400) thắng cha không tồn tại (404), cha không tồn tại thắng lỗi đã trả lời (409)")
        void updateQuestionFinalStateThenParentThenAnswers() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String q = addQuestion(sec, "radio", null);
            long a = addOption(q, "A");
            addOption(q, "B");
            addRadioAnswer(q, a, "A");
            putQuestion(q, "{\"type_question\":\"label\",\"is_required\":true,\"parent_question_id\":\"KHONG_CO\"}")
                    .andExpect(status().isBadRequest());
            putQuestion(q, "{\"type_question\":\"checkbox\",\"parent_question_id\":\"KHONG_CO\"}")
                    .andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] ques02: đổi loại (409) thắng đổi giá trị lựa chọn (409) thắng xóa lựa chọn đang dùng (409)")
        void updateQuestionAnsweredRulesOrder() throws Exception {
            long sec = addSection("P", 1, false, "both");
            String q = addQuestion(sec, "checkbox", null);
            long a = addOption(q, "A");
            long b = addOption(q, "B");
            addCheckboxAnswer(q, "[\"B\"]");
            String keepA = "{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A2\",\"order\":1}";
            putQuestion(q, "{\"type_question\":\"radio\",\"options\":[" + keepA + ",{\"option_text\":\"Z\",\"option_value\":\"Z\",\"order\":2}]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Câu hỏi đã có câu trả lời nên không đổi được loại câu hỏi"));
            putQuestion(q, "{\"options\":[" + keepA + "]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value(
                            "Câu hỏi đã có câu trả lời nên không đổi được giá trị của lựa chọn " + a));
            putQuestion(q, "{\"options\":[{\"id\":" + a + ",\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1}]}")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.message").value("Lựa chọn B đã được dùng trong câu trả lời nên không xóa được"));
            assertEquals("A,B", optionValues(q));
            assertEquals(b, jdbc.queryForObject("SELECT max(ma_lua_chon) FROM luachoncauhoi WHERE ma_cau_hoi = ?", Long.class, q));
        }

        @Test
        @DisplayName("[Unhappy Path] ques03: không tìm thấy (404) đứng trước mọi lỗi 409")
        void deleteQuestionOrder() throws Exception {
            send(delete(BASE + "/questions/KHONG_CO_" + tid), adminToken, null).andExpect(status().isNotFound());
        }
    }
}
