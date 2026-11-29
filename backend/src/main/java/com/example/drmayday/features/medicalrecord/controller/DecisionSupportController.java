package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.ClinicalAccess;
import com.example.drmayday.entity.ChronicUrticariaRecord;
import com.example.drmayday.repository.ChronicUrticariaRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequiredArgsConstructor
public class DecisionSupportController {
    private final MedicalVisitRepository visits;
    private final ChronicUrticariaRecordRepository chronic;
    private final ClinicalAccess access;

    @GetMapping("/api/v1/exams/{id}/decision-support")
    @PreAuthorize("hasAnyRole('ADMIN','BAC_SI')")
    @Transactional(readOnly = true)
    public BaseResponse<Map<String, String>> read(@PathVariable Long id) {
        var visit = visits.findById(id).orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
        access.requireExam(visit, visit.getMedicalRecord(), false);
        var classification = chronic.findById(visit.getMedicalRecordId()).map(ChronicUrticariaRecord::getCsuSubtype)
                .filter(value -> !value.isBlank());
        return BaseResponse.ok(Map.of("exam_id", id.toString(),
                "status", classification.isPresent() ? "completed" : "unavailable",
                "phan_nhom_csu", classification.orElse("")));
    }
}
