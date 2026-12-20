package com.example.drmayday.features.form;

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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full stack tests of the four template APIs (spec 0008) against PostgreSQL and the real security chain.
 * Every test is transactional, so no template is left behind.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class FormTemplateApiIntegrationTest {

    private static final String BASE = "/api/v1/templates";

    @Autowired MockMvc mockMvc;
    @Autowired JwtTokenProvider jwtTokenProvider;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;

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
    }

    private String tokenFor(String role, String phone) {
        long personId = jdbc.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Form Test User', ?) RETURNING ma_nguoi",
                Long.class, phone);
        String username = "form-test-" + personId;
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

    private ResultActions createTemplate(String id) throws Exception {
        return send(post(BASE), adminToken, "{\"code_template\":\"" + id + "\",\"name\":\"Phiếu thử\"}");
    }

    private long createSection(String templateId, int order) throws Exception {
        String body = send(post(BASE + "/" + templateId + "/sections"), adminToken,
                "{\"title\":\"Phần " + order + "\",\"order\":" + order + "}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).path("data").path("section_id").asLong();
    }

    private ResultActions createQuestion(long sectionId, String body) throws Exception {
        return send(post(BASE + "/sections/" + sectionId + "/questions"), adminToken, body);
    }

    private static String question(String id, String type, int order, String extra) {
        return "{\"question_id\":\"" + id + "\",\"question_text\":\"Câu " + id + "\",\"type_question\":\""
                + type + "\",\"order\":" + order + (extra == null ? "" : "," + extra) + "}";
    }

    private static final String YES_NO = "\"options\":[{\"option_text\":\"Có\",\"option_value\":\"YES\",\"order\":2},"
            + "{\"option_text\":\"Không\",\"option_value\":\"NO\",\"order\":1}]";

    private int count(String table, String where, Object... args) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + where, Integer.class, args);
    }

    @Nested
    @DisplayName("TEMPLATES_CREATE_TEMPLATE")
    class CreateTemplate {
        @Test
        @DisplayName("[Happy Path] Admin tạo mẫu phiếu tối thiểu, nhận về phiên bản 1.0 và đang hoạt động")
        void createsWithDefaults() throws Exception {
            createTemplate(tid)
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.code_template").value(tid))
                    .andExpect(jsonPath("$.data.version").value("1.0"))
                    .andExpect(jsonPath("$.data.is_active").value(true))
                    .andExpect(jsonPath("$.data.created_at").isNotEmpty())
                    .andExpect(jsonPath("$.data.updated_at").isNotEmpty());
            assertEquals(1, count("mauphieukham", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Alternate Path] Mã có khoảng trắng hai đầu được cắt trước khi lưu")
        void trimsId() throws Exception {
            send(post(BASE), adminToken, "{\"code_template\":\"  " + tid + "  \",\"name\":\"X\"}")
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.code_template").value(tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã trùng trả 409 và giữ nguyên dòng cũ")
        void duplicateId() throws Exception {
            createTemplate(tid).andExpect(status().isCreated());
            send(post(BASE), adminToken, "{\"code_template\":\"" + tid + "\",\"name\":\"Tên khác\"}")
                    .andExpect(status().isConflict());
            assertEquals(1, count("mauphieukham", "ma_mau_phieu = ? AND ten_mau_phieu = 'Phiếu thử'", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã sai định dạng, rỗng, quá dài hoặc đúng 'all' bị từ chối 400")
        void badIds() throws Exception {
            for (String bad : new String[]{"TMPL/1", "has space", "all", "a".repeat(101), "   "}) {
                send(post(BASE), adminToken, "{\"code_template\":\"" + bad + "\",\"name\":\"X\"}")
                        .andExpect(status().isBadRequest());
            }
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu tên trả 400 kèm lý do required")
        void missingName() throws Exception {
            send(post(BASE), adminToken, "{\"code_template\":\"" + tid + "\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.data.field_errors[0].reason").value("required"));
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ, điều dưỡng và bệnh nhân bị chặn 403, không tạo dòng nào")
        void nonAdminForbidden() throws Exception {
            for (String token : new String[]{doctorToken, nurseToken, patientToken}) {
                send(post(BASE), token, "{\"code_template\":\"" + tid + "\",\"name\":\"X\"}")
                        .andExpect(status().isForbidden());
            }
            assertEquals(0, count("mauphieukham", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Không có token trả 401")
        void noToken() throws Exception {
            send(post(BASE), null, "{\"code_template\":\"" + tid + "\",\"name\":\"X\"}")
                    .andExpect(status().isUnauthorized());
        }
    }

    @Nested
    @DisplayName("TEMPLATES_CREATE_SECTION")
    class CreateSection {
        @Test
        @DisplayName("[Happy Path] Admin thêm phần, mặc định filled_by là both và không bắt buộc")
        void createsWithDefaults() throws Exception {
            createTemplate(tid);
            send(post(BASE + "/" + tid + "/sections"), adminToken, "{\"title\":\"Tiền sử\",\"order\":1}")
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.section_id").isNumber())
                    .andExpect(jsonPath("$.data.template_id").value(tid))
                    .andExpect(jsonPath("$.data.order").value(1))
                    .andExpect(jsonPath("$.data.is_required").value(false))
                    .andExpect(jsonPath("$.data.filled_by").value("both"));
        }

        @Test
        @DisplayName("[Alternate Path] Thêm phần vào mẫu không hoạt động vẫn thành công")
        void inactiveTemplate() throws Exception {
            send(post(BASE), adminToken, "{\"code_template\":\"" + tid + "\",\"name\":\"X\",\"is_active\":false}")
                    .andExpect(status().isCreated());
            send(post(BASE + "/" + tid + "/sections"), adminToken, "{\"title\":\"P\",\"order\":0}")
                    .andExpect(status().isCreated());
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại trả 404")
        void unknownTemplate() throws Exception {
            send(post(BASE + "/NOPE_" + tid + "/sections"), adminToken, "{\"title\":\"P\",\"order\":1}")
                    .andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] filled_by ngoài patient, doctor, both (kể cả patdoc) trả 400")
        void badFilledBy() throws Exception {
            createTemplate(tid);
            send(post(BASE + "/" + tid + "/sections"), adminToken,
                    "{\"title\":\"P\",\"order\":1,\"filled_by\":\"patdoc\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(containsString("patient")));
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu order hoặc order âm trả 400")
        void badOrder() throws Exception {
            createTemplate(tid);
            send(post(BASE + "/" + tid + "/sections"), adminToken, "{\"title\":\"P\"}")
                    .andExpect(status().isBadRequest());
            send(post(BASE + "/" + tid + "/sections"), adminToken, "{\"title\":\"P\",\"order\":-1}")
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ bị chặn 403")
        void doctorForbidden() throws Exception {
            createTemplate(tid);
            send(post(BASE + "/" + tid + "/sections"), doctorToken, "{\"title\":\"P\",\"order\":1}")
                    .andExpect(status().isForbidden());
        }
    }

    @Nested
    @DisplayName("TEMPLATES_CREATE_QUESTION")
    class CreateQuestion {
        private long section;

        @BeforeEach
        void section() throws Exception {
            createTemplate(tid);
            section = createSection(tid, 1);
        }

        @Test
        @DisplayName("[Happy Path] Tạo câu radio kèm lựa chọn, lựa chọn trả về có id và đã sắp xếp")
        void radioWithOptions() throws Exception {
            createQuestion(section, question(tid + "_Q1", "radio", 1,
                    YES_NO + ",\"show_if_answer\":{\"question_id\":\"X\",\"value\":\"YES\"}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.question_id").value(tid + "_Q1"))
                    .andExpect(jsonPath("$.data.section_id").value(section))
                    .andExpect(jsonPath("$.data.show_if_answer.value").value("YES"))
                    .andExpect(jsonPath("$.data.options", hasSize(2)))
                    .andExpect(jsonPath("$.data.options[0].option_value").value("NO"))
                    .andExpect(jsonPath("$.data.options[0].id").isNumber())
                    .andExpect(jsonPath("$.data.options[1].option_value").value("YES"));
            assertEquals(2, count("luachoncauhoi", "ma_cau_hoi = ?", tid + "_Q1"));
        }

        @Test
        @DisplayName("[Alternate Path] Câu text không có lựa chọn, JSON null lưu NULL và đọc lại là null")
        void textQuestionNullJson() throws Exception {
            createQuestion(section, question(tid + "_T", "text", 1, "\"show_if_answer\":null,\"draft_response\":\"bỏ qua\""))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.options", hasSize(0)))
                    .andExpect(jsonPath("$.data.show_if_answer").value((Object) null));
            assertEquals(1, count("cauhoimauphieu", "ma_cau_hoi = ? AND ban_nhap_tra_loi IS NULL AND dieu_kien_hien_thi IS NULL", tid + "_T"));
        }

        @Test
        @DisplayName("[Alternate Path] Câu hỏi con nằm ở phần khác của cùng mẫu được chấp nhận")
        void parentInOtherSection() throws Exception {
            long section2 = createSection(tid, 2);
            createQuestion(section, question(tid + "_P", "text", 1, null)).andExpect(status().isCreated());
            createQuestion(section2, question(tid + "_C", "text", 1, "\"parent_question_id\":\"" + tid + "_P\""))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.parent_question_id").value(tid + "_P"));
        }

        @Test
        @DisplayName("[Unhappy Path] Trùng question_id (kể cả ở mẫu khác) trả 409")
        void duplicateQuestionId() throws Exception {
            createQuestion(section, question(tid + "_D", "text", 1, null)).andExpect(status().isCreated());
            createTemplate(tid + "_2");
            long other = createSection(tid + "_2", 1);
            createQuestion(other, question(tid + "_D", "text", 1, null)).andExpect(status().isConflict());
        }

        @Test
        @DisplayName("[Unhappy Path] Số lựa chọn sai theo loại câu hỏi bị từ chối và không ghi gì")
        void optionRules() throws Exception {
            String one = "\"options\":[{\"option_text\":\"A\",\"option_value\":\"A\",\"order\":1}]";
            createQuestion(section, question(tid + "_R", "radio", 1, one)).andExpect(status().isBadRequest());
            createQuestion(section, question(tid + "_K", "checkbox", 1, null)).andExpect(status().isBadRequest());
            createQuestion(section, question(tid + "_T", "text", 1, one)).andExpect(status().isBadRequest());
            assertEquals(0, count("cauhoimauphieu", "ma_phan = ?", section));
        }

        @Test
        @DisplayName("[Unhappy Path] Hai lựa chọn trùng giá trị trả 400 và thông báo nêu giá trị đó")
        void duplicateOptionValue() throws Exception {
            String dup = "\"options\":[{\"option_text\":\"A\",\"option_value\":\"YES\",\"order\":1},"
                    + "{\"option_text\":\"B\",\"option_value\":\" YES \",\"order\":2}]";
            createQuestion(section, question(tid + "_R", "radio", 1, dup))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(containsString("YES")));
            assertEquals(0, count("cauhoimauphieu", "ma_phan = ?", section));
        }

        @Test
        @DisplayName("[Unhappy Path] Hơn 50 lựa chọn trả 400")
        void tooManyOptions() throws Exception {
            StringBuilder opts = new StringBuilder("\"options\":[");
            for (int i = 0; i < 51; i++) {
                opts.append(i > 0 ? "," : "").append("{\"option_text\":\"O").append(i)
                        .append("\",\"option_value\":\"V").append(i).append("\",\"order\":").append(i).append("}");
            }
            createQuestion(section, question(tid + "_B", "checkbox", 1, opts + "]")).andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Phần không tồn tại trả 404, cha không tồn tại trả 404, cha ở mẫu khác trả 400")
        void referenceErrors() throws Exception {
            createQuestion(999_999_999L, question(tid + "_X", "text", 1, null)).andExpect(status().isNotFound());
            createQuestion(section, question(tid + "_X", "text", 1, "\"parent_question_id\":\"NO_SUCH\""))
                    .andExpect(status().isNotFound());
            createTemplate(tid + "_2");
            long other = createSection(tid + "_2", 1);
            createQuestion(other, question(tid + "_O", "text", 1, null)).andExpect(status().isCreated());
            createQuestion(section, question(tid + "_X", "text", 1, "\"parent_question_id\":\"" + tid + "_O\""))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] JSON điều kiện không phải đối tượng trả 400")
        void jsonMustBeObject() throws Exception {
            for (String bad : new String[]{"[1]", "\"x\"", "5", "true"}) {
                createQuestion(section, question(tid + "_J", "text", 1, "\"show_if_answer\":" + bad))
                        .andExpect(status().isBadRequest());
                createQuestion(section, question(tid + "_J", "text", 1, "\"condition_rules\":" + bad))
                        .andExpect(status().isBadRequest());
            }
        }

        @Test
        @DisplayName("[Unhappy Path] Loại câu hỏi sai, hoa thường sai, label hoặc group bắt buộc trả 400")
        void typeRules() throws Exception {
            createQuestion(section, question(tid + "_Y", "Radio", 1, null)).andExpect(status().isBadRequest());
            createQuestion(section, question(tid + "_Y", "unknown", 1, null)).andExpect(status().isBadRequest());
            createQuestion(section, question(tid + "_Y", "label", 1, "\"is_required\":true")).andExpect(status().isBadRequest());
            createQuestion(section, question(tid + "_Y", "group_questions", 1, "\"is_required\":true")).andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu trường bắt buộc trả 400 với lý do required, lựa chọn null trả 400")
        void requiredFields() throws Exception {
            createQuestion(section, "{\"order\":1}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.data.field_errors[?(@.reason=='required')]").isNotEmpty());
            createQuestion(section, question(tid + "_N", "radio", 1, "\"options\":[null,null]"))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Nhiều lỗi cùng lúc trả lỗi đầu tiên theo thứ tự kiểm tra: phần không tồn tại trước loại sai")
        void errorOrder() throws Exception {
            createQuestion(999_999_999L, question(tid + "_Z", "bogus", 1, null)).andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân bị chặn 403, không tạo câu hỏi")
        void patientForbidden() throws Exception {
            send(post(BASE + "/sections/" + section + "/questions"), patientToken, question(tid + "_F", "text", 1, null))
                    .andExpect(status().isForbidden());
            assertEquals(0, count("cauhoimauphieu", "ma_cau_hoi = ?", tid + "_F"));
        }
    }

    @Nested
    @DisplayName("TEMPLATES_GET_TEMPLATE_DETAIL")
    class GetTemplate {
        @Test
        @DisplayName("[Happy Path] Bệnh nhân đọc cây đã sắp xếp, câu con ở đúng phần, điều kiện là đối tượng JSON")
        void readsTree() throws Exception {
            createTemplate(tid);
            long s2 = createSection(tid, 2);
            long s1 = createSection(tid, 1);
            createQuestion(s1, question(tid + "_P", "text", 1, null)).andExpect(status().isCreated());
            createQuestion(s2, question(tid + "_C", "radio", 1, YES_NO + ",\"parent_question_id\":\"" + tid
                    + "_P\",\"show_if_answer\":{\"question_id\":\"" + tid + "_P\",\"value\":\"YES\"}"))
                    .andExpect(status().isCreated());

            send(get(BASE + "/" + tid), patientToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.code_template").value(tid))
                    .andExpect(jsonPath("$.data.sections", hasSize(2)))
                    .andExpect(jsonPath("$.data.sections[0].section_id").value(s1))
                    .andExpect(jsonPath("$.data.sections[1].section_id").value(s2))
                    .andExpect(jsonPath("$.data.sections[0].questions[0].question_id").value(tid + "_P"))
                    .andExpect(jsonPath("$.data.sections[0].questions[0].condition_rules").value((Object) null))
                    .andExpect(jsonPath("$.data.sections[0].questions[0].options", hasSize(0)))
                    .andExpect(jsonPath("$.data.sections[1].questions[0].parent_question_id").value(tid + "_P"))
                    .andExpect(jsonPath("$.data.sections[1].questions[0].show_if_answer.value").value("YES"))
                    .andExpect(jsonPath("$.data.sections[1].questions[0].options[0].option_value").value("NO"))
                    .andExpect(jsonPath("$.data.sections[1].questions[0].options[1].option_value").value("YES"));
        }

        @Test
        @DisplayName("[Alternate Path] Mẫu mới và mẫu không hoạt động vẫn đọc được, sections rỗng là mảng rỗng")
        void emptyAndInactive() throws Exception {
            send(post(BASE), adminToken, "{\"code_template\":\"" + tid + "\",\"name\":\"X\",\"is_active\":false}")
                    .andExpect(status().isCreated());
            send(get(BASE + "/" + tid), doctorToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.is_active").value(false))
                    .andExpect(jsonPath("$.data.sections", hasSize(0)));
        }

        @Test
        @DisplayName("[Alternate Path] Mã mẫu trùng tên đường dẫn cố định như 'sections' vẫn đọc được")
        void literalId() throws Exception {
            createTemplate("sections").andExpect(status().isCreated());
            send(get(BASE + "/sections"), patientToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.code_template").value("sections"));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã không tồn tại trả 404")
        void unknown() throws Exception {
            send(get(BASE + "/NOPE_" + tid), patientToken, null).andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] Không có token trả 401")
        void noToken() throws Exception {
            send(get(BASE + "/" + tid), null, null).andExpect(status().isUnauthorized());
        }
    }
}
