package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.features.medicalrecord.dto.PreVisitReportResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPreVisitReportRequest;

public interface PreVisitReportService {

    /** MEDICAL_RECORDS_UPSERT_PRE_VISIT_REPORT - The patient creates or replaces the B.9 report of an exam. */
    PreVisitReportResponse upsertReport(Long examId, UpsertPreVisitReportRequest request);

    /** MEDICAL_RECORDS_GET_PRE_VISIT_REPORT - Reads the B.9 report of an exam. */
    PreVisitReportResponse getReport(Long examId);
}
