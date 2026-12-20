package com.example.drmayday.features.aas7.service;

import com.example.drmayday.features.aas7.dto.Aas7DailyScoreResponse;
import com.example.drmayday.features.aas7.dto.AasScoreResponse;
import com.example.drmayday.features.aas7.dto.CreateAasScoreRequest;
import com.example.drmayday.features.aas7.dto.UpdateAasScoreRequest;

import java.time.LocalDate;
import java.util.List;

public interface Aas7Service {

    AasScoreResponse createScore(CreateAasScoreRequest request);

    AasScoreResponse updateScore(Long aas7ScoreId, UpdateAasScoreRequest request);

    List<Aas7DailyScoreResponse> getPatientScores(Long patientId, LocalDate fromDate, LocalDate toDate);
}
