package com.example.drmayday.features.requestlog.web;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.features.requestlog.RequestLogAttributes;
import com.example.drmayday.features.requestlog.RequestLogProperties;
import com.example.drmayday.features.requestlog.dto.RequestLogDetail;
import com.example.drmayday.features.requestlog.dto.RequestLogSummary;
import com.example.drmayday.features.requestlog.service.RequestLogStore;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;
import org.springframework.web.util.ContentCachingResponseWrapper;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Records every /api/** request (method, path, status, duration, caller, masked headers and bodies,
 * and the exception if one was thrown) into the Redis request log. It runs before Spring Security,
 * so requests refused with 401 or 403 are logged too. The request-log API itself is not logged.
 */
public class RequestLoggingFilter extends OncePerRequestFilter implements Ordered {

    /** Before Spring Security's filter chain (-100). */
    static final int ORDER = -200;
    private static final String LOG_API = "/api/v1/admin/request-logs";
    private static final int MAX_STACK_CHARS = 8000;

    private final RequestLogStore store;
    private final RequestLogProperties properties;
    private final ObjectMapper objectMapper;

    public RequestLoggingFilter(RequestLogStore store, RequestLogProperties properties, ObjectMapper objectMapper) {
        this.store = store;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    public int getOrder() {
        return ORDER;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return !properties.enabled() || !path.startsWith("/api/") || path.startsWith(LOG_API)
                || "OPTIONS".equalsIgnoreCase(request.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long start = System.nanoTime();
        int byteLimit = Math.max(properties.maxBodyChars() * 4, 1024);
        ContentCachingRequestWrapper wrappedRequest = new ContentCachingRequestWrapper(request, byteLimit);
        ContentCachingResponseWrapper wrappedResponse = new ContentCachingResponseWrapper(response);
        Throwable escaped = null;
        try {
            chain.doFilter(wrappedRequest, wrappedResponse);
        } catch (IOException | ServletException | RuntimeException ex) {
            escaped = ex;
            throw ex;
        } finally {
            long durationMs = (System.nanoTime() - start) / 1_000_000;
            try {
                store.saveAsync(build(wrappedRequest, wrappedResponse, durationMs, escaped));
            } catch (RuntimeException ignored) {
                // Logging must never break the request.
            }
            wrappedResponse.copyBodyToResponse();
        }
    }

    private RequestLogDetail build(ContentCachingRequestWrapper request, ContentCachingResponseWrapper response,
                                   long durationMs, Throwable escaped) {
        Throwable error = escaped != null ? escaped : (Throwable) request.getAttribute(RequestLogAttributes.EXCEPTION);
        if (error == null && request.getAttribute("AUTH_EXCEPTION") instanceof Throwable authError) {
            error = authError;
        }
        int status = escaped != null && response.getStatus() < 400 ? 500 : response.getStatus();

        String responseText = bodyText(response.getContentType(), response.getContentAsByteArray(), response.getCharacterEncoding());
        String requestText = requestBody(request);

        String errorType = null;
        String errorMessage = null;
        String stackTrace = null;
        if (error != null) {
            errorType = error instanceof AppException app
                    ? "AppException[" + app.getErrorCode().name() + "]"
                    : error.getClass().getSimpleName();
            errorMessage = truncate(error.getMessage(), 1000);
            if (status >= 500) {
                StringWriter writer = new StringWriter();
                error.printStackTrace(new PrintWriter(writer));
                stackTrace = truncate(writer.toString(), MAX_STACK_CHARS);
            }
        }

        Object userId = request.getAttribute(RequestLogAttributes.USER_ID);
        RequestLogSummary summary = new RequestLogSummary(
                UUID.randomUUID().toString(),
                OffsetDateTime.now(),
                request.getMethod(),
                request.getRequestURI(),
                SensitiveDataMasker.maskQuery(request.getQueryString()),
                status,
                responseCode(responseText),
                durationMs,
                userId instanceof Long id ? id : null,
                (String) request.getAttribute(RequestLogAttributes.ROLE),
                clientIp(request),
                errorType,
                errorMessage);
        return new RequestLogDetail(summary, headers(request), request.getContentType(),
                truncate(SensitiveDataMasker.maskJson(objectMapper, requestText), properties.maxBodyChars()),
                response.getContentType(),
                truncate(SensitiveDataMasker.maskJson(objectMapper, responseText), properties.maxBodyChars()),
                stackTrace);
    }

    private String requestBody(ContentCachingRequestWrapper request) {
        String contentType = request.getContentType();
        if (contentType != null && contentType.toLowerCase(Locale.ROOT).startsWith("multipart/")) {
            return "[multipart body omitted]";
        }
        byte[] bytes = request.getContentAsByteArray();
        if (bytes.length == 0 && request.getContentLengthLong() > 0) {
            return "[body not read by the server]";
        }
        return bodyText(contentType, bytes, request.getCharacterEncoding());
    }

    private static String bodyText(String contentType, byte[] bytes, String encoding) {
        if (bytes == null || bytes.length == 0) {
            return null;
        }
        String type = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
        boolean text = type.isEmpty() || type.contains("json") || type.startsWith("text/")
                || type.contains("xml") || type.contains("x-www-form-urlencoded");
        if (!text) {
            return "[" + contentType + ", " + bytes.length + " bytes]";
        }
        try {
            return new String(bytes, encoding == null ? StandardCharsets.UTF_8.name() : encoding);
        } catch (IOException ex) {
            return new String(bytes, StandardCharsets.UTF_8);
        }
    }

    private String responseCode(String responseText) {
        if (responseText == null || !responseText.trim().startsWith("{")) {
            return null;
        }
        try {
            JsonNode code = objectMapper.readTree(responseText).get("code");
            return code == null || code.isNull() ? null : code.asString();
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private static Map<String, String> headers(HttpServletRequest request) {
        Map<String, String> headers = new LinkedHashMap<>();
        for (String name : Collections.list(request.getHeaderNames())) {
            headers.put(name, SensitiveDataMasker.maskHeader(name, request.getHeader(name)));
        }
        return headers;
    }

    private static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private static String truncate(String value, int max) {
        if (value == null || value.length() <= max) {
            return value;
        }
        return value.substring(0, max) + "… [cắt bớt " + (value.length() - max) + " ký tự]";
    }
}
