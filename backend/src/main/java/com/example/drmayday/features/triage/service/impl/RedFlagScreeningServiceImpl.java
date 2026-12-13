package com.example.drmayday.features.triage.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.common.security.UserPrincipal;
import com.example.drmayday.entity.Person;
import com.example.drmayday.entity.RedFlagScreening;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.triage.config.TriageProperties;
import com.example.drmayday.features.triage.dto.RedAlertConfigResponse;
import com.example.drmayday.features.triage.dto.RedAlertScreeningResponse;
import com.example.drmayday.features.triage.dto.SubmitRedAlertRequest;
import com.example.drmayday.features.triage.dto.SubmitRedAlertResult;
import com.example.drmayday.features.triage.dto.UpdateEmergencyCallRequest;
import com.example.drmayday.features.triage.service.RedFlagScreeningService;
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.RedFlagScreeningRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Implementation of red-flag anaphylaxis triage screening workflows, enforcing database constraints,
 * idempotent session retries, and patient privacy boundaries.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RedFlagScreeningServiceImpl implements RedFlagScreeningService {

    private static final String ROUTING_ANAPHYLAXIS_RISK = "NGUY_CO_PHAN_VE";
    private static final String ROUTING_NEXT_STEP = "CHUYEN_BUOC_1";
    private static final String EMERGENCY_WARNING_MESSAGE =
            "Cảnh báo nguy cơ sốc phản vệ! Vui lòng gọi cấp cứu 115 hoặc đến cơ sở y tế gần nhất ngay lập tức.";
    private static final Pattern EMERGENCY_PHONE_PATTERN = Pattern.compile("^[0-9+\\-\\s]{3,20}$");
    private static final int MAX_VERSION_LENGTH = 30;
    private static final int MAX_PHONE_LENGTH = 20;

    private final RedFlagScreeningRepository redFlagScreeningRepository;
    private final UserAccountRepository userAccountRepository;
    private final PatientRepository patientRepository;
    private final TriageProperties triageProperties;

    /** TRIAGE_GET_RED_ALERT_CONFIG - Returns active questionnaire metadata, emergency hotline, and 4 checklist prompts. */
    @Override
    @Transactional(readOnly = true)
    public RedAlertConfigResponse getRedAlertConfig() {
        List<RedAlertConfigResponse.QuestionItem> questions = List.of(
                RedAlertConfigResponse.QuestionItem.builder()
                        .fieldKey("has_breathing_difficulty")
                        .label("Khó thở, thở khò khè hoặc nghẹn họng")
                        .description("Khó thở, thở khò khè hoặc cảm giác nghẹn họng.")
                        .build(),
                RedAlertConfigResponse.QuestionItem.builder()
                        .fieldKey("has_dizziness_or_chest_tightness")
                        .label("Chóng mặt, tức ngực hoặc sắp ngất")
                        .description("Chóng mặt, xây xẩm mặt mày, tức ngực hoặc cảm thấy sắp ngất.")
                        .build(),
                RedAlertConfigResponse.QuestionItem.builder()
                        .fieldKey("has_lip_tongue_or_throat_swelling")
                        .label("Sưng môi, lưỡi hoặc cổ họng")
                        .description("Sưng nề nhanh ở môi, lưỡi hoặc cổ họng.")
                        .build(),
                RedAlertConfigResponse.QuestionItem.builder()
                        .fieldKey("has_abdominal_pain_or_persistent_vomiting")
                        .label("Đau bụng quặn hoặc nôn liên tục")
                        .description("Đau bụng quặn hoặc nôn mửa liên tục.")
                        .build()
        );

        return RedAlertConfigResponse.builder()
                .questionnaireVersion(triageProperties.getQuestionnaireVersion())
                .defaultEmergencyPhone(triageProperties.getDefaultEmergencyPhone())
                .emergencyWarningMessage(EMERGENCY_WARNING_MESSAGE)
                .questions(questions)
                .build();
    }

    /** TRIAGE_SUBMIT_RED_ALERT - Validates symptom responses, enforces DB check rules, and performs idempotent upsert. */
    @Override
    @Transactional
    public SubmitRedAlertResult submitRedAlert(SubmitRedAlertRequest request) {
        if (request == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu dữ liệu sàng lọc báo động đỏ");
        }

        UUID sessionUuid = request.getApplicationSessionId() == null
                ? UUID.randomUUID()
                : parseUuid(request.getApplicationSessionId(),
                        "Mã phiên ứng dụng (application_session_id) phải đúng định dạng UUID");

        String version = resolveQuestionnaireVersion(request.getQuestionnaireVersion());

        Boolean breathingDifficulty = requireSymptomFlag(request.getHasBreathingDifficulty(), "has_breathing_difficulty");
        Boolean dizzinessOrChestTightness = requireSymptomFlag(
                request.getHasDizzinessOrChestTightness(), "has_dizziness_or_chest_tightness");
        Boolean lipTongueOrThroatSwelling = requireSymptomFlag(
                request.getHasLipTongueOrThroatSwelling(), "has_lip_tongue_or_throat_swelling");
        Boolean abdominalPainOrVomiting = requireSymptomFlag(
                request.getHasAbdominalPainOrPersistentVomiting(), "has_abdominal_pain_or_persistent_vomiting");

        boolean hasRisk = breathingDifficulty
                || dizzinessOrChestTightness
                || lipTongueOrThroatSwelling
                || abdominalPainOrVomiting;

        boolean buttonPressed = Boolean.TRUE.equals(request.getEmergencyCallButtonPressed());
        if (hasRisk) {
            if (request.getConfirmedEmergencyCall() == null) {
                throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                        "Khi có dấu hiệu nguy cơ phản vệ, bắt buộc gửi trạng thái xác nhận gọi cấp cứu (confirmed_emergency_call)");
            }
        } else {
            if (request.getConfirmedEmergencyCall() != null) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "Không có dấu hiệu nguy cơ phản vệ nên không được truyền confirmed_emergency_call");
            }
            if (buttonPressed) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "Không có dấu hiệu nguy cơ phản vệ nên không thể đánh dấu đã nhấn nút gọi cấp cứu");
            }
        }

        OffsetDateTime now = OffsetDateTime.now();
        ValidatedEmergencyCall validatedCall = validateEmergencyCallDetails(
                request.getConfirmedEmergencyCall(),
                buttonPressed,
                request.getEmergencyPhoneNumber(),
                request.getEmergencyCallPressedAt(),
                now
        );

        TimestampPair timestamps = resolveTimestamps(request.getStartedAt(), request.getCompletedAt(), now);
        Long callerPatientId = resolveOptionalAuthenticatedPatientId();

        Optional<RedFlagScreening> existingOpt = redFlagScreeningRepository.findByApplicationSessionId(sessionUuid);
        if (existingOpt.isPresent()) {
            RedFlagScreening existing = existingOpt.get();
            enforceSubmitRetryOwnership(existing, callerPatientId);

            if (existing.getPatientId() == null && callerPatientId != null) {
                existing.setPatientId(callerPatientId);
            }
            existing.setQuestionnaireVersion(version);
            existing.setHasBreathingDifficultyOrWheezingOrThroatTightness(breathingDifficulty);
            existing.setHasDizzinessOrChestTightnessOrFainting(dizzinessOrChestTightness);
            existing.setHasLipTongueOrThroatSwelling(lipTongueOrThroatSwelling);
            existing.setHasAbdominalPainOrPersistentVomiting(abdominalPainOrVomiting);
            existing.setConfirmedEmergencyCall(request.getConfirmedEmergencyCall());
            existing.setEmergencyCallButtonPressed(buttonPressed);
            existing.setEmergencyPhoneNumber(validatedCall.phoneNumber());
            existing.setEmergencyCallPressedAt(validatedCall.pressedAt());
            existing.setStartedAt(timestamps.startedAt());
            existing.setCompletedAt(timestamps.completedAt());
            existing.setUpdatedAt(now);

            RedFlagScreening saved = redFlagScreeningRepository.saveAndFlush(existing);
            log.info("Updated existing red-flag screening sessionId={} screeningId={} hasRisk={}",
                    sessionUuid, saved.getScreeningId(), hasRisk);
            return new SubmitRedAlertResult(toResponse(saved), false);
        }

        RedFlagScreening created = RedFlagScreening.builder()
                .applicationSessionId(sessionUuid)
                .patientId(callerPatientId)
                .questionnaireVersion(version)
                .hasBreathingDifficultyOrWheezingOrThroatTightness(breathingDifficulty)
                .hasDizzinessOrChestTightnessOrFainting(dizzinessOrChestTightness)
                .hasLipTongueOrThroatSwelling(lipTongueOrThroatSwelling)
                .hasAbdominalPainOrPersistentVomiting(abdominalPainOrVomiting)
                .confirmedEmergencyCall(request.getConfirmedEmergencyCall())
                .emergencyCallButtonPressed(buttonPressed)
                .emergencyPhoneNumber(validatedCall.phoneNumber())
                .emergencyCallPressedAt(validatedCall.pressedAt())
                .startedAt(timestamps.startedAt())
                .completedAt(timestamps.completedAt())
                .updatedAt(now)
                .build();

        RedFlagScreening saved = redFlagScreeningRepository.saveAndFlush(created);
        log.info("Created new red-flag screening sessionId={} screeningId={} hasRisk={}",
                sessionUuid, saved.getScreeningId(), hasRisk);
        return new SubmitRedAlertResult(toResponse(saved), true);
    }

    /** TRIAGE_UPDATE_EMERGENCY_CALL - Updates confirmation and dial-button state on a high-risk screening session. */
    @Override
    @Transactional
    public RedAlertScreeningResponse updateEmergencyCall(String sessionId, UpdateEmergencyCallRequest request) {
        UUID sessionUuid = parseUuid(sessionId, "Mã phiên ứng dụng (session_id) phải đúng định dạng UUID");
        if (request == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu thông tin cập nhật gọi cấp cứu");
        }
        if (request.getConfirmedEmergencyCall() == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    "Thiếu trạng thái xác nhận gọi cấp cứu (confirmed_emergency_call)");
        }
        if (request.getEmergencyCallButtonPressed() == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    "Thiếu trạng thái đã nhấn nút gọi cấp cứu (emergency_call_button_pressed)");
        }

        RedFlagScreening existing = redFlagScreeningRepository.findByApplicationSessionId(sessionUuid)
                .orElseThrow(() -> new AppException(ErrorCode.RED_ALERT_SCREENING_NOT_FOUND));

        enforceEmergencyUpdatePatientOwnershipIfAuthenticatedPatient(existing);

        if (!computeAnaphylaxisRisk(existing)) {
            throw new AppException(ErrorCode.RED_ALERT_NO_ANAPHYLAXIS_RISK);
        }

        OffsetDateTime now = OffsetDateTime.now();
        ValidatedEmergencyCall validatedCall = validateEmergencyCallDetails(
                request.getConfirmedEmergencyCall(),
                request.getEmergencyCallButtonPressed(),
                request.getEmergencyPhoneNumber(),
                request.getEmergencyCallPressedAt(),
                now
        );

        existing.setConfirmedEmergencyCall(request.getConfirmedEmergencyCall());
        existing.setEmergencyCallButtonPressed(request.getEmergencyCallButtonPressed());
        existing.setEmergencyPhoneNumber(validatedCall.phoneNumber());
        existing.setEmergencyCallPressedAt(validatedCall.pressedAt());
        existing.setUpdatedAt(now);

        RedFlagScreening saved = redFlagScreeningRepository.saveAndFlush(existing);
        log.info("Updated emergency call state for screeningId={} pressed={}",
                saved.getScreeningId(), saved.getEmergencyCallButtonPressed());
        return toResponse(saved);
    }

    /** TRIAGE_ATTACH_PATIENT - Links an anonymous red-flag session to the currently authenticated patient. */
    @Override
    @Transactional
    public RedAlertScreeningResponse attachPatient(String sessionId) {
        UUID sessionUuid = parseUuid(sessionId, "Mã phiên ứng dụng (session_id) phải đúng định dạng UUID");
        Long patientId = requireCurrentPatientId();

        RedFlagScreening existing = redFlagScreeningRepository.findByApplicationSessionId(sessionUuid)
                .orElseThrow(() -> new AppException(ErrorCode.RED_ALERT_SCREENING_NOT_FOUND));

        if (existing.getPatientId() == null) {
            existing.setPatientId(patientId);
            existing.setUpdatedAt(OffsetDateTime.now());
            RedFlagScreening saved = redFlagScreeningRepository.saveAndFlush(existing);
            log.info("Attached patientId={} to screeningId={}", patientId, saved.getScreeningId());
            return toResponse(saved);
        }

        if (existing.getPatientId().equals(patientId)) {
            return toResponse(existing);
        }

        throw new AppException(ErrorCode.RED_ALERT_ALREADY_ATTACHED);
    }

    /** TRIAGE_LIST_RED_ALERTS - Lists screening history scoped to the caller role and optional filters. */
    @Override
    @Transactional(readOnly = true)
    public List<RedAlertScreeningResponse> listRedAlerts(String patientIdParam, Boolean hasAnaphylaxisRisk) {
        Long requestedPatientId = parseOptionalPositiveId(patientIdParam);

        List<RedFlagScreening> screenings;
        if (SecurityUtils.hasRole("DOCTOR") || SecurityUtils.hasRole("ADMIN")) {
            screenings = redFlagScreeningRepository.searchScreenings(requestedPatientId, hasAnaphylaxisRisk);
        } else {
            Long callerPersonId = requireCurrentPatientId();
            if (requestedPatientId != null && !requestedPatientId.equals(callerPersonId)) {
                throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
            }
            screenings = redFlagScreeningRepository.searchScreenings(callerPersonId, hasAnaphylaxisRisk);
        }

        return screenings.stream().map(this::toResponse).toList();
    }

    private UUID parseUuid(String rawValue, String errorMessage) {
        if (rawValue == null || rawValue.isBlank()) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, errorMessage);
        }
        try {
            return UUID.fromString(rawValue.trim());
        } catch (IllegalArgumentException ex) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, errorMessage);
        }
    }

    private String resolveQuestionnaireVersion(String rawVersion) {
        if (rawVersion == null) {
            return triageProperties.getQuestionnaireVersion();
        }
        String trimmed = rawVersion.trim();
        if (trimmed.isEmpty() || trimmed.length() > MAX_VERSION_LENGTH) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "Phiên bản bộ câu hỏi không được để trống và tối đa 30 ký tự");
        }
        return trimmed;
    }

    private Boolean requireSymptomFlag(Boolean value, String fieldName) {
        if (value == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    "Thiếu câu trả lời cho dấu hiệu " + fieldName);
        }
        return value;
    }

    private ValidatedEmergencyCall validateEmergencyCallDetails(
            Boolean confirmedEmergencyCall,
            boolean buttonPressed,
            String rawPhone,
            OffsetDateTime pressedAt,
            OffsetDateTime now) {
        if (buttonPressed) {
            if (!Boolean.TRUE.equals(confirmedEmergencyCall)) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "Chỉ được đánh dấu đã nhấn nút gọi cấp cứu khi đã xác nhận muốn gọi cấp cứu (confirmed_emergency_call = true)");
            }
            if (rawPhone == null) {
                throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER,
                        "Khi đã nhấn nút gọi cấp cứu, bắt buộc cung cấp số điện thoại cấp cứu (emergency_phone_number)");
            }
            String trimmedPhone = rawPhone.trim();
            if (trimmedPhone.isEmpty()
                    || trimmedPhone.length() > MAX_PHONE_LENGTH
                    || !EMERGENCY_PHONE_PATTERN.matcher(trimmedPhone).matches()) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "Số điện thoại cấp cứu không hợp lệ (chỉ gồm chữ số, +, -, khoảng trắng và dài 3-20 ký tự)");
            }
            return new ValidatedEmergencyCall(trimmedPhone, pressedAt != null ? pressedAt : now);
        }

        if (rawPhone != null || pressedAt != null) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "Không được gửi số điện thoại hoặc thời điểm gọi cấp cứu khi emergency_call_button_pressed là false");
        }
        return new ValidatedEmergencyCall(null, null);
    }

    private TimestampPair resolveTimestamps(OffsetDateTime startedAt, OffsetDateTime completedAt, OffsetDateTime now) {
        if (startedAt == null && completedAt == null) {
            return new TimestampPair(now, now);
        }
        if (startedAt != null && completedAt == null) {
            OffsetDateTime resolvedCompletedAt = now.isBefore(startedAt) ? startedAt : now;
            return new TimestampPair(startedAt, resolvedCompletedAt);
        }
        if (startedAt == null) {
            return new TimestampPair(completedAt, completedAt);
        }
        if (completedAt.isBefore(startedAt)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "Thời điểm hoàn tất không được nhỏ hơn thời điểm bắt đầu");
        }
        return new TimestampPair(startedAt, completedAt);
    }

    private Long resolveOptionalAuthenticatedPatientId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof UserPrincipal principal)
                || !SecurityUtils.hasRole("PATIENT")
                || principal.getUserId() == null) {
            return null;
        }
        return userAccountRepository.findById(principal.getUserId())
                .flatMap(userAccount -> Optional.ofNullable(userAccount.getPerson()))
                .map(person -> person.getPersonId())
                .filter(patientRepository::existsById)
                .orElse(null);
    }

    private void enforceSubmitRetryOwnership(RedFlagScreening existing, Long callerPatientId) {
        if (existing.getPatientId() == null) {
            return;
        }
        if (callerPatientId == null) {
            Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
            if (authentication != null
                    && authentication.isAuthenticated()
                    && authentication.getPrincipal() instanceof UserPrincipal) {
                throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
            }
            throw new AppException(ErrorCode.RED_ALERT_ALREADY_ATTACHED);
        }
        if (!existing.getPatientId().equals(callerPatientId)) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

    private void enforceEmergencyUpdatePatientOwnershipIfAuthenticatedPatient(RedFlagScreening existing) {
        if (existing.getPatientId() == null) {
            return;
        }
        Long callerPatientId = resolveOptionalAuthenticatedPatientId();
        if (callerPatientId != null && !existing.getPatientId().equals(callerPatientId)) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
    }

    private Long requireCurrentPatientId() {
        Long userId = SecurityUtils.getCurrentUserId();
        UserAccount account = userAccountRepository.findById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND));
        Person person = account.getPerson();
        if (person == null || person.getPersonId() == null) {
            throw new AppException(ErrorCode.USER_ACCOUNT_NOT_FOUND);
        }
        Long personId = person.getPersonId();
        if (!patientRepository.existsById(personId)) {
            throw new AppException(ErrorCode.PATIENT_PROFILE_NOT_FOUND);
        }
        return personId;
    }

    private Long parseOptionalPositiveId(String patientIdParam) {
        if (patientIdParam == null || patientIdParam.isBlank()) {
            return null;
        }
        try {
            long parsed = Long.parseLong(patientIdParam.trim());
            if (parsed <= 0) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "Mã bệnh nhân (patient_id) phải là số nguyên dương");
            }
            return parsed;
        } catch (NumberFormatException ex) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                    "Mã bệnh nhân (patient_id) phải là số nguyên dương");
        }
    }

    private boolean computeAnaphylaxisRisk(RedFlagScreening entity) {
        return Boolean.TRUE.equals(entity.getHasBreathingDifficultyOrWheezingOrThroatTightness())
                || Boolean.TRUE.equals(entity.getHasDizzinessOrChestTightnessOrFainting())
                || Boolean.TRUE.equals(entity.getHasLipTongueOrThroatSwelling())
                || Boolean.TRUE.equals(entity.getHasAbdominalPainOrPersistentVomiting());
    }

    private RedAlertScreeningResponse toResponse(RedFlagScreening entity) {
        boolean risk = entity.getHasAnaphylaxisRisk() != null
                ? entity.getHasAnaphylaxisRisk()
                : computeAnaphylaxisRisk(entity);
        String routing = entity.getRoutingResult() != null
                ? entity.getRoutingResult()
                : (risk ? ROUTING_ANAPHYLAXIS_RISK : ROUTING_NEXT_STEP);
        String recommendedPhone = risk ? triageProperties.getDefaultEmergencyPhone() : null;

        return RedAlertScreeningResponse.builder()
                .screeningId(entity.getScreeningId())
                .applicationSessionId(entity.getApplicationSessionId())
                .patientId(entity.getPatientId())
                .questionnaireVersion(entity.getQuestionnaireVersion())
                .hasBreathingDifficulty(entity.getHasBreathingDifficultyOrWheezingOrThroatTightness())
                .hasDizzinessOrChestTightness(entity.getHasDizzinessOrChestTightnessOrFainting())
                .hasLipTongueOrThroatSwelling(entity.getHasLipTongueOrThroatSwelling())
                .hasAbdominalPainOrPersistentVomiting(entity.getHasAbdominalPainOrPersistentVomiting())
                .hasAnaphylaxisRisk(risk)
                .routingResult(routing)
                .confirmedEmergencyCall(entity.getConfirmedEmergencyCall())
                .emergencyCallButtonPressed(entity.getEmergencyCallButtonPressed())
                .emergencyPhoneNumber(entity.getEmergencyPhoneNumber())
                .emergencyCallPressedAt(entity.getEmergencyCallPressedAt())
                .startedAt(entity.getStartedAt())
                .completedAt(entity.getCompletedAt())
                .updatedAt(entity.getUpdatedAt())
                .recommendedEmergencyPhone(recommendedPhone)
                .build();
    }

    private record ValidatedEmergencyCall(String phoneNumber, OffsetDateTime pressedAt) {
    }

    private record TimestampPair(OffsetDateTime startedAt, OffsetDateTime completedAt) {
    }
}
