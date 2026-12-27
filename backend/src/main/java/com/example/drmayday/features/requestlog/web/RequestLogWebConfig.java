package com.example.drmayday.features.requestlog.web;

import com.example.drmayday.features.requestlog.RequestLogProperties;
import com.example.drmayday.features.requestlog.service.RequestLogStore;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;

/**
 * Declares the filter here instead of with @Component: @WebMvcTest picks up every Filter component
 * but not its RequestLogStore, which would break all controller tests.
 */
@Configuration
public class RequestLogWebConfig {

    @Bean
    RequestLoggingFilter requestLoggingFilter(RequestLogStore store, RequestLogProperties properties,
                                              ObjectMapper objectMapper) {
        return new RequestLoggingFilter(store, properties, objectMapper);
    }
}
