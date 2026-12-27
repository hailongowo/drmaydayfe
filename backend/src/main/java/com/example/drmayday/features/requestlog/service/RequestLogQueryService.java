package com.example.drmayday.features.requestlog.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.admin.dto.AdminPageResponse;
import com.example.drmayday.features.requestlog.dto.RequestLogDetail;
import com.example.drmayday.features.requestlog.dto.RequestLogStats;
import com.example.drmayday.features.requestlog.dto.RequestLogSummary;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Filters, pages and summarizes the request logs kept in Redis (at most a few thousand rows). */
@Service
public class RequestLogQueryService {

    private static final int MAX_PAGE_SIZE = 200;
    private static final Set<String> STATUS_CLASSES = Set.of("2xx", "3xx", "4xx", "5xx");

    private final RequestLogStore store;

    public RequestLogQueryService(RequestLogStore store) {
        this.store = store;
    }

    /** Filter values that are null or blank are ignored. {@code status} is a code (404) or a class (4xx). */
    public record Filter(String method, String status, String path, Long userId, Boolean errorsOnly,
                         OffsetDateTime from, OffsetDateTime to) {
    }

    public AdminPageResponse<RequestLogSummary> search(Filter filter, int page, int pageSize) {
        if (page < 1 || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "page phải từ 1 trở lên và page_size phải trong khoảng 1 đến " + MAX_PAGE_SIZE);
        }
        List<RequestLogSummary> matches = filtered(filter).toList();
        int fromIndex = Math.min((page - 1) * pageSize, matches.size());
        int toIndex = Math.min(fromIndex + pageSize, matches.size());
        int totalPages = (int) Math.ceil(matches.size() / (double) pageSize);
        return new AdminPageResponse<>(matches.subList(fromIndex, toIndex), page, pageSize, matches.size(), totalPages);
    }

    public RequestLogDetail detail(String id) {
        return store.findDetail(id).orElseThrow(() -> new AppException(ErrorCode.REQUEST_LOG_NOT_FOUND));
    }

    public RequestLogStats stats() {
        List<RequestLogSummary> all = store.findAllSummaries();
        long success = all.stream().filter(s -> s.status() < 400).count();
        long client = all.stream().filter(s -> s.status() >= 400 && s.status() < 500).count();
        long server = all.stream().filter(s -> s.status() >= 500).count();
        long average = all.isEmpty() ? 0 : Math.round(all.stream().mapToLong(RequestLogSummary::durationMs).average().orElse(0));
        List<RequestLogStats.PathCount> failing = all.stream()
                .filter(s -> s.status() >= 400)
                .collect(Collectors.groupingBy(s -> s.method() + " " + s.path(), Collectors.counting()))
                .entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .limit(10)
                .map(e -> new RequestLogStats.PathCount(e.getKey(), e.getValue()))
                .toList();
        return new RequestLogStats(all.size(), success, client, server, average, failing);
    }

    public long clear() {
        return store.clear();
    }

    private Stream<RequestLogSummary> filtered(Filter f) {
        String method = blankToNull(f.method());
        String status = blankToNull(f.status());
        String path = blankToNull(f.path());
        if (status != null) {
            status = status.toLowerCase(Locale.ROOT);
            if (!STATUS_CLASSES.contains(status) && !status.matches("\\d{3}")) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "status phải là mã 3 chữ số (vd 404) hoặc nhóm 2xx/3xx/4xx/5xx");
            }
        }
        if (f.from() != null && f.to() != null && f.from().isAfter(f.to())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "from phải trước hoặc bằng to");
        }
        String statusFilter = status;
        String pathFilter = path == null ? null : path.toLowerCase(Locale.ROOT);
        return store.findAllSummaries().stream()
                .filter(s -> method == null || s.method().equalsIgnoreCase(method))
                .filter(s -> statusFilter == null || matchesStatus(s.status(), statusFilter))
                .filter(s -> pathFilter == null || s.path().toLowerCase(Locale.ROOT).contains(pathFilter))
                .filter(s -> f.userId() == null || f.userId().equals(s.userId()))
                .filter(s -> !Boolean.TRUE.equals(f.errorsOnly()) || s.status() >= 400)
                .filter(s -> f.from() == null || !s.timestamp().isBefore(f.from()))
                .filter(s -> f.to() == null || !s.timestamp().isAfter(f.to()))
                .sorted(Comparator.comparing(RequestLogSummary::timestamp,
                        Comparator.nullsLast(Comparator.<OffsetDateTime>reverseOrder())));
    }

    private static boolean matchesStatus(int actual, String filter) {
        return filter.endsWith("xx") ? actual / 100 == filter.charAt(0) - '0' : actual == Integer.parseInt(filter);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
