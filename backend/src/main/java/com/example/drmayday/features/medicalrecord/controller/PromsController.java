package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.medicalrecord.dto.PromsResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPromsRequest;
import com.example.drmayday.features.medicalrecord.service.PromsService;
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
@RequestMapping("/api/v1/proms")
public class PromsController {

    private final PromsService promsService;

    public PromsController(PromsService promsService) {
        this.promsService = promsService;
    }

    /**
     * CHRONIC_UPSERT_PROMS - Creates or updates UCT/AECT/ACT/DLQI/CU-Q2oL scores for a chronic exam.
     */
    @PutMapping
    @PreAuthorize("hasAnyRole('DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<PromsResponse>> upsertProms(
            @Valid @RequestBody(required = false) UpsertPromsRequest req) {
        return ResponseEntity.ok(BaseResponse.success(
                "Cập nhật kết quả PROMs thành công",
                promsService.upsertProms(req)));
    }

    /**
     * CHRONIC_GET_PROMS - Retrieves the PROMs scores associated with a chronic exam.
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','NURSE','ADMIN')")
    public ResponseEntity<BaseResponse<PromsResponse>> getProms(
            @RequestParam(name = "exam_id", required = false) Long examId) {
        return ResponseEntity.ok(BaseResponse.ok(promsService.getProms(examId)));
    }
}
