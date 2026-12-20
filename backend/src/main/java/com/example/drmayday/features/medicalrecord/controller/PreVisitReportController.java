package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.medicalrecord.dto.PreVisitReportResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPreVisitReportRequest;
import com.example.drmayday.features.medicalrecord.service.PreVisitReportService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * B.9: the patient's report on adherence, side effects and response before a follow-up visit.
 * exam_id is the chronic exam that scheduled the follow-up.
 */
@RestController
@RequestMapping("/api/v1/exams")
public class PreVisitReportController {

    private final PreVisitReportService preVisitReportService;

    public PreVisitReportController(PreVisitReportService preVisitReportService) {
        this.preVisitReportService = preVisitReportService;
    }

    /**
     * MEDICAL_RECORDS_UPSERT_PRE_VISIT_REPORT - The patient creates or replaces the pre-visit report of a chronic exam.
     */
    @PutMapping("/{exam_id}/pre-visit-report")
    @PreAuthorize("hasAnyRole('PATIENT','BENH_NHAN')")
    public ResponseEntity<BaseResponse<PreVisitReportResponse>> upsertPreVisitReport(
            @PathVariable("exam_id") Long examId,
            @RequestBody(required = false) UpsertPreVisitReportRequest req) {
        return ResponseEntity.ok(BaseResponse.success(
                "Lưu báo cáo trước tái khám thành công",
                preVisitReportService.upsertReport(examId, req)));
    }

    /**
     * MEDICAL_RECORDS_GET_PRE_VISIT_REPORT - Reads the pre-visit report of a chronic exam.
     */
    @GetMapping("/{exam_id}/pre-visit-report")
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<PreVisitReportResponse>> getPreVisitReport(
            @PathVariable("exam_id") Long examId) {
        return ResponseEntity.ok(BaseResponse.ok(preVisitReportService.getReport(examId)));
    }
}
