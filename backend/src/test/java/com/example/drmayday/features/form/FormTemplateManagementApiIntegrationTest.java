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

import java.util.UUID;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full stack tests of the list, update and delete template APIs (feature 4) against PostgreSQL and the real
 * security chain. Every test is transactional, so nothing is left behind.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class FormTemplateManagementApiIntegrationTest {

    private static final String BASE = "/api/v1/templates";

    @Autowired MockMvc mockMvc;
    @Autowired JwtTokenProvider jwtTokenProvider;
    @Autowired JdbcTemplate jdbc;

    private String adminToken;
    private String doctorToken;
    private String patientToken;
    private String tid;

    @BeforeEach
    void setUp() {
        String suffix = String.valueOf(System.nanoTime() % 1_000_000_000L);
        adminToken = tokenFor("admin", "0980" + suffix.substring(0, 6));
        doctorToken = tokenFor("bac_si", "0981" + suffix.substring(0, 6));
        patientToken = tokenFor("benh_nhan", "0982" + suffix.substring(0, 6));
        tid = "TMPL_" + UUID.randomUUID().toString().substring(0, 8);
        jdbc.update("INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu, mo_ta) VALUES (?, 'Phiếu gốc', 'Mô tả gốc')",
                tid);
    }

    private String tokenFor(String role, String phone) {
        long personId = jdbc.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Template Mgmt User', ?) RETURNING ma_nguoi",
                Long.class, phone);
        String username = "tmpl-mgmt-" + personId;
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

    private int count(String table, String where, Object... args) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + where, Integer.class, args);
    }

    /** Adds one section, one radio question and one option to the template. Returns the question id. */
    private String addTree(String templateId) {
        long sectionId = jdbc.queryForObject(
                "INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de, nguoi_dien) VALUES (?, 'Phần 1', 'both') "
                        + "RETURNING ma_phan", Long.class, templateId);
        String questionId = "Q_" + UUID.randomUUID().toString().substring(0, 8);
        jdbc.update("INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi) VALUES (?, ?, 'Hỏi', 'radio')",
                questionId, sectionId);
        jdbc.update("INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon) VALUES (?, 'Có', 'YES')",
                questionId);
        return questionId;
    }

    private void addRecord(String templateId) {
        long personId = jdbc.queryForObject(
                "INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Record Owner', ?) RETURNING ma_nguoi",
                Long.class, "0983" + String.valueOf(System.nanoTime() % 1_000_000_000L).substring(0, 6));
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", personId);
        jdbc.update("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai, ma_mau_phieu) "
                + "VALUES (?, 'MAN', 'draft', ?)", personId, templateId);
    }

    @Nested
    @DisplayName("TEMPLATES_GET_LIST_TEMPLATES")
    class ListTemplates {
        @Test
        @DisplayName("[Happy Path] Người đã đăng nhập xem được danh sách có phân trang, page bắt đầu từ 1")
        void listsPaged() throws Exception {
            send(get(BASE + "/all").param("page", "1").param("limit", "5"), doctorToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.page").value(1))
                    .andExpect(jsonPath("$.data.size").value(5))
                    .andExpect(jsonPath("$.data.total_elements").isNumber())
                    .andExpect(jsonPath("$.data.total_pages").isNumber())
                    .andExpect(jsonPath("$.data.content[0].code_template").isNotEmpty())
                    .andExpect(jsonPath("$.data.content[0].is_active").isBoolean());
        }

        @Test
        @DisplayName("[Alternate Path] Lọc is_active=false chỉ trả mẫu đã tắt, is_active=true loại mẫu đó ra")
        void filtersByActive() throws Exception {
            jdbc.update("UPDATE mauphieukham SET dang_hoat_dong = FALSE WHERE ma_mau_phieu = ?", tid);
            send(get(BASE + "/all").param("is_active", "false").param("limit", "100"), adminToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content[*].code_template", hasItem(tid)))
                    .andExpect(jsonPath("$.data.content[*].is_active", not(hasItem(true))));
            send(get(BASE + "/all").param("is_active", "true").param("limit", "100"), adminToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content[*].code_template", not(hasItem(tid))));
        }

        @Test
        @DisplayName("[Alternate Path] Không có bộ lọc thì trả cả mẫu đang bật và đã tắt")
        void noFilterReturnsBoth() throws Exception {
            send(get(BASE + "/all").param("limit", "100"), adminToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content[*].code_template", hasItem(tid)));
        }

        @Test
        @DisplayName("[Unhappy Path] page nhỏ hơn 1 hoặc limit ngoài khoảng 1 đến 100 bị 400 kèm lý do cụ thể")
        void invalidPaging() throws Exception {
            send(get(BASE + "/all").param("page", "0"), adminToken, null)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Số trang phải từ 1 trở lên"));
            send(get(BASE + "/all").param("limit", "0"), adminToken, null).andExpect(status().isBadRequest());
            send(get(BASE + "/all").param("limit", "101"), adminToken, null).andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Không có token bị 401")
        void requiresLogin() throws Exception {
            send(get(BASE + "/all"), null, null).andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("[Alternate Path] Đường dẫn /all không bị nhầm thành mã mẫu phiếu")
        void allIsNotAnId() throws Exception {
            send(get(BASE + "/all"), patientToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content").isArray());
        }
    }

    @Nested
    @DisplayName("TEMPLATES_UPDATE_TEMPLATE")
    class UpdateTemplate {
        @Test
        @DisplayName("[Happy Path] Admin sửa tên, mô tả, phiên bản và tắt mẫu, các trường được lưu")
        void updatesAllFields() throws Exception {
            send(put(BASE + "/" + tid), adminToken,
                    "{\"name\":\"  Tên mới \",\"description\":\"Mô tả mới\",\"version\":\"2.0\",\"is_active\":false}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.message").value("Cập nhật mẫu phiếu thành công"))
                    .andExpect(jsonPath("$.data.code_template").value(tid))
                    .andExpect(jsonPath("$.data.name").value("Tên mới"))
                    .andExpect(jsonPath("$.data.version").value("2.0"))
                    .andExpect(jsonPath("$.data.is_active").value(false));
            assertEquals(1, count("mauphieukham",
                    "ma_mau_phieu = ? AND ten_mau_phieu = 'Tên mới' AND mo_ta = 'Mô tả mới' "
                            + "AND phien_ban = '2.0' AND dang_hoat_dong = FALSE", tid));
        }

        @Test
        @DisplayName("[Alternate Path] Chỉ gửi một trường thì các trường còn lại giữ nguyên")
        void partialUpdateKeepsOthers() throws Exception {
            send(put(BASE + "/" + tid), adminToken, "{\"version\":\"1.1\"}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.name").value("Phiếu gốc"))
                    .andExpect(jsonPath("$.data.description").value("Mô tả gốc"))
                    .andExpect(jsonPath("$.data.is_active").value(true));
        }

        @Test
        @DisplayName("[Alternate Path] Bật lại mẫu đã tắt, và bỏ qua code_template gửi trong body")
        void reactivatesAndIgnoresBodyCode() throws Exception {
            jdbc.update("UPDATE mauphieukham SET dang_hoat_dong = FALSE WHERE ma_mau_phieu = ?", tid);
            send(put(BASE + "/" + tid), adminToken, "{\"is_active\":true,\"code_template\":\"OTHER\"}")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.code_template").value(tid))
                    .andExpect(jsonPath("$.data.is_active").value(true));
            assertEquals(0, count("mauphieukham", "ma_mau_phieu = 'OTHER'"));
        }

        @Test
        @DisplayName("[Alternate Path] Sửa mẫu đã có hồ sơ dùng vẫn được, cây và hồ sơ không đổi")
        void updatesUsedTemplate() throws Exception {
            addTree(tid);
            addRecord(tid);
            send(put(BASE + "/" + tid), adminToken, "{\"name\":\"Đổi tên\"}").andExpect(status().isOk());
            assertEquals(1, count("phanmauphieu", "ma_mau_phieu = ?", tid));
            assertEquals(1, count("hosobenhan", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Tên hoặc phiên bản chỉ có khoảng trắng bị 400 kèm lý do cụ thể")
        void blankFieldsRejected() throws Exception {
            send(put(BASE + "/" + tid), adminToken, "{\"name\":\"   \"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Tên mẫu phiếu không được để trống"));
            send(put(BASE + "/" + tid), adminToken, "{\"version\":\" \"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Phiên bản mẫu phiếu không được để trống"));
            assertEquals(1, count("mauphieukham", "ma_mau_phieu = ? AND ten_mau_phieu = 'Phiếu gốc'", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Tên dài quá 255 ký tự bị 400")
        void tooLongName() throws Exception {
            send(put(BASE + "/" + tid), adminToken, "{\"name\":\"" + "a".repeat(256) + "\"}")
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("[Unhappy Path] Mã mẫu không tồn tại bị 404")
        void notFound() throws Exception {
            send(put(BASE + "/NOT_EXISTS_" + tid), adminToken, "{\"name\":\"X\"}")
                    .andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ, bệnh nhân bị 403 và không có token bị 401")
        void adminOnly() throws Exception {
            send(put(BASE + "/" + tid), doctorToken, "{\"name\":\"X\"}").andExpect(status().isForbidden());
            send(put(BASE + "/" + tid), patientToken, "{\"name\":\"X\"}").andExpect(status().isForbidden());
            send(put(BASE + "/" + tid), null, "{\"name\":\"X\"}").andExpect(status().isUnauthorized());
            assertEquals(1, count("mauphieukham", "ma_mau_phieu = ? AND ten_mau_phieu = 'Phiếu gốc'", tid));
        }
    }

    @Nested
    @DisplayName("TEMPLATES_DELETE_TEMPLATE")
    class DeleteTemplate {
        @Test
        @DisplayName("[Happy Path] Xóa mẫu chưa dùng thì dọn sạch section, câu hỏi và lựa chọn, data là object rỗng")
        void deletesWholeTree() throws Exception {
            String questionId = addTree(tid);
            send(delete(BASE + "/" + tid), adminToken, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.message").value("Xóa mẫu phiếu thành công"))
                    .andExpect(jsonPath("$.data").isMap());
            assertEquals(0, count("mauphieukham", "ma_mau_phieu = ?", tid));
            assertEquals(0, count("phanmauphieu", "ma_mau_phieu = ?", tid));
            assertEquals(0, count("cauhoimauphieu", "ma_cau_hoi = ?", questionId));
            assertEquals(0, count("luachoncauhoi", "ma_cau_hoi = ?", questionId));
        }

        @Test
        @DisplayName("[Alternate Path] Xóa mẫu rỗng không có section vẫn thành công")
        void deletesEmptyTemplate() throws Exception {
            send(delete(BASE + "/" + tid), adminToken, null).andExpect(status().isOk());
            assertEquals(0, count("mauphieukham", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu đã có hồ sơ dùng bị 409, mẫu và cây con còn nguyên")
        void usedTemplateBlocked() throws Exception {
            addTree(tid);
            addRecord(tid);
            send(delete(BASE + "/" + tid), adminToken, null).andExpect(status().isConflict());
            assertEquals(1, count("mauphieukham", "ma_mau_phieu = ?", tid));
            assertEquals(1, count("phanmauphieu", "ma_mau_phieu = ?", tid));
            assertEquals(1, count("hosobenhan", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu tắt is_active mà vẫn có hồ sơ cũ cũng bị 409")
        void inactiveUsedTemplateBlocked() throws Exception {
            addRecord(tid);
            jdbc.update("UPDATE mauphieukham SET dang_hoat_dong = FALSE WHERE ma_mau_phieu = ?", tid);
            send(delete(BASE + "/" + tid), adminToken, null).andExpect(status().isConflict());
            assertEquals(1, count("mauphieukham", "ma_mau_phieu = ?", tid));
        }

        @Test
        @DisplayName("[Unhappy Path] Mã mẫu không tồn tại bị 404")
        void notFound() throws Exception {
            send(delete(BASE + "/NOT_EXISTS_" + tid), adminToken, null).andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("[Unhappy Path] Bác sĩ, bệnh nhân bị 403, không có token bị 401, mẫu không bị xóa")
        void adminOnly() throws Exception {
            send(delete(BASE + "/" + tid), doctorToken, null).andExpect(status().isForbidden());
            send(delete(BASE + "/" + tid), patientToken, null).andExpect(status().isForbidden());
            send(delete(BASE + "/" + tid), null, null).andExpect(status().isUnauthorized());
            assertEquals(1, count("mauphieukham", "ma_mau_phieu = ?", tid));
        }
    }
}
