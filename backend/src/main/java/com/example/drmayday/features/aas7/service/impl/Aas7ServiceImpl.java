package com.example.drmayday.features.aas7.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.DailyAasLog;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.UserAccount;
import com.example.drmayday.features.aas7.dto.Aas7DailyScoreResponse;
import com.example.drmayday.features.aas7.dto.AasScoreResponse;
import com.example.drmayday.features.aas7.dto.CreateAasScoreRequest;
import com.example.drmayday.features.aas7.dto.UpdateAasScoreRequest;
import com.example.drmayday.features.aas7.service.Aas7Service;
import com.example.drmayday.repository.ChronicUrticariaRecordRepository;
import com.example.drmayday.repository.DailyAasLogRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class Aas7ServiceImpl implements Aas7Service {

    private static final String RECORD_TYPE_CHRONIC = "MAN";
    private static final String UNIQUE_PATIENT_DAY = "uq_nhatkyaas_benhnhan_ngay";
    private static final int ONSET_MAX_LENGTH = 50;
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_ITEM_SCORE = 3;

    private final DailyAasLogRepository dailyAasLogRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final ChronicUrticariaRecordRepository chronicUrticariaRecordRepository;
    private final UserAccountRepository userAccountRepository;
    private final Clock clock;

    /** AAS7_SCORE_CREATE_DAILY_SCORE - One entry per patient per day; the database computes the daily total. */
    @Override
    @Transactional
    public AasScoreResponse createScore(CreateAasScoreRequest request) {
        if (request == null || request.getHasSwellingEpisode() == null) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu has_swelling_episode");
        }
        boolean swelling = request.getHasSwellingEpisode();
        Integer discomfort = request.getDiscomfortLevel();
        Integer limitation = request.getActivityLimitation();
        Integer appearance = request.getAppearanceImpact();
        Integer severity = request.getOverallSeverity();

        requireInRange(discomfort, limitation, appearance, severity);
        if (swelling) {
            requireAllScores(discomfort, limitation, appearance, severity);
        } else {
            requireNoScores(discomfort, limitation, appearance, severity);
        }
        String onsetAt = normalizeOnset(request.getOnsetAt());

        Long patientId = resolveCallerPatientId();
        if (request.getRecordId() != null) {
            requireOwnChronicRecord(request.getRecordId(), patientId);
        }

        LocalDate today = today();
        LocalDate trackingDate = request.getDate() != null ? request.getDate() : today;
        if (trackingDate.isAfter(today)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "date không được sau ngày hôm nay");
        }
        if (dailyAasLogRepository.existsByPatientIdAndTrackingDate(patientId, trackingDate)) {
            throw duplicateDay();
        }

        DailyAasLog entry = DailyAasLog.builder()
                .patientId(patientId)
                .chronicMedicalRecordId(request.getRecordId())
                .trackingDate(trackingDate)
                .hasAngioedemaEpisode(swelling)
                .onsetAt(onsetAt)
                .discomfortLevel(toShort(discomfort))
                .activityLimitation(toShort(limitation))
                .appearanceImpact(toShort(appearance))
                .overallSeverity(toShort(severity))
                .updatedAt(OffsetDateTime.now())
                .build();

        try {
            return toResponse(dailyAasLogRepository.saveAndFlush(entry));
        } catch (DataIntegrityViolationException ex) {
            // A concurrent request can pass the existence check above.
            if (isDuplicateDay(ex)) {
                throw duplicateDay();
            }
            throw ex;
        }
    }

    /** AAS7_SCORE_UPDATE_DAILY_SCORE - Merges the supplied fields; an entry without swelling keeps no scores. */
    @Override
    @Transactional
    public AasScoreResponse updateScore(Long aas7ScoreId, UpdateAasScoreRequest request) {
        if (request == null || Stream.of(request.getHasSwellingEpisode(), request.getOnsetAt(),
                        request.getDiscomfortLevel(), request.getActivityLimitation(),
                        request.getAppearanceImpact(), request.getOverallSeverity())
                .allMatch(Objects::isNull)) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Cần gửi ít nhất một trường để cập nhật");
        }

        DailyAasLog entry = dailyAasLogRepository.findById(aas7ScoreId)
                .orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy nhật ký AAS"));
        if (!entry.getPatientId().equals(resolveCallerPatientId())) {
            throw accessDenied();
        }

        requireInRange(request.getDiscomfortLevel(), request.getActivityLimitation(),
                request.getAppearanceImpact(), request.getOverallSeverity());

        boolean swelling = request.getHasSwellingEpisode() != null
                ? request.getHasSwellingEpisode()
                : entry.getHasAngioedemaEpisode();
        Short discomfort = null;
        Short limitation = null;
        Short appearance = null;
        Short severity = null;
        if (swelling) {
            discomfort = merge(request.getDiscomfortLevel(), entry.getDiscomfortLevel());
            limitation = merge(request.getActivityLimitation(), entry.getActivityLimitation());
            appearance = merge(request.getAppearanceImpact(), entry.getAppearanceImpact());
            severity = merge(request.getOverallSeverity(), entry.getOverallSeverity());
            requireAllScores(discomfort, limitation, appearance, severity);
        } else if (request.getHasSwellingEpisode() == null) {
            // Scores sent to a no-swelling entry would be lost silently. An explicit false clears them instead.
            requireNoScores(request.getDiscomfortLevel(), request.getActivityLimitation(),
                    request.getAppearanceImpact(), request.getOverallSeverity());
        }
        String onsetAt = request.getOnsetAt() != null ? normalizeOnset(request.getOnsetAt()) : entry.getOnsetAt();

        entry.setHasAngioedemaEpisode(swelling);
        entry.setOnsetAt(onsetAt);
        entry.setDiscomfortLevel(discomfort);
        entry.setActivityLimitation(limitation);
        entry.setAppearanceImpact(appearance);
        entry.setOverallSeverity(severity);
        entry.setUpdatedAt(OffsetDateTime.now());

        return toResponse(dailyAasLogRepository.saveAndFlush(entry));
    }

    /** AAS7_SCORE_LIST_PATIENT_SCORES - Patients read only their own history; doctors and admins read any patient. */
    @Override
    @Transactional(readOnly = true)
    public List<Aas7DailyScoreResponse> getPatientScores(Long patientId, LocalDate fromDate, LocalDate toDate) {
        requireReadAccess(patientId);
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "from_date phải nhỏ hơn hoặc bằng to_date");
        }
        return dailyAasLogRepository.findByPatientIdFiltered(patientId, fromDate, toDate).stream()
                .map(this::toListItem)
                .toList();
    }

    // The server timezone must not decide which day it is for the patient.
    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), VIETNAM_ZONE);
    }

    private void requireReadAccess(Long patientId) {
        if (!SecurityUtils.hasRole("DOCTOR") && !SecurityUtils.hasRole("ADMIN")
                && !patientId.equals(resolveCallerPatientId())) {
            throw accessDenied();
        }
    }

    private Long resolveCallerPatientId() {
        UserAccount account = userAccountRepository.findById(SecurityUtils.getCurrentUserId())
                .orElseThrow(this::accessDenied);
        if (account.getPerson() == null || account.getPerson().getPersonId() == null) {
            throw accessDenied();
        }
        return account.getPerson().getPersonId();
    }

    private void requireOwnChronicRecord(Long recordId, Long patientId) {
        // A missing record answers like someone else's, so record ids cannot be probed.
        MedicalRecord record = medicalRecordRepository.findById(recordId)
                .filter(found -> patientId.equals(found.getPatientId()))
                .orElseThrow(this::accessDenied);
        if (!RECORD_TYPE_CHRONIC.equals(record.getMedicalRecordType())
                || !chronicUrticariaRecordRepository.existsById(recordId)) {
            throw new AppException(ErrorCode.RECORD_TYPE_MISMATCH, "record_id không phải hồ sơ bệnh án mạn tính");
        }
    }

    // The client only sees a specific message when one is passed explicitly.
    private AppException duplicateDay() {
        return new AppException(ErrorCode.AAS7_RECORD_ALREADY_EXISTS_TODAY,
                ErrorCode.AAS7_RECORD_ALREADY_EXISTS_TODAY.getMessage());
    }

    private AppException accessDenied() {
        return new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA.getMessage());
    }

    private void requireInRange(Integer... scores) {
        if (Stream.of(scores).anyMatch(score -> score != null && (score < 0 || score > MAX_ITEM_SCORE))) {
            throw new AppException(ErrorCode.AAS7_SCORE_OUT_OF_RANGE,
                    ErrorCode.AAS7_SCORE_OUT_OF_RANGE.getMessage());
        }
    }

    private void requireAllScores(Object... scores) {
        if (Stream.of(scores).anyMatch(Objects::isNull)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Ngày có phù mạch cần nhập đủ 4 điểm");
        }
    }

    private void requireNoScores(Object... scores) {
        if (Stream.of(scores).anyMatch(Objects::nonNull)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Ngày không phù mạch thì không được nhập điểm");
        }
    }

    private String normalizeOnset(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > ONSET_MAX_LENGTH) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "onset_at không được quá 50 ký tự");
        }
        return trimmed;
    }

    private boolean isDuplicateDay(Throwable throwable) {
        for (Throwable cause = throwable; cause != null; cause = cause.getCause()) {
            String message = cause.getMessage();
            if (message != null && message.toLowerCase(Locale.ROOT).contains(UNIQUE_PATIENT_DAY)) {
                return true;
            }
        }
        return false;
    }

    private static Short toShort(Integer value) {
        return value != null ? value.shortValue() : null;
    }

    private static Short merge(Integer requested, Short current) {
        return requested != null ? toShort(requested) : current;
    }

    private static Integer toInteger(Short value) {
        return value != null ? value.intValue() : null;
    }

    private AasScoreResponse toResponse(DailyAasLog entry) {
        return AasScoreResponse.builder()
                .aasId(entry.getDailyAasLogId())
                .recordId(entry.getChronicMedicalRecordId())
                .patientId(entry.getPatientId())
                .trackingDate(entry.getTrackingDate())
                .hasSwellingEpisode(entry.getHasAngioedemaEpisode())
                .onsetAt(entry.getOnsetAt())
                .discomfortLevel(toInteger(entry.getDiscomfortLevel()))
                .activityLimitation(toInteger(entry.getActivityLimitation()))
                .appearanceImpact(toInteger(entry.getAppearanceImpact()))
                .overallSeverity(toInteger(entry.getOverallSeverity()))
                .dailyAasScore(toInteger(entry.getDailyAasScore()))
                .updatedAt(entry.getUpdatedAt())
                .build();
    }

    private Aas7DailyScoreResponse toListItem(DailyAasLog entry) {
        return Aas7DailyScoreResponse.builder()
                .aas7ScoreId(entry.getDailyAasLogId())
                .patientId(entry.getPatientId())
                .chronicRecordId(entry.getChronicMedicalRecordId())
                .trackingDate(entry.getTrackingDate())
                .hasSwellingEpisode(entry.getHasAngioedemaEpisode())
                .onsetTime(entry.getOnsetAt())
                .discomfortLevel(toInteger(entry.getDiscomfortLevel()))
                .activityLimitation(toInteger(entry.getActivityLimitation()))
                .appearanceImpact(toInteger(entry.getAppearanceImpact()))
                .overallSeverity(toInteger(entry.getOverallSeverity()))
                .dailyAasScore(toInteger(entry.getDailyAasScore()))
                .updatedAt(entry.getUpdatedAt())
                .build();
    }
}
