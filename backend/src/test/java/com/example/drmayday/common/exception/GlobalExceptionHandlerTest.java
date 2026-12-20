package com.example.drmayday.common.exception;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GlobalExceptionHandlerTest {

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new EchoController())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @RestController
    static class EchoController {
        @PostMapping("/echo")
        String echo(@RequestBody Body body) {
            return "ok";
        }

        @GetMapping("/db-fail")
        String dbFail() {
            throw new DataAccessResourceFailureException("Simulated connection refused");
        }

        @GetMapping("/sql-fail")
        String sqlFail() {
            throw new BadSqlGrammarException("query", "SELECT * FROM missing_table",
                    new java.sql.SQLException("relation does not exist", "42P01"));
        }

        @GetMapping("/unknown-fail")
        String unknownFail() {
            throw new IllegalStateException("Unexpected runtime state");
        }

        @GetMapping("/internal-fail")
        String internalFail() {
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR);
        }

        @GetMapping("/client-fail-detail")
        String clientFailDetail() {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Mật khẩu xác nhận không khớp");
        }

        @GetMapping("/internal-fail-detail")
        String internalFailDetail() {
            throw new AppException(ErrorCode.INTERNAL_SERVER_ERROR, "Nhà cung cấp SMS chưa được cấu hình");
        }
    }

    static class Body {
        @JsonProperty("chi_so")
        public BigDecimal chiSo;
        @JsonProperty("items")
        public List<Item> items;
    }

    static class Item {
        @JsonProperty("so_luong")
        public Integer soLuong;
    }

    @Nested
    @DisplayName("handleHttpMessageNotReadableException")
    class UnreadableBody {

        @Test
        @DisplayName("[Unhappy Path] Field sai kiểu trả về mã 1001 và field_errors")
        void topLevelFieldWrongType() throws Exception {
            mockMvc.perform(post("/echo").contentType(MediaType.APPLICATION_JSON).content("{\"chi_so\": \"cao\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.message").value("Request contains invalid fields"))
                    .andExpect(jsonPath("$.data.field_errors[0].field").value("chi_so"))
                    .andExpect(jsonPath("$.data.field_errors[0].reason").value("invalid_type"));
        }

        @Test
        @DisplayName("[Unhappy Path] Field lồng sai kiểu trả đường dẫn trong field_errors")
        void nestedFieldWrongType() throws Exception {
            mockMvc.perform(post("/echo").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"items\": [{\"so_luong\": 1}, {\"so_luong\": \"hai\"}]}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.data.field_errors[0].field").value("items[1].so_luong"))
                    .andExpect(jsonPath("$.data.field_errors[0].reason").value("invalid_type"));
        }

        @Test
        @DisplayName("[Unhappy Path] JSON sai cú pháp trả về mã 1001")
        void malformedJson() throws Exception {
            mockMvc.perform(post("/echo").contentType(MediaType.APPLICATION_JSON).content("{\"chi_so\": "))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.message").value("Request contains invalid fields"))
                    .andExpect(jsonPath("$.data.field_errors").isEmpty());
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu request body trả về mã 1001")
        void missingBody() throws Exception {
            mockMvc.perform(post("/echo").contentType(MediaType.APPLICATION_JSON))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.message").value("Request contains invalid fields"))
                    .andExpect(jsonPath("$.data.field_errors").isEmpty());
        }
    }

    @Nested
    @DisplayName("handleMethodAndDatabaseExceptions")
    class MethodAndDatabaseExceptions {

        @Test
        @DisplayName("[Unhappy Path] Sai phương thức HTTP trả về mã request không hợp lệ và HTTP 405")
        void methodNotSupported() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/echo"))
                    .andExpect(status().isMethodNotAllowed())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.message").value("Request contains invalid fields"));
        }

        @Test
        @DisplayName("[Exception Path] Lỗi mất kết nối CSDL trả về mã 1011")
        void databaseConnectionFailure() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/db-fail"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("1011"))
                    .andExpect(jsonPath("$.message").value("Service is temporarily unavailable"));
        }

        @Test
        @DisplayName("[Exception Path] Lỗi SQL bất ngờ trả mã 1012 cùng trace_id")
        void unexpectedSqlFailure() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/sql-fail"))
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.code").value("1012"))
                    .andExpect(jsonPath("$.message").value("An unexpected error occurred"))
                    .andExpect(jsonPath("$.data.trace_id").value(matchesPattern("[0-9a-f]{8}")));
        }

        @Test
        @DisplayName("[Exception Path] Ngoại lệ chưa xử lý trả mã 1012 cùng trace_id")
        void unhandledRuntimeFailure() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/unknown-fail"))
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.code").value("1012"))
                    .andExpect(jsonPath("$.message").value("An unexpected error occurred"))
                    .andExpect(jsonPath("$.data.trace_id").value(matchesPattern("[0-9a-f]{8}")));
        }

        @Test
        @DisplayName("[Unhappy Path] AppException 4xx có message riêng trả đúng message đó cho frontend")
        void clientErrorKeepsCustomMessage() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/client-fail-detail"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("1001"))
                    .andExpect(jsonPath("$.message").value("Mật khẩu xác nhận không khớp"))
                    .andExpect(jsonPath("$.data").doesNotExist());
        }

        @Test
        @DisplayName("[Exception Path] AppException 5xx có message riêng vẫn chỉ trả message chung")
        void serverErrorHidesCustomMessage() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/internal-fail-detail"))
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.code").value("1012"))
                    .andExpect(jsonPath("$.message").value("An unexpected error occurred"));
        }

        @Test
        @DisplayName("[Exception Path] AppException nội bộ trả mã 1012 mà không lộ chi tiết")
        void explicitInternalError() throws Exception {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/internal-fail"))
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.code").value("1012"))
                    .andExpect(jsonPath("$.message").value("An unexpected error occurred"))
                    .andExpect(jsonPath("$.data").doesNotExist());
        }
    }
}
