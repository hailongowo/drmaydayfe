package com.example.drmayday.features.auth;

import com.example.drmayday.common.exception.GlobalExceptionHandler;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.Role;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.auth.config.AuthenticationProperties;
import com.example.drmayday.features.auth.controller.AuthController;
import com.example.drmayday.features.auth.service.PasswordResetSmsSender;
import com.example.drmayday.features.auth.service.impl.AuthServiceImpl;
import com.example.drmayday.features.security.JwtAuthenticationFilter;
import com.example.drmayday.features.security.SecurityConfig;
import com.example.drmayday.features.security.impl.JwtTokenProviderImpl;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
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

import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AuthController.class)
@ContextConfiguration(classes = {AuthController.class, AccountRecoveryApiTest.RecoveryTestSetup.class})
class AccountRecoveryApiTest {
    private static final String AUTH = "/api/v1/auth";
    private static final String PHONE = "0900000088";
    private static final String PASSWORD = "fixture-initial";
    private static final String RESET_KEY = "password-reset:token:42";

    @TestConfiguration(proxyBeanMethods = false)
    @Import({AuthController.class, AuthServiceImpl.class, GlobalExceptionHandler.class,
            SecurityConfig.class, JwtAuthenticationFilter.class})
    static class RecoveryTestSetup {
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
    @MockitoBean UserAccountRepository accounts;
    @MockitoBean StringRedisTemplate redis;
    @MockitoBean PasswordResetSmsSender sms;

    @BeforeEach
    void configureMvc() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilterChain).build();
    }

    @Test
    void recoveryAndPasswordChangeUseTheRealEndpointsAndFilterChain() throws Exception {
        Map<String, String> redisState = simulateRedis();
        var patientRole = Role.builder().roleId(19L).name("benh_nhan").build();
        Person person = Person.builder().personId(73L).fullName("Synthetic F02").phoneNumber(PHONE).build();
        UserAccount account = UserAccount.builder().accountId(42L).person(person).role(patientRole)
                .active(true).passwordHash(encoder.encode(PASSWORD)).build();
        when(accounts.findByPerson_PhoneNumber(PHONE)).thenReturn(Optional.of(account));
        when(accounts.findById(42L)).thenReturn(Optional.of(account));
        String first = login(PASSWORD);
        String sibling = login(PASSWORD);
        send(get("/api/v1/admin/users"), first, null).andExpect(status().isForbidden());
        send(put(AUTH + "/change-password"), null, change(PASSWORD, "fixture-change"))
                .andExpect(status().isUnauthorized());

        send(post(AUTH + "/forgot-password"), null, Map.of("phone_number", PHONE))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").doesNotExist());
        var sentCode = ArgumentCaptor.forClass(String.class);
        verify(sms).send(eq(PHONE), sentCode.capture(), eq(5L));
        assertTrue(sentCode.getValue().matches("[0-9]{6}"));
        assertTrue(encoder.matches(sentCode.getValue(), redisState.get(RESET_KEY)));
        String wrong = sentCode.getValue().equals("000000") ? "000001" : "000000";
        send(post(AUTH + "/reset-password"), null, reset(wrong, "fixture-reset"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("3021"));
        redisState.remove(RESET_KEY); // Simulate Redis expiration independently of the numeric code.
        send(post(AUTH + "/reset-password"), null, reset(sentCode.getValue(), "fixture-reset"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("3021"));

        send(post(AUTH + "/forgot-password"), null, Map.of("phone_number", PHONE)).andExpect(status().isOk());
        verify(sms, times(2)).send(eq(PHONE), sentCode.capture(), eq(5L));
        String resetCode = sentCode.getValue();
        send(post(AUTH + "/reset-password"), null, reset(resetCode, "fixture-reset"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty());
        send(post(AUTH + "/reset-password"), null, reset(resetCode, "fixture-reset"))
                .andExpect(status().isUnauthorized());
        for (String token : new String[]{first, sibling}) {
            send(put(AUTH + "/change-password"), token, change(PASSWORD, "fixture-change"))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("3001"));
        }
        send(post(AUTH + "/login"), null, credentials(PASSWORD))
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

    @SuppressWarnings("unchecked")
    private Map<String, String> simulateRedis() {
        Map<String, String> data = new ConcurrentHashMap<>();
        ValueOperations<String, String> values = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> data.get(call.getArgument(0)));
        when(redis.expire(anyString(), any(Duration.class))).thenReturn(true);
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
        var result = send(post(AUTH + "/login"), null, credentials(password)).andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).path("data").path("access_token").asString();
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String token, Map<String, ?> body) throws Exception {
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body));
        return mvc.perform(request);
    }

    private static Map<String, String> credentials(String password) {
        return Map.of("login_identifier", PHONE, "password", password);
    }

    private static Map<String, String> reset(String code, String password) {
        return Map.of("phone_number", PHONE, "reset_token", code, "new_password", password, "confirm_password", password);
    }

    private static Map<String, String> change(String current, String password) {
        return Map.of("current_password", current, "new_password", password, "confirm_password", password);
    }
}
