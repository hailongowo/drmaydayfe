package com.example.drmayday.features.triage.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.triage.dto.RedAlertConfigResponse;
import com.example.drmayday.features.triage.dto.RedAlertScreeningResponse;
import com.example.drmayday.features.triage.dto.SubmitRedAlertRequest;
import com.example.drmayday.features.triage.dto.SubmitRedAlertResult;
import com.example.drmayday.features.triage.dto.UpdateEmergencyCallRequest;
import com.example.drmayday.features.triage.service.RedFlagScreeningService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoints for public pre-login red-flag anaphylaxis triage and authenticated session linking/history.
 */
@RestController
@RequestMapping("/api/v1/triage/red-alert")
@RequiredArgsConstructor
public class RedFlagScreeningController {

    private final RedFlagScreeningService redFlagScreeningService;

    /** TRIAGE_GET_RED_ALERT_CONFIG - Returns red-flag screening questions and emergency contact config. */
    @GetMapping("/config")
    public ResponseEntity<BaseResponse<RedAlertConfigResponse>> getRedAlertConfig() {
        return ResponseEntity.ok(BaseResponse.ok(redFlagScreeningService.getRedAlertConfig()));
    }

    /** TRIAGE_SUBMIT_RED_ALERT - Submits or idempotently updates a red-flag screening session. */
    @PostMapping
    public ResponseEntity<BaseResponse<RedAlertScreeningResponse>> submitRedAlert(
            @Valid @RequestBody(required = false) SubmitRedAlertRequest request) {
        SubmitRedAlertResult result = redFlagScreeningService.submitRedAlert(request);
        if (result.created()) {
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(BaseResponse.created("Ghi nhận lượt sàng lọc báo động đỏ thành công", result.screening()));
        }
        return ResponseEntity.ok(
                BaseResponse.success("Cập nhật lượt sàng lọc báo động đỏ thành công", result.screening()));
    }

    /** TRIAGE_UPDATE_EMERGENCY_CALL - Records emergency call confirmation and button press for a session. */
    @PutMapping("/{session_id}/emergency-call")
    public ResponseEntity<BaseResponse<RedAlertScreeningResponse>> updateEmergencyCall(
            @PathVariable("session_id") String sessionId,
            @Valid @RequestBody(required = false) UpdateEmergencyCallRequest request) {
        RedAlertScreeningResponse response = redFlagScreeningService.updateEmergencyCall(sessionId, request);
        return ResponseEntity.ok(BaseResponse.success("Cập nhật thông tin gọi cấp cứu thành công", response));
    }

    /** TRIAGE_ATTACH_PATIENT - Links an anonymous screening session to the authenticated patient. */
    @PostMapping("/{session_id}/attach-patient")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<BaseResponse<RedAlertScreeningResponse>> attachPatient(
            @PathVariable("session_id") String sessionId) {
        RedAlertScreeningResponse response = redFlagScreeningService.attachPatient(sessionId);
        return ResponseEntity.ok(BaseResponse.success("Gắn hồ sơ bệnh nhân vào lượt sàng lọc thành công", response));
    }

    /** TRIAGE_LIST_RED_ALERTS - Lists red-flag screening history for the patient or authorized staff. */
    @GetMapping
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<List<RedAlertScreeningResponse>>> listRedAlerts(
            @RequestParam(value = "patient_id", required = false) String patientId,
            @RequestParam(value = "has_anaphylaxis_risk", required = false) Boolean hasAnaphylaxisRisk) {
        return ResponseEntity.ok(BaseResponse.ok(
                redFlagScreeningService.listRedAlerts(patientId, hasAnaphylaxisRisk)));
    }
}
