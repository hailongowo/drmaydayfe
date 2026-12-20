package com.example.drmayday.features;

import com.example.drmayday.features.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Verifies all seven paginated search endpoints against PostgreSQL for null, blank,
 * wildcard, and matching parameters, plus CORS preflight and OpenAPI schema metadata.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PaginatedSearchApiIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JwtTokenProvider jwtTokenProvider;

    private String suffix;
    private String adminBearer;
    private long branchId;
    private long roleId;

    @BeforeEach
    void setUp() {
        suffix = UUID.randomUUID().toString().substring(0, 8);
        String adminPhone = randomUnusedPhone();
        String staffPhone = randomUnusedPhone();
        String patientPhone = randomUnusedPhone();

        branchId = jdbcTemplate.queryForObject(
                "INSERT INTO chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai) "
                        + "VALUES (?, 'Hà Nội', ?, TRUE) RETURNING ma_chi_nhanh",
                Long.class, "Chi Nhánh Search " + suffix, adminPhone);

        roleId = jdbcTemplate.queryForObject(
                "INSERT INTO vaitro (ten_vai_tro, ten_hien_thi, mo_ta_vai_tro) "
                        + "VALUES (?, ?, 'Vai trò test') RETURNING ma_vai_tro",
                Long.class, "role_search_" + suffix, "Vai trò Search " + suffix);

        jdbcTemplate.update(
                "INSERT INTO quyenhan (ten_quyen_han, nhom_quyen, mo_ta) VALUES (?, ?, ?)",
                "PERM_SEARCH_" + suffix, "USER_MANAGEMENT", "Quyền kiểm thử tìm kiếm " + suffix);

        long adminPersonId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, ngay_sinh, gioi_tinh, so_dien_thoai) "
                        + "VALUES (?, ?, 'Nam', ?) RETURNING ma_nguoi",
                Long.class, "Quản trị Search " + suffix, LocalDate.of(1990, 1, 1), adminPhone);
        long adminAccountId = jdbcTemplate.queryForObject(
                "INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                        + "VALUES (?, (SELECT ma_vai_tro FROM vaitro WHERE ten_vai_tro = 'admin'), ?, 'hash') "
                        + "RETURNING ma_tai_khoan",
                Long.class, adminPersonId, "admin_search_" + suffix);
        adminBearer = "Bearer " + jwtTokenProvider.generateToken(
                adminAccountId, adminPersonId, "admin_search_" + suffix, adminPhone, "admin");

        long staffPersonId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, ngay_sinh, gioi_tinh, so_dien_thoai) "
                        + "VALUES (?, ?, 'Nu', ?) RETURNING ma_nguoi",
                Long.class, "Nhân viên Search " + suffix, LocalDate.of(1992, 3, 4), staffPhone);
        jdbcTemplate.update("INSERT INTO nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (?, ?)",
                staffPersonId, branchId);

        long patientPersonId = jdbcTemplate.queryForObject(
                "INSERT INTO nguoi (ho_ten, ngay_sinh, gioi_tinh, so_dien_thoai) "
                        + "VALUES (?, ?, 'Nu', ?) RETURNING ma_nguoi",
                Long.class, "Bệnh nhân Search " + suffix, LocalDate.of(1995, 6, 7), patientPhone);
        jdbcTemplate.update(
                "INSERT INTO benhnhan (ma_benh_nhan, nghe_nghiep, dan_toc) VALUES (?, 'Khac', 'Kinh')",
                patientPersonId);
    }

    private String randomUnusedPhone() {
        for (int attempt = 0; attempt < 30; attempt++) {
            String candidate = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
            Integer used = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM nguoi WHERE so_dien_thoai = ?", Integer.class, candidate);
            if (used != null && used == 0) {
                return candidate;
            }
        }
        throw new IllegalStateException("No unused phone number found");
    }

    @Nested
    @DisplayName("NULLABLE_PAGINATED_SEARCH_ENDPOINTS")
    class NullableSearchTests {

        @Test
        @DisplayName("[Happy Path] GET /permissions hoạt động đủ cả 4 tổ hợp tham số null/rỗng/có giá trị và escape %")
        void listPermissions_handlesAllFilterCombinationsAndWildcardEscape() throws Exception {
            mockMvc.perform(get("/api/v1/permissions")
                            .param("page", "1").param("page_size", "20")
                            .header("Authorization", adminBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.total_items", greaterThanOrEqualTo(1)));

            mockMvc.perform(get("/api/v1/permissions")
                            .param("permission_group", "").param("keyword", "   ")
                            .param("page", "1").param("page_size", "20")
                            .header("Authorization", adminBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.total_items", greaterThanOrEqualTo(1)));

            mockMvc.perform(get("/api/v1/permissions")
                            .param("keyword", suffix)
                            .param("page", "1").param("page_size", "20")
                            .header("Authorization", adminBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.items[*].permission_name", hasItem("PERM_SEARCH_" + suffix)));

            mockMvc.perform(get("/api/v1/permissions")
                            .param("permission_group", "USER_MANAGEMENT")
                            .param("page", "1").param("page_size", "20")
                            .header("Authorization", adminBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.total_items", greaterThanOrEqualTo(1)));

            mockMvc.perform(get("/api/v1/permissions")
                            .param("keyword", "%")
                            .param("page", "1").param("page_size", "20")
                            .header("Authorization", adminBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.total_items").value(0));
        }

        @Test
        @DisplayName("[Happy Path] 6 API danh sách còn lại không lỗi 500 khi bỏ trống keyword và escape wildcard đúng")
        void listEndpoints_handleNullBlankAndWildcardKeyword() throws Exception {
            String[] endpoints = {
                    "/api/v1/branches",
                    "/api/v1/roles",
                    "/api/v1/admin/users",
                    "/api/v1/admin/persons",
                    "/api/v1/admin/staff",
                    "/api/v1/admin/patients"
            };

            for (String endpoint : endpoints) {
                mockMvc.perform(get(endpoint)
                                .param("page", "1").param("page_size", "20")
                                .header("Authorization", adminBearer))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.code").value("1000"))
                        .andExpect(jsonPath("$.data.total_items", greaterThanOrEqualTo(1)));

                mockMvc.perform(get(endpoint)
                                .param("keyword", "   ")
                                .param("page", "1").param("page_size", "20")
                                .header("Authorization", adminBearer))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.code").value("1000"));

                mockMvc.perform(get(endpoint)
                                .param("keyword", "%")
                                .param("page", "1").param("page_size", "20")
                                .header("Authorization", adminBearer))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.total_items").value(0));

                mockMvc.perform(get(endpoint)
                                .param("keyword", suffix)
                                .param("page", "1").param("page_size", "20")
                                .header("Authorization", adminBearer))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.total_items", greaterThanOrEqualTo(1)));
            }

            mockMvc.perform(get("/api/v1/admin/patients")
                            .param("occupation", "Khac")
                            .param("page", "1").param("page_size", "20")
                            .header("Authorization", adminBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"))
                    .andExpect(jsonPath("$.data.total_items", greaterThanOrEqualTo(1)));

            mockMvc.perform(get("/api/v1/admin/patients")
                            .param("occupation", "")
                            .param("page", "1").param("page_size", "20")
                            .header("Authorization", adminBearer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value("1000"));
        }
    }

    @Nested
    @DisplayName("CORS_AND_OPENAPI_SCHEMA")
    class CorsAndOpenApiTests {

        @Test
        @DisplayName("[Happy Path] CORS preflight từ localhost:8081 trả header Access-Control-Allow-Origin")
        void corsPreflight_localhostOrigin_allowsOrigin() throws Exception {
            mockMvc.perform(options("/api/v1/branches")
                            .header("Origin", "http://localhost:8081")
                            .header("Access-Control-Request-Method", "GET")
                            .header("Access-Control-Request-Headers", "Authorization,Content-Type"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:8081"));
        }

        @Test
        @DisplayName("[Happy Path] Swagger OpenAPI công bố đầy đủ enum treatment_group cho medicines")
        void openApiDocs_exposesTreatmentGroupAllowableValues() throws Exception {
            mockMvc.perform(get("/v3/api-docs"))
                    .andExpect(status().isOk())
                    .andExpect(content().string(containsString("Khang histamine H1 TH2")))
                    .andExpect(content().string(containsString("Sinh hoc/dich")))
                    .andExpect(content().string(containsString("Uc che mien dich")))
                    .andExpect(content().string(containsString("Corticosteroid toan than")))
                    .andExpect(jsonPath("$.components.schemas.CreateMedicineRequest.properties.treatment_group.enum",
                            hasItems("Khang histamine H1 TH2", "Sinh hoc/dich", "Uc che mien dich",
                                    "Corticosteroid toan than", "Khac")));
        }
    }
}
