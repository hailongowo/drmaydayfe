package com.example.drmayday.features.screening.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.features.screening.dto.RedFlagScreeningRequest;
import com.example.drmayday.features.screening.dto.RedFlagScreeningResponse;
import com.example.drmayday.repository.RedFlagScreeningRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

@Service
@RequiredArgsConstructor
public class RedFlagScreeningService {
    private static final String VERSION = "APP_GD1_V1";
    private final RedFlagScreeningRepository screenings;

    @Transactional
    public RedFlagScreeningResponse submit(RedFlagScreeningRequest request) {
        if (request.applicationSessionId() == null || !VERSION.equals(request.questionnaireVersion())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        }

        boolean breathing = requiredFlag(request.breathingDifficulty());
        boolean dizziness = requiredFlag(request.dizziness());
        boolean swelling = requiredFlag(request.swelling());
        boolean abdominal = requiredFlag(request.abdominalSymptoms());
        screenings.insertAnonymous(request.applicationSessionId(), VERSION, breathing, dizziness, swelling, abdominal);
        var saved = screenings.findByApplicationSessionId(request.applicationSessionId()).orElseThrow();

        if (!VERSION.equals(saved.getQuestionnaireVersion())
                || saved.getHasBreathingDifficultyOrWheezingOrThroatTightness() != breathing
                || saved.getHasDizzinessOrChestTightnessOrFainting() != dizziness
                || saved.getHasLipTongueOrThroatSwelling() != swelling
                || saved.getHasAbdominalPainOrPersistentVomiting() != abdominal) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Phiên sàng lọc đã có câu trả lời khác.");
        }
        return new RedFlagScreeningResponse(saved.getScreeningId(), saved.getHasAnaphylaxisRisk());
    }

    private static boolean requiredFlag(JsonNode value) {
        if (value == null || !value.isBoolean()) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Chọn các dấu hiệu hoặc xác nhận không có dấu hiệu.");
        }
        return value.booleanValue();
    }
}
