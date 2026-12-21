package com.example.drmayday.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Turns on @Scheduled jobs (the daily follow-up reminder). */
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
