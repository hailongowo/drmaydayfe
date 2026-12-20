package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.medicalrecord.dto.ActivityAssessmentResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertActivityAssessmentRequest;
import com.example.drmayday.features.medicalrecord.service.ActivityAssessmentService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/activity-assessments")
public class ActivityAssessmentController {

    private final ActivityAssessmentService activityAssessmentService;

    public ActivityAssessmentController(ActivityAssessmentService activityAssessmentService) {
        this.activityAssessmentService = activityAssessmentService;
    }

    /**
     * CHRONIC_UPSERT_ACTIVITY_ASSESSMENT - Creates or updates HSS7/ISS7/UAS7 scores for a chronic exam.
     */
    @PutMapping
    @PreAuthorize("hasAnyRole('DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<ActivityAssessmentResponse>> upsertActivityAssessment(
            @Valid @RequestBody(required = false) UpsertActivityAssessmentRequest req) {
        return ResponseEntity.ok(BaseResponse.success(
                "Cập nhật đánh giá mức độ hoạt động bệnh thành công",
                activityAssessmentService.upsertActivityAssessment(req)));
    }

    /**
     * CHRONIC_GET_ACTIVITY_ASSESSMENT - Retrieves the disease activity assessment for a chronic exam.
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','NURSE','ADMIN')")
    public ResponseEntity<BaseResponse<ActivityAssessmentResponse>> getActivityAssessment(
            @RequestParam(name = "exam_id", required = false) Long examId) {
        return ResponseEntity.ok(BaseResponse.ok(activityAssessmentService.getActivityAssessment(examId)));
    }
}
