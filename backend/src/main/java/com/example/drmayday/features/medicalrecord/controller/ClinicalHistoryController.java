package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.medicalrecord.service.ClinicalHistoryData;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1")
@PreAuthorize("hasAnyRole('ADMIN','BAC_SI')")
public class ClinicalHistoryController {
    private final ClinicalHistoryData history;

    @PutMapping("/allergy-context")
    public BaseResponse<JsonNode> allergy(@RequestBody JsonNode input) {
        return BaseResponse.ok(history.write(ClinicalHistoryData.Kind.ALLERGY, input));
    }

    @PutMapping("/previous-episodes")
    public BaseResponse<JsonNode> previous(@RequestBody JsonNode input) {
        return BaseResponse.ok(history.write(ClinicalHistoryData.Kind.PREVIOUS, input));
    }

    @PutMapping("/infection-status")
    public BaseResponse<JsonNode> infection(@RequestBody JsonNode input) {
        return BaseResponse.ok(history.write(ClinicalHistoryData.Kind.INFECTION, input));
    }
}
