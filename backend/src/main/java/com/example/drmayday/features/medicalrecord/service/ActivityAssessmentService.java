package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.features.medicalrecord.dto.ActivityAssessmentResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertActivityAssessmentRequest;

public interface ActivityAssessmentService {

    ActivityAssessmentResponse upsertActivityAssessment(UpsertActivityAssessmentRequest request);

    ActivityAssessmentResponse getActivityAssessment(Long examId);
}
