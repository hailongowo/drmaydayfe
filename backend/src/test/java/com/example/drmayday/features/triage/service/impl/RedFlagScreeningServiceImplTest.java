package com.example.drmayday.features.triage.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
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
import com.example.drmayday.repository.PatientRepository;
import com.example.drmayday.repository.RedFlagScreeningRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RedFlagScreeningServiceImplTest {

    @Mock
    private RedFlagScreeningRepository redFlagScreeningRepository;

    @Mock
    private UserAccountRepository userAccountRepository;

    @Mock
    private PatientRepository patientRepository;

    private TriageProperties triageProperties;
    private RedFlagScreeningServiceImpl service;

    @BeforeEach
    void setUp() {
        triageProperties = new TriageProperties();
        service = new RedFlagScreeningServiceImpl(
                redFlagScreeningRepository,
                userAccountRepository,
                patientRepository,
                triageProperties
        );

        lenient().when(redFlagScreeningRepository.saveAndFlush(any(RedFlagScreening.class)))
                .thenAnswer(invocation -> {
                    RedFlagScreening entity = invocation.getArgument(0);
                    if (entity.getScreeningId() == null) {
                        entity.setScreeningId(100L);
                    }
                    boolean risk = Boolean.TRUE.equals(entity.getHasBreathingDifficultyOrWheezingOrThroatTightness())
                            || Boolean.TRUE.equals(entity.getHasDizzinessOrChestTightnessOrFainting())
                            || Boolean.TRUE.equals(entity.getHasLipTongueOrThroatSwelling())
                            || Boolean.TRUE.equals(entity.getHasAbdominalPainOrPersistentVomiting());
                    entity.setHasAnaphylaxisRisk(risk);
                    entity.setRoutingResult(risk ? "NGUY_CO_PHAN_VE" : "CHUYEN_BUOC_1");
                    return entity;
                });
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(Long accountId, Long personId, String role) {
        UserPrincipal principal = UserPrincipal.create(accountId, personId, "0900000001", role);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private void givenUserAccount(Long accountId, Long personId, boolean hasPatientProfile) {
        Person person = Person.builder().personId(personId).fullName("Patient").phoneNumber("0900000001").build();
        UserAccount account = UserAccount.builder().accountId(accountId).person(person).build();
        when(userAccountRepository.findById(accountId)).thenReturn(Optional.of(account));
        if (personId != null) {
            lenient().when(patientRepository.existsById(personId)).thenReturn(hasPatientProfile);
        }
    }

    private SubmitRedAlertRequest noRiskRequest(UUID sessionId) {
        return SubmitRedAlertRequest.builder()
                .applicationSessionId(sessionId != null ? sessionId.toString() : null)
                .hasBreathingDifficulty(false)
                .hasDizzinessOrChestTightness(false)
                .hasLipTongueOrThroatSwelling(false)
                .hasAbdominalPainOrPersistentVomiting(false)
                .build();
    }

    private SubmitRedAlertRequest riskRequest(UUID sessionId, boolean breathing, boolean dizziness,
                                              boolean swelling, boolean abdominal) {
        return SubmitRedAlertRequest.builder()
                .applicationSessionId(sessionId != null ? sessionId.toString() : null)
                .hasBreathingDifficulty(breathing)
                .hasDizzinessOrChestTightness(dizziness)
                .hasLipTongueOrThroatSwelling(swelling)
                .hasAbdominalPainOrPersistentVomiting(abdominal)
                .confirmedEmergencyCall(true)
                .emergencyCallButtonPressed(true)
                .emergencyPhoneNumber("115")
                .build();
    }

    private RedFlagScreening persistedScreening(UUID sessionId, Long patientId, boolean risk) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        return RedFlagScreening.builder()
                .screeningId(50L)
                .applicationSessionId(sessionId)
                .patientId(patientId)
                .questionnaireVersion("APP_GD1_V1")
                .hasBreathingDifficultyOrWheezingOrThroatTightness(risk)
                .hasDizzinessOrChestTightnessOrFainting(false)
                .hasLipTongueOrThroatSwelling(false)
                .hasAbdominalPainOrPersistentVomiting(false)
                .hasAnaphylaxisRisk(risk)
                .routingResult(risk ? "NGUY_CO_PHAN_VE" : "CHUYEN_BUOC_1")
                .confirmedEmergencyCall(risk ? false : null)
                .emergencyCallButtonPressed(false)
                .startedAt(now.minusMinutes(1))
                .completedAt(now)
                .updatedAt(now)
                .build();
    }

    @Nested
    @DisplayName("getRedAlertConfig")
    class GetRedAlertConfigTests {

        @Test
        @DisplayName("[Happy Path] Trả về cấu hình mặc định gồm 4 câu hỏi và số cấp cứu 115")
        void returnsDefaultConfigWithFourQuestions() {
            RedAlertConfigResponse config = service.getRedAlertConfig();

            assertEquals("APP_GD1_V1", config.getQuestionnaireVersion());
            assertEquals("115", config.getDefaultEmergencyPhone());
            assertNotNull(config.getEmergencyWarningMessage());
            assertEquals(4, config.getQuestions().size());
            assertEquals("has_breathing_difficulty", config.getQuestions().get(0).getFieldKey());
            assertEquals("has_dizziness_or_chest_tightness", config.getQuestions().get(1).getFieldKey());
            assertEquals("has_lip_tongue_or_throat_swelling", config.getQuestions().get(2).getFieldKey());
            assertEquals("has_abdominal_pain_or_persistent_vomiting", config.getQuestions().get(3).getFieldKey());
        }

        @Test
        @DisplayName("[Alternate Path] Tôn trọng cấu hình version và số hotline tùy chỉnh từ TriageProperties")
        void returnsCustomConfiguredVersionAndPhone() {
            triageProperties.setQuestionnaireVersion("APP_GD1_V2");
            triageProperties.setDefaultEmergencyPhone("1900-115");

            RedAlertConfigResponse config = service.getRedAlertConfig();

            assertEquals("APP_GD1_V2", config.getQuestionnaireVersion());
            assertEquals("1900-115", config.getDefaultEmergencyPhone());
        }
    }

    @Nested
    @DisplayName("submitRedAlert")
    class SubmitRedAlertTests {

        @Test
        @DisplayName("[Happy Path] Không có triệu chứng trả về CHUYEN_BUOC_1 và không đề xuất số cấp cứu")
        void noSymptoms_returnsMoveToStep1() {
            UUID sessionId = UUID.randomUUID();
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.empty());

            SubmitRedAlertResult result = service.submitRedAlert(noRiskRequest(sessionId));

            assertTrue(result.created());
            assertFalse(result.screening().getHasAnaphylaxisRisk());
            assertEquals("CHUYEN_BUOC_1", result.screening().getRoutingResult());
            assertNull(result.screening().getRecommendedEmergencyPhone());
            assertNull(result.screening().getConfirmedEmergencyCall());
            assertFalse(result.screening().getEmergencyCallButtonPressed());
            assertNull(result.screening().getPatientId());
        }

        @Test
        @DisplayName("[Happy Path] Mỗi dấu hiệu trong 4 dấu hiệu đều kích hoạt cảnh báo NGUY_CO_PHAN_VE")
        void eachIndividualSymptom_triggersAnaphylaxisRisk() {
            boolean[][] matrix = {
                    {true, false, false, false},
                    {false, true, false, false},
                    {false, false, true, false},
                    {false, false, false, true}
            };
            for (boolean[] flags : matrix) {
                UUID sessionId = UUID.randomUUID();
                when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.empty());

                SubmitRedAlertResult result = service.submitRedAlert(
                        riskRequest(sessionId, flags[0], flags[1], flags[2], flags[3]));

                assertTrue(result.created());
                assertTrue(result.screening().getHasAnaphylaxisRisk());
                assertEquals("NGUY_CO_PHAN_VE", result.screening().getRoutingResult());
                assertEquals("115", result.screening().getRecommendedEmergencyPhone());
                assertEquals("115", result.screening().getEmergencyPhoneNumber());
                assertNotNull(result.screening().getEmergencyCallPressedAt());
            }
        }

        @Test
        @DisplayName("[Happy Path] Có nguy cơ phản vệ và người dùng từ chối hoặc chưa nhấn nút gọi vẫn lưu hợp lệ")
        void riskWithConfirmedFalseOrConfirmedTrueWithoutPress_succeeds() {
            UUID session1 = UUID.randomUUID();
            when(redFlagScreeningRepository.findByApplicationSessionId(session1)).thenReturn(Optional.empty());
            SubmitRedAlertRequest declined = SubmitRedAlertRequest.builder()
                    .applicationSessionId(session1.toString())
                    .hasBreathingDifficulty(true)
                    .hasDizzinessOrChestTightness(false)
                    .hasLipTongueOrThroatSwelling(false)
                    .hasAbdominalPainOrPersistentVomiting(false)
                    .confirmedEmergencyCall(false)
                    .emergencyCallButtonPressed(false)
                    .build();
            SubmitRedAlertResult declinedResult = service.submitRedAlert(declined);
            assertFalse(declinedResult.screening().getConfirmedEmergencyCall());
            assertFalse(declinedResult.screening().getEmergencyCallButtonPressed());
            assertNull(declinedResult.screening().getEmergencyPhoneNumber());

            UUID session2 = UUID.randomUUID();
            when(redFlagScreeningRepository.findByApplicationSessionId(session2)).thenReturn(Optional.empty());
            SubmitRedAlertRequest confirmedNotPressed = SubmitRedAlertRequest.builder()
                    .applicationSessionId(session2.toString())
                    .hasBreathingDifficulty(true)
                    .hasDizzinessOrChestTightness(false)
                    .hasLipTongueOrThroatSwelling(false)
                    .hasAbdominalPainOrPersistentVomiting(false)
                    .confirmedEmergencyCall(true)
                    .emergencyCallButtonPressed(null)
                    .build();
            SubmitRedAlertResult confirmedResult = service.submitRedAlert(confirmedNotPressed);
            assertTrue(confirmedResult.screening().getConfirmedEmergencyCall());
            assertFalse(confirmedResult.screening().getEmergencyCallButtonPressed());
        }

        @Test
        @DisplayName("[Happy Path] Bệnh nhân đã đăng nhập tự động gắn patient_id từ JWT")
        void authenticatedPatient_autoAttachesPatientId() {
            UUID sessionId = UUID.randomUUID();
            authenticateAs(10L, 200L, "benh_nhan");
            givenUserAccount(10L, 200L, true);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.empty());

            SubmitRedAlertResult result = service.submitRedAlert(noRiskRequest(sessionId));

            assertEquals(200L, result.screening().getPatientId());
        }

        @Test
        @DisplayName("[Alternate Path] Thiếu application_session_id, version và mốc thời gian thì hệ thống tự sinh mặc định")
        void omittedSessionVersionAndTimestamps_generatesDefaults() {
            when(redFlagScreeningRepository.findByApplicationSessionId(any(UUID.class))).thenReturn(Optional.empty());
            OffsetDateTime futureStart = OffsetDateTime.now().plusMinutes(5);

            SubmitRedAlertRequest req = SubmitRedAlertRequest.builder()
                    .hasBreathingDifficulty(false)
                    .hasDizzinessOrChestTightness(false)
                    .hasLipTongueOrThroatSwelling(false)
                    .hasAbdominalPainOrPersistentVomiting(false)
                    .startedAt(futureStart)
                    .build();

            SubmitRedAlertResult result = service.submitRedAlert(req);

            assertNotNull(result.screening().getApplicationSessionId());
            assertEquals("APP_GD1_V1", result.screening().getQuestionnaireVersion());
            assertEquals(futureStart, result.screening().getStartedAt());
            assertEquals(futureStart, result.screening().getCompletedAt());
        }

        @Test
        @DisplayName("[Alternate Path] Gửi lại cùng application_session_id thực hiện cập nhật idempotent và trả về created=false")
        void retrySameSession_updatesIdempotently() {
            UUID sessionId = UUID.randomUUID();
            RedFlagScreening existing = persistedScreening(sessionId, null, false);
            authenticateAs(10L, 200L, "benh_nhan");
            givenUserAccount(10L, 200L, true);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.of(existing));

            SubmitRedAlertRequest retryReq = riskRequest(sessionId, true, false, false, false);
            retryReq.setCompletedAt(OffsetDateTime.now(ZoneOffset.UTC));

            SubmitRedAlertResult result = service.submitRedAlert(retryReq);

            assertFalse(result.created());
            assertEquals(200L, result.screening().getPatientId());
            assertTrue(result.screening().getHasAnaphylaxisRisk());
            assertEquals("NGUY_CO_PHAN_VE", result.screening().getRoutingResult());
            assertEquals(result.screening().getCompletedAt(), result.screening().getStartedAt());
        }

        @Test
        @DisplayName("[Alternate Path] Token bác sĩ vẫn submit public được và để patient_id là null")
        void nonPatientToken_leavesPatientIdNull() {
            UUID sessionId = UUID.randomUUID();
            authenticateAs(3L, 30L, "bac_si");
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.empty());

            SubmitRedAlertResult result = service.submitRedAlert(noRiskRequest(sessionId));

            assertNull(result.screening().getPatientId());
        }

        @Test
        @DisplayName("[Unhappy Path] Body null hoặc thiếu bất kỳ cờ triệu chứng nào trả về lỗi 2001")
        void nullBodyOrMissingSymptom_throwsMissingRequiredParameter() {
            AppException nullEx = assertThrows(AppException.class, () -> service.submitRedAlert(null));
            assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER, nullEx.getErrorCode());

            SubmitRedAlertRequest[] invalidRequests = {
                    SubmitRedAlertRequest.builder().hasDizzinessOrChestTightness(false).hasLipTongueOrThroatSwelling(false).hasAbdominalPainOrPersistentVomiting(false).build(),
                    SubmitRedAlertRequest.builder().hasBreathingDifficulty(false).hasLipTongueOrThroatSwelling(false).hasAbdominalPainOrPersistentVomiting(false).build(),
                    SubmitRedAlertRequest.builder().hasBreathingDifficulty(false).hasDizzinessOrChestTightness(false).hasAbdominalPainOrPersistentVomiting(false).build(),
                    SubmitRedAlertRequest.builder().hasBreathingDifficulty(false).hasDizzinessOrChestTightness(false).hasLipTongueOrThroatSwelling(false).build()
            };
            for (SubmitRedAlertRequest req : invalidRequests) {
                AppException ex = assertThrows(AppException.class, () -> service.submitRedAlert(req));
                assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER, ex.getErrorCode());
            }
            verifyNoInteractions(redFlagScreeningRepository);
        }

        @Test
        @DisplayName("[Unhappy Path] UUID, phiên bản hoặc khoảng thời gian không hợp lệ trả về lỗi 2003")
        void invalidSessionVersionOrTimestampOrder_throwsInvalidParameterValue() {
            SubmitRedAlertRequest badUuid = noRiskRequest(null);
            badUuid.setApplicationSessionId("not-a-uuid");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(badUuid)).getErrorCode());

            SubmitRedAlertRequest blankVersion = noRiskRequest(UUID.randomUUID());
            blankVersion.setQuestionnaireVersion("   ");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(blankVersion)).getErrorCode());

            SubmitRedAlertRequest longVersion = noRiskRequest(UUID.randomUUID());
            longVersion.setQuestionnaireVersion("V".repeat(31));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(longVersion)).getErrorCode());

            OffsetDateTime now = OffsetDateTime.now();
            SubmitRedAlertRequest badTimestamps = noRiskRequest(UUID.randomUUID());
            badTimestamps.setStartedAt(now);
            badTimestamps.setCompletedAt(now.minusSeconds(10));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(badTimestamps)).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Vi phạm ràng buộc gọi cấp cứu theo nguy cơ phản vệ trả về 2001/2003")
        void emergencyCallConstraintViolations_throwExpectedErrors() {
            SubmitRedAlertRequest riskMissingConfirm = SubmitRedAlertRequest.builder()
                    .applicationSessionId(UUID.randomUUID().toString())
                    .hasBreathingDifficulty(true)
                    .hasDizzinessOrChestTightness(false)
                    .hasLipTongueOrThroatSwelling(false)
                    .hasAbdominalPainOrPersistentVomiting(false)
                    .build();
            assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    assertThrows(AppException.class, () -> service.submitRedAlert(riskMissingConfirm)).getErrorCode());

            SubmitRedAlertRequest noRiskWithConfirm = noRiskRequest(UUID.randomUUID());
            noRiskWithConfirm.setConfirmedEmergencyCall(false);
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(noRiskWithConfirm)).getErrorCode());

            SubmitRedAlertRequest noRiskWithPress = noRiskRequest(UUID.randomUUID());
            noRiskWithPress.setEmergencyCallButtonPressed(true);
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(noRiskWithPress)).getErrorCode());

            SubmitRedAlertRequest pressedWithoutConfirm = riskRequest(UUID.randomUUID(), true, false, false, false);
            pressedWithoutConfirm.setConfirmedEmergencyCall(false);
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(pressedWithoutConfirm)).getErrorCode());

            SubmitRedAlertRequest pressedMissingPhone = riskRequest(UUID.randomUUID(), true, false, false, false);
            pressedMissingPhone.setEmergencyPhoneNumber(null);
            assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    assertThrows(AppException.class, () -> service.submitRedAlert(pressedMissingPhone)).getErrorCode());

            SubmitRedAlertRequest pressedBadPhone = riskRequest(UUID.randomUUID(), true, false, false, false);
            pressedBadPhone.setEmergencyPhoneNumber("abc@115");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(pressedBadPhone)).getErrorCode());

            SubmitRedAlertRequest notPressedWithPhone = riskRequest(UUID.randomUUID(), true, false, false, false);
            notPressedWithPhone.setEmergencyCallButtonPressed(false);
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.submitRedAlert(notPressedWithPhone)).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Retry trên phiên đã gắn bệnh nhân khác hoặc từ anonymous bị từ chối")
        void retryOnOwnedSessionByAnotherOrAnonymous_throwsForbiddenOrConflict() {
            UUID sessionId = UUID.randomUUID();
            RedFlagScreening existing = persistedScreening(sessionId, 200L, false);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.of(existing));

            assertEquals(ErrorCode.RED_ALERT_ALREADY_ATTACHED,
                    assertThrows(AppException.class, () -> service.submitRedAlert(noRiskRequest(sessionId))).getErrorCode());

            authenticateAs(11L, 201L, "benh_nhan");
            givenUserAccount(11L, 201L, true);
            assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                    assertThrows(AppException.class, () -> service.submitRedAlert(noRiskRequest(sessionId))).getErrorCode());

            authenticateAs(3L, 30L, "bac_si");
            assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                    assertThrows(AppException.class, () -> service.submitRedAlert(noRiskRequest(sessionId))).getErrorCode());
        }
    }

    @Nested
    @DisplayName("updateEmergencyCall")
    class UpdateEmergencyCallTests {

        @Test
        @DisplayName("[Happy Path] Cập nhật từ từ chối sang xác nhận và bấm nút gọi 115 thành công")
        void highRiskSession_updatesPressedCallWithDefaultTimestamp() {
            UUID sessionId = UUID.randomUUID();
            RedFlagScreening existing = persistedScreening(sessionId, null, true);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.of(existing));

            UpdateEmergencyCallRequest req = UpdateEmergencyCallRequest.builder()
                    .confirmedEmergencyCall(true)
                    .emergencyCallButtonPressed(true)
                    .emergencyPhoneNumber(" 115 ")
                    .build();

            RedAlertScreeningResponse response = service.updateEmergencyCall(sessionId.toString(), req);

            assertTrue(response.getConfirmedEmergencyCall());
            assertTrue(response.getEmergencyCallButtonPressed());
            assertEquals("115", response.getEmergencyPhoneNumber());
            assertNotNull(response.getEmergencyCallPressedAt());
        }

        @Test
        @DisplayName("[Alternate Path] Cập nhật nút gọi về false sẽ xóa số điện thoại và thời điểm nhấn nút")
        void buttonPressedFalse_clearsPhoneAndTimestamp() {
            UUID sessionId = UUID.randomUUID();
            RedFlagScreening existing = persistedScreening(sessionId, null, true);
            existing.setConfirmedEmergencyCall(true);
            existing.setEmergencyCallButtonPressed(true);
            existing.setEmergencyPhoneNumber("115");
            existing.setEmergencyCallPressedAt(OffsetDateTime.now());
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.of(existing));

            UpdateEmergencyCallRequest req = UpdateEmergencyCallRequest.builder()
                    .confirmedEmergencyCall(true)
                    .emergencyCallButtonPressed(false)
                    .build();

            RedAlertScreeningResponse response = service.updateEmergencyCall(sessionId.toString(), req);

            assertTrue(response.getConfirmedEmergencyCall());
            assertFalse(response.getEmergencyCallButtonPressed());
            assertNull(response.getEmergencyPhoneNumber());
            assertNull(response.getEmergencyCallPressedAt());
        }

        @Test
        @DisplayName("[Unhappy Path] Thiếu trường bắt buộc, UUID sai, hoặc phiên không tồn tại / không có nguy cơ phản vệ")
        void invalidInputsOrNonRiskSession_throwExpectedErrors() {
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class,
                            () -> service.updateEmergencyCall("bad-uuid", new UpdateEmergencyCallRequest())).getErrorCode());

            String validUuid = UUID.randomUUID().toString();
            assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    assertThrows(AppException.class,
                            () -> service.updateEmergencyCall(validUuid, null)).getErrorCode());

            assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    assertThrows(AppException.class,
                            () -> service.updateEmergencyCall(validUuid, UpdateEmergencyCallRequest.builder()
                                    .emergencyCallButtonPressed(false).build())).getErrorCode());

            assertEquals(ErrorCode.MISSING_REQUIRED_PARAMETER,
                    assertThrows(AppException.class,
                            () -> service.updateEmergencyCall(validUuid, UpdateEmergencyCallRequest.builder()
                                    .confirmedEmergencyCall(true).build())).getErrorCode());

            when(redFlagScreeningRepository.findByApplicationSessionId(UUID.fromString(validUuid)))
                    .thenReturn(Optional.empty());
            assertEquals(ErrorCode.RED_ALERT_SCREENING_NOT_FOUND,
                    assertThrows(AppException.class,
                            () -> service.updateEmergencyCall(validUuid, UpdateEmergencyCallRequest.builder()
                                    .confirmedEmergencyCall(true).emergencyCallButtonPressed(true)
                                    .emergencyPhoneNumber("115").build())).getErrorCode());

            UUID nonRiskUuid = UUID.randomUUID();
            when(redFlagScreeningRepository.findByApplicationSessionId(nonRiskUuid))
                    .thenReturn(Optional.of(persistedScreening(nonRiskUuid, null, false)));
            assertEquals(ErrorCode.RED_ALERT_NO_ANAPHYLAXIS_RISK,
                    assertThrows(AppException.class,
                            () -> service.updateEmergencyCall(nonRiskUuid.toString(), UpdateEmergencyCallRequest.builder()
                                    .confirmedEmergencyCall(true).emergencyCallButtonPressed(true)
                                    .emergencyPhoneNumber("115").build())).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Bệnh nhân khác đang đăng nhập không được cập nhật cuộc gọi của người khác")
        void differentAuthenticatedPatient_throwsCannotAccessAnotherUserData() {
            UUID sessionId = UUID.randomUUID();
            RedFlagScreening existing = persistedScreening(sessionId, 200L, true);
            authenticateAs(11L, 201L, "benh_nhan");
            givenUserAccount(11L, 201L, true);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.of(existing));

            AppException ex = assertThrows(AppException.class, () -> service.updateEmergencyCall(
                    sessionId.toString(),
                    UpdateEmergencyCallRequest.builder()
                            .confirmedEmergencyCall(true)
                            .emergencyCallButtonPressed(true)
                            .emergencyPhoneNumber("115")
                            .build()));
            assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA, ex.getErrorCode());
        }
    }

    @Nested
    @DisplayName("attachPatient")
    class AttachPatientTests {

        @Test
        @DisplayName("[Happy Path] Gắn bệnh nhân hiện tại vào phiên sàng lọc ẩn danh")
        void anonymousSession_attachesPatientId() {
            UUID sessionId = UUID.randomUUID();
            RedFlagScreening existing = persistedScreening(sessionId, null, false);
            authenticateAs(10L, 200L, "benh_nhan");
            givenUserAccount(10L, 200L, true);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.of(existing));

            RedAlertScreeningResponse response = service.attachPatient(sessionId.toString());

            assertEquals(200L, response.getPatientId());
            ArgumentCaptor<RedFlagScreening> captor = ArgumentCaptor.forClass(RedFlagScreening.class);
            verify(redFlagScreeningRepository).saveAndFlush(captor.capture());
            assertEquals(200L, captor.getValue().getPatientId());
        }

        @Test
        @DisplayName("[Alternate Path] Gắn lại cho cùng bệnh nhân sở hữu trả về idempotent")
        void alreadyAttachedToSamePatient_returnsExistingRecord() {
            UUID sessionId = UUID.randomUUID();
            RedFlagScreening existing = persistedScreening(sessionId, 200L, false);
            authenticateAs(10L, 200L, "benh_nhan");
            givenUserAccount(10L, 200L, true);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.of(existing));

            RedAlertScreeningResponse response = service.attachPatient(sessionId.toString());

            assertEquals(200L, response.getPatientId());
        }

        @Test
        @DisplayName("[Exception Path] Báo lỗi khi thiếu tài khoản, thiếu hồ sơ bệnh nhân, thiếu phiên hoặc đã gắn người khác")
        void errorCases_throwExpectedErrorCodes() {
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.attachPatient("invalid-uuid")).getErrorCode());

            UUID sessionId = UUID.randomUUID();
            authenticateAs(10L, 200L, "benh_nhan");
            when(userAccountRepository.findById(10L)).thenReturn(Optional.empty());
            assertEquals(ErrorCode.USER_ACCOUNT_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.attachPatient(sessionId.toString())).getErrorCode());

            givenUserAccount(10L, 200L, false);
            assertEquals(ErrorCode.PATIENT_PROFILE_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.attachPatient(sessionId.toString())).getErrorCode());

            givenUserAccount(10L, 200L, true);
            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId)).thenReturn(Optional.empty());
            assertEquals(ErrorCode.RED_ALERT_SCREENING_NOT_FOUND,
                    assertThrows(AppException.class, () -> service.attachPatient(sessionId.toString())).getErrorCode());

            when(redFlagScreeningRepository.findByApplicationSessionId(sessionId))
                    .thenReturn(Optional.of(persistedScreening(sessionId, 999L, false)));
            assertEquals(ErrorCode.RED_ALERT_ALREADY_ATTACHED,
                    assertThrows(AppException.class, () -> service.attachPatient(sessionId.toString())).getErrorCode());
        }
    }

    @Nested
    @DisplayName("listRedAlerts")
    class ListRedAlertsTests {

        @Test
        @DisplayName("[Happy Path] Bệnh nhân xem danh sách của mình; bác sĩ/admin lọc theo patient_id và nguy cơ")
        void roleScopedListing_succeeds() {
            UUID session1 = UUID.randomUUID();
            RedFlagScreening item = persistedScreening(session1, 200L, true);

            authenticateAs(10L, 200L, "benh_nhan");
            givenUserAccount(10L, 200L, true);
            when(redFlagScreeningRepository.searchScreenings(200L, true)).thenReturn(List.of(item));

            List<RedAlertScreeningResponse> patientList = service.listRedAlerts("200", true);
            assertEquals(1, patientList.size());
            assertEquals("115", patientList.get(0).getRecommendedEmergencyPhone());

            authenticateAs(3L, 30L, "bac_si");
            when(redFlagScreeningRepository.searchScreenings(null, false))
                    .thenReturn(List.of(persistedScreening(UUID.randomUUID(), null, false)));
            List<RedAlertScreeningResponse> doctorList = service.listRedAlerts(null, false);
            assertEquals(1, doctorList.size());
            assertNull(doctorList.get(0).getRecommendedEmergencyPhone());
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân xem patient_id của người khác hoặc truyền patient_id sai định dạng")
        void patientCrossAccessOrInvalidFilter_throwsExpectedErrors() {
            authenticateAs(10L, 200L, "benh_nhan");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.listRedAlerts("abc", null)).getErrorCode());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    assertThrows(AppException.class, () -> service.listRedAlerts("0", null)).getErrorCode());

            givenUserAccount(10L, 200L, true);
            assertEquals(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA,
                    assertThrows(AppException.class, () -> service.listRedAlerts("201", null)).getErrorCode());
        }
    }
}
