package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.ClinicalAccess;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.sql.Types;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Transactional
public class DailyScoresController {
    private static final String PATIENT = "hasRole('BENH_NHAN')";
    private static final String MANAGE_CYCLE = "hasAnyRole('BENH_NHAN','ADMIN')";
    private static final String READ = "hasAnyRole('BENH_NHAN','BAC_SI','ADMIN')";
    private static final String TRACKING = "DANG_THEO_DOI";
    private static final String FINISHED = "HOAN_THANH";
    private static final String CANCELLED = "HUY";
    private static final ZoneId DAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final List<String> AAS_SCORES = List.of("muc_kho_chiu", "han_che_hoat_dong",
            "anh_huong_ngoai_hinh", "do_nang_tong_the");

    private final JdbcClient db;
    private final ObjectMapper json;
    private final UserAccountRepository accounts;
    private final MedicalRecordRepository records;
    private final ClinicalAccess access;

    @GetMapping("/uas7-scores/eligibility")
    @PreAuthorize(PATIENT)
    public BaseResponse<Eligibility> eligibility() {
        Long patient = patient();
        LocalDate today = today();
        Long record = activeRecord(patient);
        Cycle cycle = record == null ? null : activeCycle(patient, record, today);
        String score = cycle == null ? null : db.sql("""
                SELECT ma_nhat_ky_uas::text FROM public.nhatkyuashangngay
                WHERE ma_chu_ky = ? AND ngay_cham_diem = ?
                """).params(cycle.id(), today).query(String.class).optional().orElse(null);
        return ok(new Eligibility(record != null, str(record), cycle == null ? null : str(cycle.id()),
                cycle == null ? null : day(today, cycle.start()), score != null, score));
    }

    @PostMapping("/uas7-scores")
    @PreAuthorize(PATIENT)
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> score(@Valid @RequestBody ScoreInput input) {
        Long patient = patient();
        lockPatient(patient);
        Long record = activeRecord(patient);
        if (record == null) throw error(ErrorCode.UAS7_NO_ACTIVE_RECORD);
        if (!record.equals(input.record_id())) throw forbidden();
        if (input.hss_score() < 0 || input.hss_score() > 3 || input.iss_score() < 0 || input.iss_score() > 3) {
            throw error(ErrorCode.UAS7_SCORE_OUT_OF_RANGE);
        }
        LocalDate date = validDate(input.date());
        Cycle cycle = activeCycle(patient, record, date);
        if (cycle == null || cycle.end().isBefore(today())) throw invalid();
        Long id = db.sql("""
                INSERT INTO public.nhatkyuashangngay
                    (ma_chu_ky, ma_ho_so_man, ma_benh_nhan, ngay_cham_diem, ngay_thu_may_trong_chu_ky,
                     diem_san_phu_hss, diem_ngua_iss, trang_thai_dung_thuoc, trang_thai_ngay)
                VALUES (:cycle, :record, :patient, :day, :cycle_day, :hss, :iss, :medication, 'HOP_LE')
                ON CONFLICT (ma_chu_ky, ngay_cham_diem) DO NOTHING RETURNING ma_nhat_ky_uas
                """).param("cycle", cycle.id()).param("record", record).param("patient", patient).param("day", date)
                .param("cycle_day", day(date, cycle.start())).param("hss", input.hss_score()).param("iss", input.iss_score())
                .param("medication", input.trang_thai_dung_thuoc()).query(Long.class).optional()
                .orElseThrow(() -> error(ErrorCode.UAS7_RECORD_ALREADY_EXISTS_TODAY));
        return BaseResponse.created("OK", logs(patient, record, cycle.id(), date, date).stream()
                .filter(row -> id.toString().equals(row.path("uas7_id").asString())).findFirst().orElseThrow());
    }

    @GetMapping("/uas7-scores/patient/{patient}")
    @PreAuthorize(READ)
    public BaseResponse<List<JsonNode>> history(@PathVariable Long patient,
                                                @RequestParam(required = false) Long record_id,
                                                @RequestParam(required = false) Long cycle_id,
                                                @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from_date,
                                                @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to_date) {
        Long record = scope(patient, record_id);
        if (from_date != null && to_date != null && from_date.isAfter(to_date)) throw invalid();
        return ok(logs(patient, record, cycle_id, from_date, to_date));
    }

    @PostMapping("/patients/{patient}/uas7-cycles")
    @PreAuthorize(MANAGE_CYCLE)
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<ObjectNode> start(@PathVariable Long patient, @Valid @RequestBody StartInput input) {
        scope(patient, null);
        lockPatient(patient);
        Long record = activeRecord(patient);
        if (record == null) throw error(ErrorCode.UAS7_NO_ACTIVE_RECORD);
        LocalDate start = input.ngay_bat_dau();
        LocalDate end = start.plusDays(6);
        if (db.sql("""
                SELECT EXISTS(SELECT 1 FROM public.chukytheodoiuas7 WHERE ma_benh_nhan = ?
                    AND trang_thai_chu_ky = 'DANG_THEO_DOI' AND ngay_bat_dau <= ? AND ngay_ket_thuc >= ?)
                """).params(patient, end, start).query(Boolean.class).single()) throw error(ErrorCode.UAS7_CYCLES_OVERLAP);
        Long id = db.sql("""
                INSERT INTO public.chukytheodoiuas7 (ma_benh_nhan, ma_ho_so_man, ngay_bat_dau, ngay_ket_thuc)
                VALUES (?, ?, ?, ?) RETURNING ma_chu_ky
                """).params(patient, record, start, end).query(Long.class).single();
        return BaseResponse.created("OK", cycleView(cycle(id), record));
    }

    @GetMapping("/patients/{patient}/uas7-cycles")
    @PreAuthorize(READ)
    public BaseResponse<List<ObjectNode>> cycles(@PathVariable Long patient, @RequestParam(required = false) Long record_id) {
        Long record = scope(patient, record_id);
        return ok(db.sql("""
                SELECT c.ma_chu_ky FROM public.chukytheodoiuas7 c WHERE c.ma_benh_nhan = :patient
                  AND (:record IS NULL OR c.ma_ho_so_man = :record OR c.ma_ho_so_man IS NULL
                       AND EXISTS (SELECT 1 FROM public.nhatkyuashangngay u
                                   WHERE u.ma_chu_ky = c.ma_chu_ky AND u.ma_ho_so_man = :record))
                ORDER BY c.ngay_bat_dau DESC, c.ma_chu_ky DESC
                """).param("patient", patient).param("record", record, Types.BIGINT).query(Long.class).list()
                .stream().map(this::cycle).map(cycle -> cycleView(cycle, record)).toList());
    }

    @GetMapping("/uas7-cycles/{id}")
    @PreAuthorize(READ)
    public BaseResponse<ObjectNode> detail(@PathVariable Long id, @RequestParam(required = false) Long record_id) {
        Cycle cycle = cycle(id);
        Long record = scope(cycle.patient(), record_id);
        requireCycleRecord(cycle, record);
        ObjectNode view = cycleView(cycle, record);
        var logs = view.putArray("logs");
        logs(cycle.patient(), record, cycle.id(), null, null).forEach(logs::add);
        return ok(view);
    }

    @PutMapping("/uas7-cycles/{id}")
    @PreAuthorize(MANAGE_CYCLE)
    public BaseResponse<ObjectNode> status(@PathVariable Long id, @Valid @RequestBody StatusInput input) {
        Cycle cycle = cycle(id);
        scope(cycle.patient(), null);
        lockPatient(cycle.patient());
        Cycle current = cycle(id);
        String next = input.trang_thai_chu_ky();
        if (!TRACKING.equals(current.status()) || !FINISHED.equals(next) && !CANCELLED.equals(next)
                || FINISHED.equals(next) && !today().isAfter(current.end()) && validDays(current, null) != 7) {
            throw error(ErrorCode.UAS7_INVALID_TRANSITION);
        }
        db.sql("""
                UPDATE public.chukytheodoiuas7 SET trang_thai_chu_ky = ?, thoi_diem_cap_nhat = CURRENT_TIMESTAMP
                WHERE ma_chu_ky = ?
                """).params(next, id).update();
        return ok(cycleView(cycle(id), null));
    }

    @GetMapping("/aas7-scores/patient/{patient}")
    @PreAuthorize(READ)
    public BaseResponse<List<JsonNode>> aasHistory(@PathVariable Long patient, @RequestParam(required = false) Long record_id) {
        Long record = scope(patient, record_id);
        return ok(db.sql(AAS_VIEW + """
                 WHERE ma_benh_nhan = :patient AND (:record IS NULL OR ma_ho_so_man = :record)
                 ORDER BY ngay_theo_doi DESC
                """).param("patient", patient).param("record", record, Types.BIGINT).query(String.class).list()
                .stream().map(json::readTree).toList());
    }

    @PostMapping("/aas7-scores")
    @PreAuthorize(PATIENT)
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> createAas(@RequestBody JsonNode body) {
        Long patient = patient();
        Long record = body.path("record_id").isMissingNode() || body.path("record_id").isNull()
                ? null : id(body.path("record_id"));
        if (record != null) scope(patient, record);
        LocalDate date = body.hasNonNull("date") ? parseDate(body.path("date")) : today();
        AasFields fields = aasFields(body, null);
        Long id = bindAas(db.sql("""
                INSERT INTO public.nhatkyaashangngay (ma_benh_nhan, ma_ho_so_man, ngay_theo_doi,
                    co_dot_sung_phu, thoi_diem_xuat_hien, muc_kho_chiu, han_che_hoat_dong,
                    anh_huong_ngoai_hinh, do_nang_tong_the)
                VALUES (:patient, :record, :day, :episode, :time, :discomfort, :limitation, :appearance, :severity)
                ON CONFLICT (ma_benh_nhan, ngay_theo_doi) DO NOTHING RETURNING ma_nhat_ky_aas
                """), fields).param("patient", patient).param("record", record, Types.BIGINT)
                .param("day", date).query(Long.class).optional().orElseThrow(() -> error(ErrorCode.AAS_DUPLICATE_DAY));
        return BaseResponse.created("OK", aas(id, false));
    }

    @PutMapping("/aas7-scores/{id}")
    @PreAuthorize(PATIENT)
    public BaseResponse<JsonNode> updateAas(@PathVariable Long id, @RequestBody JsonNode body) {
        JsonNode old = aas(id, true);
        if (!patient().toString().equals(old.path("patient_id").asString())) throw forbidden();
        AasFields fields = aasFields(body, old);
        bindAas(db.sql("""
                UPDATE public.nhatkyaashangngay SET co_dot_sung_phu = :episode, thoi_diem_xuat_hien = :time,
                    muc_kho_chiu = :discomfort, han_che_hoat_dong = :limitation,
                    anh_huong_ngoai_hinh = :appearance, do_nang_tong_the = :severity,
                    thoi_diem_cap_nhat = CURRENT_TIMESTAMP WHERE ma_nhat_ky_aas = :id
                """), fields).param("id", id).update();
        return ok(aas(id, false));
    }

    private Long scope(Long patientId, Long recordId) {
        if (SecurityUtils.hasRole("BENH_NHAN") && !patient().equals(patientId)) throw forbidden();
        if (recordId != null) {
            MedicalRecord record = records.findById(recordId).orElseThrow(() -> error(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
            if (!patientId.equals(record.getPatientId()) || !"MAN".equals(record.getMedicalRecordType())) throw forbidden();
            access.requireRecordRead(record);
        } else if (SecurityUtils.hasRole("BAC_SI")) throw forbidden();
        return recordId;
    }

    private Long patient() {
        return accounts.findActivePersonId(SecurityUtils.getCurrentUserId()).orElseThrow(DailyScoresController::forbidden);
    }

    private void lockPatient(Long patient) {
        db.sql("SELECT ma_benh_nhan FROM public.benhnhan WHERE ma_benh_nhan = ? FOR UPDATE")
                .param(patient).query(Long.class).optional().orElseThrow(DailyScoresController::forbidden);
    }

    private Long activeRecord(Long patient) {
        var ids = db.sql("""
                SELECT ma_ho_so FROM public.hosobenhan
                WHERE ma_benh_nhan = ? AND loai_benh_an = 'MAN' AND trang_thai = 'in_progress'
                ORDER BY ma_ho_so LIMIT 2
                """).param(patient).query(Long.class).list();
        return ids.size() == 1 ? ids.getFirst() : null;
    }

    private Cycle activeCycle(Long patient, Long record, LocalDate date) {
        return db.sql("""
                SELECT ma_chu_ky FROM public.chukytheodoiuas7
                WHERE ma_benh_nhan = :patient AND trang_thai_chu_ky = 'DANG_THEO_DOI'
                  AND :day BETWEEN ngay_bat_dau AND ngay_ket_thuc
                  AND (ma_ho_so_man = :record OR ma_ho_so_man IS NULL)
                ORDER BY ma_chu_ky DESC LIMIT 1
                """).param("patient", patient).param("day", date).param("record", record)
                .query(Long.class).optional().map(this::cycle).orElse(null);
    }

    private Cycle cycle(Long id) {
        return db.sql("""
                SELECT ma_chu_ky AS id, ma_benh_nhan AS patient, ma_ho_so_man AS record, ngay_bat_dau AS start,
                       ngay_ket_thuc AS end, trang_thai_chu_ky AS status, thoi_diem_tao AS created,
                       thoi_diem_cap_nhat AS updated FROM public.chukytheodoiuas7 WHERE ma_chu_ky = ?
                """).param(id).query((rs, row) -> new Cycle(rs.getLong("id"), rs.getLong("patient"),
                rs.getObject("record", Long.class), rs.getObject("start", LocalDate.class), rs.getObject("end", LocalDate.class),
                rs.getString("status"), rs.getObject("created", java.time.OffsetDateTime.class),
                rs.getObject("updated", java.time.OffsetDateTime.class))).optional()
                .orElseThrow(() -> error(ErrorCode.UAS7_CYCLE_NOT_FOUND));
    }

    private void requireCycleRecord(Cycle cycle, Long record) {
        if (record == null || record.equals(cycle.record())) return;
        if (cycle.record() != null || logs(cycle.patient(), record, cycle.id(), null, null).isEmpty()) throw forbidden();
    }

    private int validDays(Cycle cycle, Long record) {
        return db.sql("""
                SELECT count(*) FROM public.nhatkyuashangngay
                WHERE ma_chu_ky = :cycle AND trang_thai_ngay = 'HOP_LE'
                  AND (:record IS NULL OR ma_ho_so_man = :record)
                """).param("cycle", cycle.id()).param("record", record, Types.BIGINT).query(Integer.class).single();
    }

    private ObjectNode cycleView(Cycle cycle, Long record) {
        return json.createObjectNode().put("cycle_id", str(cycle.id())).put("patient_id", str(cycle.patient()))
                .put("ngay_bat_dau", cycle.start().toString()).put("ngay_ket_thuc", cycle.end().toString())
                .put("trang_thai_chu_ky", cycle.status()).put("so_ngay_hop_le", validDays(cycle, record))
                .put("thoi_diem_tao", stamp(cycle.created())).put("thoi_diem_cap_nhat", stamp(cycle.updated()));
    }

    private List<JsonNode> logs(Long patient, Long record, Long cycle, LocalDate from, LocalDate to) {
        return db.sql("""
                SELECT (to_jsonb(u) || jsonb_build_object('uas7_id', ma_nhat_ky_uas::text, 'record_id', ma_ho_so_man::text,
                    'cycle_id', ma_chu_ky::text, 'hss_score', diem_san_phu_hss, 'iss_score', diem_ngua_iss,
                    'total_score', diem_uas_ngay, 'created_at', thoi_diem_cap_nhat))::text
                FROM public.nhatkyuashangngay u
                WHERE ma_benh_nhan = :patient AND ma_chu_ky IS NOT NULL AND (:record IS NULL OR ma_ho_so_man = :record)
                  AND (:cycle IS NULL OR ma_chu_ky = :cycle) AND (:first IS NULL OR ngay_cham_diem >= :first)
                  AND (:last IS NULL OR ngay_cham_diem <= :last)
                ORDER BY ngay_cham_diem DESC
                """).param("patient", patient).param("record", record, Types.BIGINT).param("cycle", cycle, Types.BIGINT)
                .param("first", from, Types.DATE).param("last", to, Types.DATE).query(String.class).list()
                .stream().map(json::readTree).toList();
    }

    private static final String AAS_VIEW = """
            SELECT (to_jsonb(a) || jsonb_build_object('aas_id', ma_nhat_ky_aas::text, 'patient_id', ma_benh_nhan::text,
                'record_id', ma_ho_so_man::text))::text FROM public.nhatkyaashangngay a
            """;

    private JsonNode aas(Long id, boolean lock) {
        return db.sql(AAS_VIEW + " WHERE ma_nhat_ky_aas = ?" + (lock ? " FOR UPDATE" : "")).param(id)
                .query(String.class).optional().map(json::readTree).orElseThrow(() -> error(ErrorCode.AAS_NOT_FOUND));
    }

    private static JdbcClient.StatementSpec bindAas(JdbcClient.StatementSpec query, AasFields fields) {
        return query.param("episode", fields.episode()).param("time", fields.time(), Types.VARCHAR)
                .param("discomfort", fields.discomfort(), Types.SMALLINT)
                .param("limitation", fields.limitation(), Types.SMALLINT)
                .param("appearance", fields.appearance(), Types.SMALLINT)
                .param("severity", fields.severity(), Types.SMALLINT);
    }

    private static AasFields aasFields(JsonNode input, JsonNode old) {
        if (!input.isObject()) throw invalid();
        JsonNode flag = input.has("co_dot_sung_phu") ? input.path("co_dot_sung_phu")
                : old == null ? input.path("co_dot_sung_phu") : old.path("co_dot_sung_phu");
        if (!flag.isBoolean()) throw error(ErrorCode.AAS_INCONSISTENT_FIELDS);
        boolean episode = flag.asBoolean();
        var time = input.has("thoi_diem_xuat_hien") ? input.path("thoi_diem_xuat_hien")
                : old == null ? input.path("thoi_diem_xuat_hien") : old.path("thoi_diem_xuat_hien");
        String timeValue = time.isMissingNode() || time.isNull() ? null : time.asString();
        if (timeValue != null && (!time.isString() || timeValue.length() > 50)) throw invalid();
        var parts = AAS_SCORES.stream().map(key -> {
            if (!episode) {
                if (input.hasNonNull(key)) throw error(ErrorCode.AAS_INCONSISTENT_FIELDS);
                return (Integer) null;
            }
            JsonNode part = input.has(key) || old == null ? input.path(key) : old.path(key);
            if (part.isMissingNode() || part.isNull()) throw error(ErrorCode.AAS_INCONSISTENT_FIELDS);
            if (!part.isIntegralNumber() || !part.canConvertToInt() || part.asInt() < 0 || part.asInt() > 3) {
                throw error(ErrorCode.AAS_INVALID_SCORE);
            }
            return part.asInt();
        }).toList();
        return new AasFields(episode, episode ? timeValue : null, parts.get(0), parts.get(1), parts.get(2), parts.get(3));
    }

    private static LocalDate parseDate(JsonNode date) {
        try { return validDate(LocalDate.parse(date.asString())); }
        catch (java.time.format.DateTimeParseException exception) { throw invalid(); }
    }

    private static Long id(JsonNode value) {
        String raw = value.asString();
        if (!raw.matches("[1-9][0-9]{0,18}")) throw invalid();
        try { return Long.valueOf(raw); } catch (NumberFormatException exception) { throw invalid(); }
    }

    private static LocalDate validDate(LocalDate date) {
        if (date == null) return today();
        if (date.isAfter(today()) || date.getYear() < 1900) throw invalid();
        return date;
    }

    private static LocalDate today() { return LocalDate.now(DAY_ZONE); }
    private static int day(LocalDate date, LocalDate start) { return Math.toIntExact(ChronoUnit.DAYS.between(start, date)) + 1; }
    private static String str(Long id) { return Objects.toString(id, null); }
    private static String stamp(java.time.OffsetDateTime value) {
        return value.format(java.time.format.DateTimeFormatter.ISO_OFFSET_DATE_TIME);
    }
    private static AppException error(ErrorCode code) { return new AppException(code); }
    private static AppException invalid() { return error(ErrorCode.INVALID_PARAMETER_VALUE); }
    private static AppException forbidden() { return error(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA); }
    private static <T> BaseResponse<T> ok(T value) { return BaseResponse.success("OK", value); }

    public record Eligibility(boolean is_eligible, String active_record_id, String active_cycle_id,
                              Integer current_day_in_cycle, boolean scored_today, String today_score_id) {}
    public record ScoreInput(@NotNull @Positive Long record_id, LocalDate date, @NotNull Integer hss_score,
                             @NotNull Integer iss_score, @Size(max = 50) String trang_thai_dung_thuoc) {}
    public record StartInput(@NotNull LocalDate ngay_bat_dau) {}
    public record StatusInput(@NotBlank String trang_thai_chu_ky) {}
    public record AasFields(boolean episode, String time, Integer discomfort, Integer limitation,
                            Integer appearance, Integer severity) {}
    private record Cycle(Long id, Long patient, Long record, LocalDate start, LocalDate end, String status,
                         java.time.OffsetDateTime created, java.time.OffsetDateTime updated) {}
}
