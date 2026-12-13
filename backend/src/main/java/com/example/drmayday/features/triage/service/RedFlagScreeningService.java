package com.example.drmayday.features.triage.service;

import com.example.drmayday.features.triage.dto.RedAlertConfigResponse;
import com.example.drmayday.features.triage.dto.RedAlertScreeningResponse;
import com.example.drmayday.features.triage.dto.SubmitRedAlertRequest;
import com.example.drmayday.features.triage.dto.SubmitRedAlertResult;
import com.example.drmayday.features.triage.dto.UpdateEmergencyCallRequest;

import java.util.List;

/**
 * Service contract for public and authenticated red-flag anaphylaxis triage operations.
 */
public interface RedFlagScreeningService {

    RedAlertConfigResponse getRedAlertConfig();

    SubmitRedAlertResult submitRedAlert(SubmitRedAlertRequest request);

    RedAlertScreeningResponse updateEmergencyCall(String sessionId, UpdateEmergencyCallRequest request);

    RedAlertScreeningResponse attachPatient(String sessionId);

    List<RedAlertScreeningResponse> listRedAlerts(String patientIdParam, Boolean hasAnaphylaxisRisk);
}
