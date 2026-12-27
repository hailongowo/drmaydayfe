package com.example.drmayday.features.requestlog.service;

import com.example.drmayday.features.requestlog.RequestLogProperties;
import com.example.drmayday.features.requestlog.dto.RequestLogDetail;
import com.example.drmayday.features.requestlog.dto.RequestLogSummary;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Keeps request logs in Redis: summaries in one capped list (newest first), details under
 * {@code reqlog:detail:{id}} with a TTL. Writes go through one background thread with a bounded
 * queue, so logging never slows a request down or fails it; when Redis is down or the queue is
 * full the entry is dropped.
 */
@Component
public class RequestLogStore {

    static final String LIST_KEY = "reqlog:list";
    static final String DETAIL_PREFIX = "reqlog:detail:";
    private static final Logger log = LoggerFactory.getLogger(RequestLogStore.class);

    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;
    private final RequestLogProperties properties;
    private final ThreadPoolExecutor writer = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS,
            new ArrayBlockingQueue<>(1000), runnable -> {
                Thread thread = new Thread(runnable, "request-log-writer");
                thread.setDaemon(true);
                return thread;
            }, new ThreadPoolExecutor.DiscardPolicy());
    private final AtomicLong lastFailureLog = new AtomicLong();

    public RequestLogStore(StringRedisTemplate redis, ObjectMapper objectMapper, RequestLogProperties properties) {
        this.redis = redis;
        this.objectMapper = objectMapper;
        this.properties = properties;
    }

    /** Queues the entry for Redis and returns at once. */
    public void saveAsync(RequestLogDetail detail) {
        writer.execute(() -> save(detail));
    }

    void save(RequestLogDetail detail) {
        try {
            String id = detail.summary().id();
            redis.opsForValue().set(DETAIL_PREFIX + id, objectMapper.writeValueAsString(detail),
                    Duration.ofHours(properties.detailTtlHours()));
            redis.opsForList().leftPush(LIST_KEY, objectMapper.writeValueAsString(detail.summary()));
            redis.opsForList().trim(LIST_KEY, 0, properties.maxEntries() - 1L);
        } catch (RuntimeException ex) {
            // At most one warning a minute, so a Redis outage does not flood the log.
            long now = System.currentTimeMillis();
            long last = lastFailureLog.get();
            if (now - last > 60_000 && lastFailureLog.compareAndSet(last, now)) {
                log.warn("Could not store request log in Redis: {}", ex.getMessage());
            }
        }
    }

    /** All kept summaries, newest first. */
    public List<RequestLogSummary> findAllSummaries() {
        List<String> raw = redis.opsForList().range(LIST_KEY, 0, -1);
        List<RequestLogSummary> result = new ArrayList<>(raw == null ? 0 : raw.size());
        if (raw != null) {
            for (String json : raw) {
                try {
                    result.add(objectMapper.readValue(json, RequestLogSummary.class));
                } catch (RuntimeException ex) {
                    log.debug("Skipping unreadable request log summary: {}", ex.getMessage());
                }
            }
        }
        return result;
    }

    public Optional<RequestLogDetail> findDetail(String id) {
        String json = redis.opsForValue().get(DETAIL_PREFIX + id);
        return json == null ? Optional.empty() : Optional.of(objectMapper.readValue(json, RequestLogDetail.class));
    }

    /** Deletes every summary and detail. Returns the number of details removed. */
    public long clear() {
        redis.delete(LIST_KEY);
        List<String> keys = new ArrayList<>();
        try (Cursor<String> cursor = redis.scan(ScanOptions.scanOptions().match(DETAIL_PREFIX + "*").count(500).build())) {
            cursor.forEachRemaining(keys::add);
        }
        if (keys.isEmpty()) {
            return 0;
        }
        Long removed = redis.delete(keys);
        return removed == null ? 0 : removed;
    }

    @PreDestroy
    void shutdown() {
        writer.shutdown();
    }
}
