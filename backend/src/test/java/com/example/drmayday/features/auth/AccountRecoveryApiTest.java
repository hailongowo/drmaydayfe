package com.example.drmayday.features.auth;

import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.entity.Patient;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.Role;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.auth.config.AuthenticationProperties;
import com.example.drmayday.features.auth.controller.AuthController;
import com.example.drmayday.features.auth.service.PasswordResetSmsSender;
import com.example.drmayday.features.auth.service.PatientSignupService;
import com.example.drmayday.features.auth.service.impl.AuthServiceImpl;
import com.example.drmayday.features.security.JwtAuthenticationFilter;
import com.example.drmayday.features.security.SecurityConfig;
import com.example.drmayday.features.security.impl.JwtTokenProviderImpl;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.RoleRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.sql.SQLException;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest
@ContextConfiguration(classes = AccountRecoveryApiTest.TestConfiguration.class)
class AccountRecoveryApiTest {
    private static final String AUTH = "/api/v1/auth";
    private static final String PHONE = "0900000088";
    private static final String PASSWORD = "fixture-initial";
    private static final String RESET_KEY = "password-reset:token:42";

    @Configuration(proxyBeanMethods = false)
    @Import({AuthController.class, AuthServiceImpl.class, PatientSignupService.class, GlobalExceptionHandler.class,
            SecurityConfig.class, JwtAuthenticationFilter.class})
    static class TestConfiguration {
        @Bean
        AuthenticationProperties authenticationProperties() {
            return new AuthenticationProperties(5);
        }

        @Bean
        JwtTokenProviderImpl jwtTokenProvider(StringRedisTemplate redis) {
            return new JwtTokenProviderImpl(java.util.UUID.randomUUID().toString(), 3600000, redis);
        }
    }

    private MockMvc mvc;
    @Autowired WebApplicationContext context;
    @Autowired FilterChainProxy securityFilterChain;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;
    @MockitoBean PersonRepository persons;
    @MockitoBean PatientRepository patients;
    @MockitoBean RoleRepository roles;
    @MockitoBean UserAccountRepository accounts;
    @MockitoBean StringRedisTemplate redis;
    @MockitoBean PasswordResetSmsSender sms;

    @BeforeEach
    void configureMvc() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilterChain).build();
    }

    @Test
    void signupThroughPasswordChangeUsesTheRealEndpointsAndFilterChain() throws Exception {
        Map<String, String> redisState = simulateRedis();
        var patientRole = Role.builder().roleId(19L).name("benh_nhan").build();
        when(roles.findByName("benh_nhan")).thenReturn(Optional.of(patientRole));
        when(persons.save(any(Person.class))).thenAnswer(call -> {
            Person person = call.getArgument(0);
            person.setPersonId(73L);
            return person;
        });
        when(accounts.saveAndFlush(any(UserAccount.class))).thenAnswer(call -> {
            UserAccount account = call.getArgument(0);
            account.setAccountId(42L);
            account.setCreatedAt(OffsetDateTime.now());
            return account;
        });
        send(post(AUTH + "/signup"), null, Map.of("full_name", " Synthetic F02 ", "phone", "+84900000088",
                "password", PASSWORD, "year_of_birth", 1998, "gender", "other", "role_id", 1, "is_active", 0))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.code").value("1001"))
                .andExpect(jsonPath("$.data.user_id").value(42)).andExpect(jsonPath("$.data.role_id").value(19))
                .andExpect(jsonPath("$.data.full_name").value("Synthetic F02"))
                .andExpect(jsonPath("$.data.phone").value(PHONE)).andExpect(jsonPath("$.data.gender").value("other"))
                .andExpect(jsonPath("$.data.is_active").value(1)).andExpect(jsonPath("$.data.token").doesNotExist())
                .andExpect(jsonPath("$.data.password").doesNotExist())
                .andExpect(jsonPath("$.data.password_hash").doesNotExist());

        var captured = ArgumentCaptor.forClass(UserAccount.class);
        verify(accounts).saveAndFlush(captured.capture());
        UserAccount account = captured.getValue();
        Person person = account.getPerson();
        assertEquals(1998, person.getBirthYear());
        assertNull(person.getBirthDate());
        assertEquals("Khac", person.getGender());
        assertTrue(encoder.matches(PASSWORD, account.getPasswordHash()));
        verify(patients).save(argThat(patient -> ((Patient) patient).getPerson() == person));

        when(persons.existsByPhoneNumber(PHONE)).thenReturn(true);
        send(post(AUTH + "/signup"), null, credentials(PASSWORD, true))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("3006"));
        when(accounts.findByPerson_PhoneNumber(PHONE)).thenReturn(Optional.of(account));
        when(accounts.findById(42L)).thenReturn(Optional.of(account));
        var activeRole = mock(UserAccountRepository.ActiveAccountRole.class);
        when(activeRole.getRoleId()).thenReturn(patientRole.getRoleId());
        when(activeRole.getRoleName()).thenReturn(patientRole.getName());
        when(accounts.findActiveRole(42L)).thenReturn(Optional.of(activeRole));
        String first = login(PASSWORD);
        String sibling = login(PASSWORD);
        send(get("/api/v1/admin/users"), first, null).andExpect(status().isForbidden());
        send(put(AUTH + "/change-password"), null, change(PASSWORD, "fixture-change"))
                .andExpect(status().isUnauthorized());

        send(post(AUTH + "/forgot-password"), null, Map.of("phone", "+84900000088"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").doesNotExist());
        var sentCode = ArgumentCaptor.forClass(String.class);
        verify(sms).send(eq(PHONE), sentCode.capture(), eq(5L));
        assertTrue(sentCode.getValue().matches("[0-9]{6}"));
        assertTrue(encoder.matches(sentCode.getValue(), redisState.get(RESET_KEY)));
        String wrong = sentCode.getValue().equals("000000") ? "000001" : "000000";
        send(post(AUTH + "/reset-password"), null, reset(wrong, "fixture-reset"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2003"));
        redisState.remove(RESET_KEY); // Simulate Redis expiration independently of the numeric code.
        send(post(AUTH + "/reset-password"), null, reset(sentCode.getValue(), "fixture-reset"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2003"));

        send(post(AUTH + "/forgot-password"), null, Map.of("phone", PHONE)).andExpect(status().isOk());
        verify(sms, times(2)).send(eq(PHONE), sentCode.capture(), eq(5L));
        String resetCode = sentCode.getValue();
        send(post(AUTH + "/reset-password"), null, reset(resetCode, "fixture-reset"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty());
        send(post(AUTH + "/reset-password"), null, reset(resetCode, "fixture-reset"))
                .andExpect(status().isBadRequest());
        for (String token : new String[]{first, sibling}) {
            send(put(AUTH + "/change-password"), token, change(PASSWORD, "fixture-change"))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("3001"));
        }
        send(post(AUTH + "/login"), null, credentials(PASSWORD, false))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("3008"));
        String fresh = login("fixture-reset");
        String freshSibling = login("fixture-reset");
        send(put(AUTH + "/change-password"), fresh, change(PASSWORD, "fixture-change"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("3008"));
        send(put(AUTH + "/change-password"), fresh, change("fixture-reset", "fixture-change"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").doesNotExist());
        for (String token : new String[]{fresh, freshSibling}) {
            send(put(AUTH + "/change-password"), token, change("fixture-change", "fixture-another"))
                    .andExpect(status().isUnauthorized());
        }
        String last = login("fixture-change");
        send(post(AUTH + "/logout"), last, null).andExpect(status().isOk());
        send(put(AUTH + "/change-password"), last, change("fixture-change", "fixture-another"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void signupRejectsMissingWrongTypeAndOutOfRangeFieldsBeforeWriting() throws Exception {
        send(post(AUTH + "/signup"), null, Map.of("full_name", "Synthetic", "phone", PHONE))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2001"));
        send(post(AUTH + "/signup"), null, Map.of("full_name", "Synthetic", "phone", " ", "password", " "))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2001"));
        send(post(AUTH + "/signup"), null, Map.of("full_name", "Synthetic", "phone", "123", "password", PASSWORD))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2004"));
        for (Object year : new Object[]{"1998", 1998.5, 9999}) {
            send(post(AUTH + "/signup"), null, Map.of("full_name", "Synthetic", "phone", PHONE,
                    "password", PASSWORD, "year_of_birth", year))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2003"));
        }
        send(post(AUTH + "/signup"), null, Map.of("full_name", "Synthetic", "phone", PHONE,
                "password", "đ".repeat(37)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("2003"));
        verifyNoInteractions(persons, patients, roles, accounts);
    }

    @Test
    void signupMapsTheConcurrentAccountConstraintToTheSameDuplicateResponse() throws Exception {
        when(roles.findByName("benh_nhan")).thenReturn(Optional.of(Role.builder().roleId(19L).build()));
        when(persons.save(any(Person.class))).thenAnswer(call -> call.getArgument(0));
        var duplicate = new ConstraintViolationException("Synthetic duplicate", new SQLException(),
                "uq_tai_khoan_ten_dang_nhap");
        when(accounts.saveAndFlush(any(UserAccount.class))).thenThrow(
                new DataIntegrityViolationException("Synthetic duplicate", duplicate));

        send(post(AUTH + "/signup"), null, credentials(PASSWORD, true))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("3006"));
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> simulateRedis() {
        Map<String, String> data = new ConcurrentHashMap<>();
        ValueOperations<String, String> values = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> data.get(call.getArgument(0)));
        when(redis.hasKey(anyString())).thenAnswer(call -> data.containsKey(call.getArgument(0)));
        when(redis.delete(anyString())).thenAnswer(call -> data.remove(call.getArgument(0)) != null);
        when(values.increment(anyString())).thenAnswer(call -> Long.valueOf(data.merge(call.getArgument(0), "1",
                (old, one) -> Long.toString(Long.parseLong(old) + 1))));
        doAnswer(call -> {
            data.put(call.getArgument(0), call.getArgument(1));
            return null;
        }).when(values).set(anyString(), anyString(), any(Duration.class));
        return data;
    }

    private String login(String password) throws Exception {
        var result = send(post(AUTH + "/login"), null, credentials(password, false)).andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).path("data").path("token").asString();
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String token, Map<String, ?> body) throws Exception {
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body));
        return mvc.perform(request);
    }

    private static Map<String, String> credentials(String password, boolean signup) {
        return signup ? Map.of("phone", PHONE, "password", password, "full_name", "Synthetic F02")
                : Map.of("phone", PHONE, "password", password);
    }

    private static Map<String, String> reset(String code, String password) {
        return Map.of("phone", PHONE, "reset_token", code, "new_password", password, "confirm_password", password);
    }

    private static Map<String, String> change(String current, String password) {
        return Map.of("current_password", current, "new_password", password, "confirm_password", password);
    }
}
