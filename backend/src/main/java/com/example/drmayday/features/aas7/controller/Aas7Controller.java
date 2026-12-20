package com.example.drmayday.features.aas7.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.aas7.dto.Aas7DailyScoreResponse;
import com.example.drmayday.features.aas7.dto.AasScoreResponse;
import com.example.drmayday.features.aas7.dto.CreateAasScoreRequest;
import com.example.drmayday.features.aas7.dto.UpdateAasScoreRequest;
import com.example.drmayday.features.aas7.service.Aas7Service;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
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

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class Aas7Controller {

    private final Aas7Service aas7Service;

    /**
     * AAS7_SCORE_CREATE_DAILY_SCORE - Saves the caller's angioedema diary entry for one day.
     */
    @PostMapping("/aas7-scores")
    @PreAuthorize("hasAnyRole('PATIENT','BENH_NHAN')")
    public ResponseEntity<BaseResponse<AasScoreResponse>> createAasScore(
            @Valid @RequestBody CreateAasScoreRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BaseResponse.created(aas7Service.createScore(request)));
    }

    /**
     * AAS7_SCORE_UPDATE_DAILY_SCORE - Corrects the caller's diary entry without changing its date or patient.
     */
    @PutMapping("/aas7-scores/{aas7_score_id}")
    @PreAuthorize("hasAnyRole('PATIENT','BENH_NHAN')")
    public ResponseEntity<BaseResponse<AasScoreResponse>> updateAasScore(
            @PathVariable("aas7_score_id") Long aas7ScoreId,
            @Valid @RequestBody UpdateAasScoreRequest request) {
        return ResponseEntity.ok(BaseResponse.ok(aas7Service.updateScore(aas7ScoreId, request)));
    }

    /**
     * AAS7_SCORE_LIST_PATIENT_SCORES - Returns a patient's diary history, newest first.
     */
    @GetMapping("/aas7-scores/patient/{patient_id}")
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<List<Aas7DailyScoreResponse>>> listAasScores(
            @PathVariable("patient_id") Long patientId,
            @RequestParam(name = "from_date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(name = "to_date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return ResponseEntity.ok(BaseResponse.ok(aas7Service.getPatientScores(patientId, fromDate, toDate)));
    }
}
