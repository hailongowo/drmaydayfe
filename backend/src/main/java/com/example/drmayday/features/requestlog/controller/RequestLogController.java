package com.example.drmayday.features.requestlog.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.admin.dto.AdminPageResponse;
import com.example.drmayday.features.requestlog.dto.RequestLogDetail;
import com.example.drmayday.features.requestlog.dto.RequestLogStats;
import com.example.drmayday.features.requestlog.dto.RequestLogSummary;
import com.example.drmayday.features.requestlog.service.RequestLogQueryService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;
import java.util.Map;

/** Admin view of the request log kept in Redis (requests to /api/**, newest first). */
@RestController
@RequestMapping("/api/v1/admin/request-logs")
@PreAuthorize("hasRole('ADMIN')")
public class RequestLogController {

    private final RequestLogQueryService service;

    public RequestLogController(RequestLogQueryService service) {
        this.service = service;
    }

    /** ADMIN_REQUEST_LOGS_LIST - Filters and pages the kept requests. */
    @GetMapping
    public ResponseEntity<BaseResponse<AdminPageResponse<RequestLogSummary>>> list(
            @RequestParam(name = "method", required = false) String method,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "path", required = false) String path,
            @RequestParam(name = "user_id", required = false) Long userId,
            @RequestParam(name = "errors_only", required = false) Boolean errorsOnly,
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime to,
            @RequestParam(name = "page", defaultValue = "1") int page,
            @RequestParam(name = "page_size", defaultValue = "50") int pageSize) {
        var filter = new RequestLogQueryService.Filter(method, status, path, userId, errorsOnly, from, to);
        return ResponseEntity.ok(BaseResponse.success("Lấy danh sách log request thành công",
                service.search(filter, page, pageSize)));
    }

    /** ADMIN_REQUEST_LOGS_STATS - Counts by outcome and the paths that fail most. */
    @GetMapping("/stats")
    public ResponseEntity<BaseResponse<RequestLogStats>> stats() {
        return ResponseEntity.ok(BaseResponse.success("Lấy thống kê log request thành công", service.stats()));
    }

    /** ADMIN_REQUEST_LOGS_DETAIL - Headers, bodies and error of one request. */
    @GetMapping("/{log_id}")
    public ResponseEntity<BaseResponse<RequestLogDetail>> detail(@PathVariable("log_id") String logId) {
        return ResponseEntity.ok(BaseResponse.success("Lấy chi tiết log request thành công", service.detail(logId)));
    }

    /** ADMIN_REQUEST_LOGS_CLEAR - Deletes every kept request log. */
    @DeleteMapping
    public ResponseEntity<BaseResponse<Map<String, Long>>> clear() {
        return ResponseEntity.ok(BaseResponse.success("Xóa log request thành công", Map.of("deleted", service.clear())));
    }
}
