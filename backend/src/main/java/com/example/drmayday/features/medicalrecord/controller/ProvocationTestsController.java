package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.ClinicalAccess;
import com.example.drmayday.entity.ProvocationTestResult;
import com.example.drmayday.entity.ProvocationTestSession;
import com.example.drmayday.entity.ProvocationTestType;
import com.example.drmayday.repository.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Transactional
public class ProvocationTestsController {
    private static final String TYPES = "/provocation-test-types";
    private static final String SESSIONS = "/provocation-tests";
    private static final String CATALOG_READ = "hasAnyRole('ADMIN','BAC_SI')";
    private static final String CATALOG_WRITE = "hasRole('ADMIN')";
    private static final String SESSION_ACCESS = "hasRole('BAC_SI')";
    private static final Map<Long, String> UNITS = Map.of(
            1L, "diem", 2L, "phut", 3L, "degC", 4L, "degC", 5L, "phut", 6L, "kg", 7L, "nm", 8L, "phut");

    private final ProvocationTestTypeRepository types;
    private final ProvocationTestSessionRepository sessions;
    private final ProvocationTestResultRepository results;
    private final MedicalVisitRepository visits;
    private final MedicalRecordRepository records;
    private final ClinicalAccess access;

    @GetMapping(TYPES)
    @PreAuthorize(CATALOG_READ)
    public BaseResponse<List<TypeView>> types() {
        return ok(types.findAll(Sort.by("provocationTestId")).stream().map(TypeView::from).toList());
    }

    @GetMapping(TYPES + "/{id}")
    @PreAuthorize(CATALOG_READ)
    public BaseResponse<TypeView> type(@PathVariable Long id) {
        return ok(TypeView.from(requireType(id)));
    }

    @PostMapping(TYPES)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(CATALOG_WRITE)
    public BaseResponse<TypeView> createType(@Valid @RequestBody TypeInput body) {
        return BaseResponse.created("OK", saveType(new ProvocationTestType(), body));
    }

    @PutMapping(TYPES + "/{id}")
    @PreAuthorize(CATALOG_WRITE)
    public BaseResponse<TypeView> updateType(@PathVariable Long id, @Valid @RequestBody TypeInput body) {
        return ok(saveType(requireType(id), body));
    }

    @DeleteMapping(TYPES + "/{id}")
    @PreAuthorize(CATALOG_WRITE)
    public BaseResponse<Map<String, Object>> deleteType(@PathVariable Long id) {
        try {
            types.delete(requireType(id));
            types.flush();
        } catch (DataIntegrityViolationException exception) {
            throw new AppException(ErrorCode.CLINICAL_CATALOG_CONFLICT);
        }
        return ok(Map.of());
    }

    @GetMapping(SESSIONS)
    @PreAuthorize(SESSION_ACCESS)
    public BaseResponse<List<SessionView>> sessions(@RequestParam Long phien_kham_id) {
        requireExam(phien_kham_id);
        return ok(sessions.findByMedicalVisitId(phien_kham_id).stream().map(this::view).toList());
    }

    @GetMapping(SESSIONS + "/{id}")
    @PreAuthorize(SESSION_ACCESS)
    public BaseResponse<SessionView> session(@PathVariable Long id) {
        return ok(view(requireSession(id)));
    }

    @PostMapping(SESSIONS)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(SESSION_ACCESS)
    public BaseResponse<SessionView> createSession(@Valid @RequestBody SessionInput body) {
        Long examId = Long.valueOf(body.phien_kham_id());
        requireExam(examId);
        if (sessions.findByMedicalVisitId(examId).isPresent()) {
            throw new AppException(ErrorCode.PROVOCATION_SESSION_EXISTS);
        }
        var session = new ProvocationTestSession();
        session.setMedicalVisitId(examId);
        return BaseResponse.created("OK", saveSession(session, body));
    }

    @PutMapping(SESSIONS + "/{id}")
    @PreAuthorize(SESSION_ACCESS)
    public BaseResponse<SessionView> updateSession(@PathVariable Long id, @Valid @RequestBody SessionInput body) {
        var session = requireSession(id);
        if (!session.getMedicalVisitId().toString().equals(body.phien_kham_id())) throw invalid();
        return ok(saveSession(session, body));
    }

    @DeleteMapping(SESSIONS + "/{id}")
    @PreAuthorize(SESSION_ACCESS)
    public BaseResponse<Map<String, Object>> deleteSession(@PathVariable Long id) {
        var session = requireSession(id);
        clearResults(id);
        sessions.delete(session);
        return ok(Map.of());
    }

    private TypeView saveType(ProvocationTestType type, TypeInput body) {
        type.setTestName(body.ten_nghiem_phap().trim());
        type.setImplementationMethod(body.phuong_phap_thuc_hien());
        type.setStandardDuration(body.thoi_gian_chuan());
        var now = OffsetDateTime.now();
        if (type.getCreatedAt() == null) type.setCreatedAt(now);
        type.setUpdatedAt(now);
        try {
            return TypeView.from(types.saveAndFlush(type));
        } catch (DataIntegrityViolationException exception) {
            throw new AppException(ErrorCode.CLINICAL_CATALOG_CONFLICT);
        }
    }

    private SessionView saveSession(ProvocationTestSession session, SessionInput body) {
        if ((!body.ngung_khang_histamine() && body.thoi_gian_ngung_histamine() != null) ||
                (!body.ngung_corticoid() && body.thoi_gian_ngung_corticoid() != null)) throw invalid();
        session.setStoppedAntihistamines(body.ngung_khang_histamine());
        session.setStoppedCorticosteroids(body.ngung_corticoid());
        session.setHistamineDiscontinuationDays(body.thoi_gian_ngung_histamine());
        session.setCorticosteroidDiscontinuationDays(body.thoi_gian_ngung_corticoid());
        session.setUpdatedAt(OffsetDateTime.now());
        sessions.saveAndFlush(session);
        Long id = session.getProvocationTestSessionId();
        var replacements = body.results().stream().map(row -> result(id, row)).toList();
        clearResults(id);
        results.saveAllAndFlush(replacements);
        return view(session);
    }

    private ProvocationTestResult result(Long id, Result input) {
        Long typeId = input.loai_nghiem_phap();
        boolean other = requireType(typeId).isOtherCause();
        boolean numeric = input.nguong_gia_tri_so() != null;
        boolean text = input.nguong_gia_tri_chu() != null;
        String unit = UNITS.get(typeId);
        if (other != (input.can_nguyen_khac_ten() != null) ||
                other && input.can_nguyen_khac_ten().isBlank() ||
                numeric && (text || unit == null || typeId == 7 ||
                        (!"degC".equals(unit) && input.nguong_gia_tri_so().signum() < 0)) ||
                text && (typeId != 7 || input.nguong_gia_tri_chu().isBlank()) ||
                !java.util.Objects.equals(numeric || text ? unit : null, input.don_vi_do())) throw invalid();
        return ProvocationTestResult.builder().provocationTestSessionId(id).provocationTestTypeId(typeId)
                .otherCause(other).testResult(input.ket_qua()).numericThreshold(input.nguong_gia_tri_so())
                .textThreshold(input.nguong_gia_tri_chu()).measurementUnit(input.don_vi_do())
                .itchNrsScore(input.diem_ngua_nrs()).painNrsScore(input.diem_dau_nrs())
                .burningNrsScore(input.diem_bong_rat_nrs()).otherCauseName(input.can_nguyen_khac_ten()).build();
    }

    private void clearResults(Long id) {
        results.deleteAll(results.findByProvocationTestSessionIdOrderByProvocationTestResultId(id));
        results.flush();
    }

    private void requireExam(Long id) {
        var exam = visits.findForUpdate(id).orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
        if (!"MAN".equals(exam.getMedicalRecordType())) throw new AppException(ErrorCode.RECORD_TYPE_MISMATCH);
        var record = records.findById(exam.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND));
        access.requireExam(exam, record, true);
    }

    private ProvocationTestSession requireSession(Long id) {
        var session = sessions.findById(id).orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND));
        requireExam(session.getMedicalVisitId());
        return session;
    }

    private ProvocationTestType requireType(Long id) {
        return types.findById(id).orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND));
    }

    private SessionView view(ProvocationTestSession session) {
        Long id = session.getProvocationTestSessionId();
        return new SessionView(id, session.getMedicalVisitId().toString(),
                Boolean.TRUE.equals(session.getStoppedAntihistamines()), Boolean.TRUE.equals(session.getStoppedCorticosteroids()),
                session.getHistamineDiscontinuationDays(), session.getCorticosteroidDiscontinuationDays(),
                results.findByProvocationTestSessionIdOrderByProvocationTestResultId(id).stream().map(Result::from).toList());
    }

    private static <T> BaseResponse<T> ok(T data) { return BaseResponse.success("OK", data); }
    private static AppException invalid() { return new AppException(ErrorCode.INVALID_PARAMETER_VALUE); }

    public record TypeInput(@NotBlank @Size(max = 150) String ten_nghiem_phap, String phuong_phap_thuc_hien,
                            @NotNull @PositiveOrZero @Digits(integer = 8, fraction = 0) BigDecimal thoi_gian_chuan) {}
    public record TypeView(Long ma_nghiem_phap, String ten_nghiem_phap, String phuong_phap_thuc_hien, BigDecimal thoi_gian_chuan) {
        static TypeView from(ProvocationTestType type) {
            return new TypeView(type.getProvocationTestId(), type.getTestName(), type.getImplementationMethod(),
                    type.getStandardDuration());
        }
    }
    public record SessionInput(@NotBlank @Pattern(regexp = "[1-9][0-9]{0,17}") String phien_kham_id,
                               @NotNull Boolean ngung_khang_histamine, @NotNull Boolean ngung_corticoid,
                               @PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal thoi_gian_ngung_histamine,
                               @PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal thoi_gian_ngung_corticoid,
                               @NotNull @Size(max = 100) List<@NotNull @Valid Result> results) {}
    public record SessionView(Long ma_phien_nghiem_phap, String phien_kham_id,
                              boolean ngung_khang_histamine, boolean ngung_corticoid,
                              BigDecimal thoi_gian_ngung_histamine, BigDecimal thoi_gian_ngung_corticoid,
                              List<Result> results) {}
    public record Result(@NotNull @Positive Long loai_nghiem_phap,
                         @NotNull @Pattern(regexp = "Am tinh|Duong tinh") String ket_qua,
                         @NotNull @Min(0) @Max(10) Short diem_ngua_nrs, @NotNull @Min(0) @Max(10) Short diem_dau_nrs,
                         @NotNull @Min(0) @Max(10) Short diem_bong_rat_nrs,
                         @Digits(integer = 8, fraction = 4) BigDecimal nguong_gia_tri_so, String nguong_gia_tri_chu,
                         String don_vi_do, String can_nguyen_khac_ten) {
        static Result from(ProvocationTestResult row) {
            return new Result(row.getProvocationTestTypeId(), row.getTestResult(), row.getItchNrsScore(), row.getPainNrsScore(),
                    row.getBurningNrsScore(), row.getNumericThreshold(), row.getTextThreshold(), row.getMeasurementUnit(),
                    row.getOtherCauseName());
        }
    }
}
