package com.example.drmayday.features.security;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.dto.ErrorDetail;
import com.example.drmayday.common.exception.ErrorCode;
import tools.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ObjectMapper objectMapper;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter, ObjectMapper objectMapper) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.objectMapper = objectMapper;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(CorsProperties corsProperties) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(corsProperties.allowedOriginPatterns());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Content-Disposition", "X-Trace-Id"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/api/v1/auth/**", "/error", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/triage/red-alert/config").permitAll()
                        // Local-storage downloads are authorized by the HMAC signature in the link, not by a JWT.
                        .requestMatchers(HttpMethod.GET, "/api/v1/files/attachments/*").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/files/avatars/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/triage/red-alert").permitAll()
                        .requestMatchers(HttpMethod.PUT, "/api/v1/triage/red-alert/*/emergency-call").permitAll()
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/branches/**", "/api/v1/clinics/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/branches/**", "/api/v1/clinics/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/branches/**", "/api/v1/clinics/**").hasRole("ADMIN")
                        .anyRequest().authenticated()
                )
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(customAuthenticationEntryPoint())
                        .accessDeniedHandler(customAccessDeniedHandler())
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    AuthenticationEntryPoint customAuthenticationEntryPoint() {
        return (request, response, authException) -> {
            String authHeader = request.getHeader("Authorization");
            Object authEx = request.getAttribute("AUTH_EXCEPTION");

            ErrorCode errorCode;
            String customMessage = null;
            if (authEx instanceof com.example.drmayday.common.exception.AppException appEx) {
                errorCode = appEx.getErrorCode();
                customMessage = appEx.getCustomMessage();
            } else if (authHeader == null || authHeader.isBlank()) {
                errorCode = ErrorCode.USER_NOT_AUTHENTICATED;
            } else {
                errorCode = ErrorCode.TOKEN_INVALID;
            }

            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");

            BaseResponse<ErrorDetail> baseResponse = (customMessage != null && !customMessage.isBlank())
                    ? BaseResponse.error(errorCode, customMessage, null)
                    : BaseResponse.error(errorCode);
            response.getWriter().write(objectMapper.writeValueAsString(baseResponse));
        };
    }

    @Bean
    AccessDeniedHandler customAccessDeniedHandler() {
        return (request, response, accessDeniedException) -> {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");

            BaseResponse<ErrorDetail> baseResponse = BaseResponse.error(ErrorCode.ADMIN_ROLE_REQUIRED);
            response.getWriter().write(objectMapper.writeValueAsString(baseResponse));
        };
    }
}
