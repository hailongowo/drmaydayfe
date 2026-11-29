package com.example.drmayday.features.topology.controller;

import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.features.security.JwtAuthenticationFilter;
import com.example.drmayday.features.security.JwtTokenProvider;
import com.example.drmayday.features.security.SecurityConfig;
import com.example.drmayday.features.topology.dto.DepartmentRequest;
import com.example.drmayday.features.topology.dto.DepartmentResponse;
import com.example.drmayday.features.topology.service.DepartmentService;
import com.example.drmayday.features.topology.service.RoomService;
import com.example.drmayday.repository.UserAccountRepository;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest
@ContextConfiguration(classes = DepartmentControllerTest.TestConfiguration.class)
class DepartmentControllerTest {
    private static final String PATH = "/api/v1/departments";
    private static final String BODY = """
            {"branch_id":"7","name":"QA Department","description":""}
            """;
    private static final DepartmentResponse DEPARTMENT = new DepartmentResponse("21", "7", "QA Department", "");

    @Configuration(proxyBeanMethods = false)
    @Import({DepartmentController.class, RoomController.class, GlobalExceptionHandler.class,
            SecurityConfig.class, JwtAuthenticationFilter.class})
    static class TestConfiguration {}

    @Autowired WebApplicationContext context;
    @Autowired FilterChainProxy securityFilterChain;
    @MockitoBean DepartmentService departments;
    @MockitoBean RoomService rooms;
    @MockitoBean JwtTokenProvider tokens;
    @MockitoBean UserAccountRepository accounts;
    private MockMvc mvc;

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilterChain).build();
    }

    @Test
    void catalogRequiresAuthenticationAndPatientCanReadAcrossBranches() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mockRole("benh_nhan");
        when(departments.getListDepartments(7L)).thenReturn(List.of(DEPARTMENT));
        when(departments.getDepartmentDetails("21")).thenReturn(DEPARTMENT);
        mvc.perform(get(PATH).param("branch_id", "7").header("Authorization", "Bearer test-request"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].department_id").isString())
                .andExpect(jsonPath("$.data[0].branch_id").value("7"));
        mvc.perform(get(PATH + "/21").header("Authorization", "Bearer test-request"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("QA Department"));
    }

    @Test
    void patientCannotWriteAnyDepartmentOperation() throws Exception {
        mockRole("benh_nhan");
        mvc.perform(post(PATH).header("Authorization", "Bearer test-request")
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden());
        mvc.perform(put(PATH + "/21").header("Authorization", "Bearer test-request")
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden());
        mvc.perform(delete(PATH + "/21").header("Authorization", "Bearer test-request"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(departments);
    }

    @Test
    void adminCanWriteAndInvalidDepartmentIsRejectedBeforeService() throws Exception {
        mockRole("admin");
        when(departments.createDepartment(any())).thenReturn(DEPARTMENT);
        when(departments.editDepartment(eq("21"), any())).thenReturn(DEPARTMENT);
        mvc.perform(post(PATH).header("Authorization", "Bearer test-request")
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.code").value("1001"));
        verify(departments).createDepartment(new DepartmentRequest("7", "QA Department", ""));
        mvc.perform(put(PATH + "/21").header("Authorization", "Bearer test-request")
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk());
        mvc.perform(delete(PATH + "/21").header("Authorization", "Bearer test-request"))
                .andExpect(status().isOk());
        verify(departments).deleteDepartment("21");
        mvc.perform(post(PATH).header("Authorization", "Bearer test-request")
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2001"));
        verify(departments, times(1)).createDepartment(any());
    }

    @Test
    void explicitNullRoomDepartmentReachesServiceAsDetach() throws Exception {
        mockRole("admin");
        mvc.perform(put("/api/v1/rooms/33").header("Authorization", "Bearer test-request")
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"department_id":null}
                                """))
                .andExpect(status().isOk());
        verify(rooms).editRoom(eq("33"), argThat(request -> request.hasDepartment() && request.getDepartmentId() == null));
    }

    private void mockRole(String role) {
        Claims claims = mock(Claims.class);
        when(claims.getSubject()).thenReturn("41");
        when(claims.get("role", String.class)).thenReturn(role);
        when(tokens.parseAndValidateClaims("test-request")).thenReturn(claims);
        var activeRole = mock(UserAccountRepository.ActiveAccountRole.class);
        when(activeRole.getRoleName()).thenReturn(role);
        when(accounts.findActiveRole(41L)).thenReturn(Optional.of(activeRole));
    }
}
