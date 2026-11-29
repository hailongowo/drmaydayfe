package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.ClinicalAccess;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Transactional
public class ActivityPromsController {
    private static final String READ = "hasAnyRole('BENH_NHAN','BAC_SI','ADMIN')";
    private static final String WRITE = "hasAnyRole('BAC_SI','ADMIN')";
    private static final Map<String, Integer> ACTIVITY_SCORES = activityScores();
    private static final Map<String, Integer> PROM_SCORES = Map.of(
            "uct_diem", 16, "aect_diem", 16, "act_diem_legacy", 16, "dlqi_diem", 30, "cu_q2ol_diem", 1000);
    private final JdbcClient db;
    private final ObjectMapper json;
    private final MedicalVisitRepository visits;
    private final MedicalRecordRepository records;
    private final UserAccountRepository accounts;
    private final ClinicalAccess access;

    @GetMapping("/activity-assessments")
    @PreAuthorize(READ)
    public BaseResponse<JsonNode> activity(@RequestParam Long phien_kham_id) {
        return get(Kind.ACTIVITY, phien_kham_id);
    }

    @GetMapping("/proms")
    @PreAuthorize(READ)
    public BaseResponse<JsonNode> proms(@RequestParam Long phien_kham_id) {
        return get(Kind.PROMS, phien_kham_id);
    }

    @PutMapping("/activity-assessments")
    @PreAuthorize(WRITE)
    public ResponseEntity<BaseResponse<JsonNode>> activity(@RequestBody JsonNode body) {
        return put(Kind.ACTIVITY, body);
    }

    @PutMapping("/proms")
    @PreAuthorize(WRITE)
    public ResponseEntity<BaseResponse<JsonNode>> proms(@RequestBody JsonNode body) {
        return put(Kind.PROMS, body);
    }

    private BaseResponse<JsonNode> get(Kind kind, Long examId) {
        MedicalVisit exam = requireExam(examId, false);
        return BaseResponse.success("OK", current(kind, exam)
                .orElseThrow(() -> new AppException(kind.missing)));
    }

    private ResponseEntity<BaseResponse<JsonNode>> put(Kind kind, JsonNode input) {
        if (!input.isObject()) throw invalid();
        Long examId = id(input.path("phien_kham_id"));
        MedicalVisit exam = requireExam(examId, true);
        if (input.hasNonNull("record_id") && !exam.getMedicalRecordId().equals(id(input.path("record_id")))) {
            throw invalid();
        }
        var existing = current(kind, exam);
        ObjectNode patch = json.createObjectNode();
        List<String> columns = new ArrayList<>();
        kind.scores.forEach((field, max) -> {
            if (input.has(field)) {
                patch.set(field, validScore(field, input.path(field), max));
                columns.add(field);
            }
        });
        if (kind == Kind.ACTIVITY) {
            Long assessor = accounts.findActivePersonId(SecurityUtils.getCurrentUserId())
                    .orElseThrow(() -> new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA));
            if (input.hasNonNull("ma_nguoi_danh_gia") && !assessor.equals(id(input.path("ma_nguoi_danh_gia")))) {
                throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
            }
            patch.put("ma_nguoi_danh_gia", assessor);
            columns.add("ma_nguoi_danh_gia");
            if (input.has("du_du_lieu_7_ngay")) {
                if (!input.path("du_du_lieu_7_ngay").isBoolean()) throw invalid();
                patch.set("du_du_lieu_7_ngay", input.get("du_du_lieu_7_ngay"));
                columns.add("du_du_lieu_7_ngay");
            } else if (existing.isEmpty()) {
                patch.putNull("du_du_lieu_7_ngay");
                columns.add("du_du_lieu_7_ngay");
            }
            if (input.has("ghi_chu")) {
                JsonNode note = input.path("ghi_chu");
                if (!note.isNull() && (!note.isString() || note.asString().length() > 4000
                        || note.asString().indexOf(0) >= 0)) throw invalid();
                patch.set("ghi_chu", note);
                columns.add("ghi_chu");
            }
        }
        if (columns.isEmpty()) throw invalid();
        if (existing.isPresent()) {
            Long rowId = id(existing.get().path(kind.responseId));
            String assignments = columns.stream().map(name -> name + " = patch." + name).collect(Collectors.joining(", "));
            db.sql("UPDATE public." + kind.table + " SET " + assignments + ", "
                    + kind.timestamp + " = CURRENT_TIMESTAMP FROM jsonb_populate_record(NULL::public."
                    + kind.table + ", CAST(? AS jsonb)) patch WHERE " + kind.table + "." + kind.id + " = ?")
                    .params(patch.toString(), rowId).update();
        } else {
            columns.add("ma_phien_kham_man");
            patch.put("ma_phien_kham_man", examId);
            String names = String.join(", ", columns);
            db.sql("INSERT INTO public." + kind.table + " (" + names + ") SELECT " + names
                    + " FROM jsonb_populate_record(NULL::public." + kind.table + ", CAST(? AS jsonb))")
                    .param(patch.toString()).update();
        }
        JsonNode saved = current(kind, exam).orElseThrow();
        return existing.isPresent() ? ResponseEntity.ok(BaseResponse.success("OK", saved))
                : ResponseEntity.status(HttpStatus.CREATED).body(BaseResponse.created("OK", saved));
    }

    private java.util.Optional<JsonNode> current(Kind kind, MedicalVisit exam) {
        String sql = "SELECT (to_jsonb(t) || jsonb_build_object('" + kind.responseId + "', " + kind.id
                + "::text, 'record_id', CAST(? AS text), 'phien_kham_id', ma_phien_kham_man::text"
                + (kind == Kind.ACTIVITY ? ", 'ma_nguoi_danh_gia', ma_nguoi_danh_gia::text" : "")
                + "))::text FROM public." + kind.table + " t WHERE ma_phien_kham_man = ?"
                + " ORDER BY " + kind.timestamp + " DESC, " + kind.id + " DESC LIMIT 1";
        return db.sql(sql).params(exam.getMedicalRecordId().toString(), exam.getMedicalVisitId())
                .query(String.class).optional().map(json::readTree);
    }

    private MedicalVisit requireExam(Long examId, boolean write) {
        var exam = (write ? visits.findForUpdate(examId) : visits.findById(examId))
                .filter(row -> "MAN".equals(row.getMedicalRecordType()))
                .orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
        var record = records.findById(exam.getMedicalRecordId())
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        access.requireExam(exam, record, write);
        return exam;
    }

    private static JsonNode validScore(String field, JsonNode value, int limit) {
        if (value.isNull()) return value;
        if (!value.isNumber()) throw invalid();
        BigDecimal score = value.decimalValue().stripTrailingZeros();
        boolean decimal = field.equals("cu_q2ol_diem");
        BigDecimal upper = decimal ? new BigDecimal("999.99") : BigDecimal.valueOf(limit);
        if (score.signum() < 0 || score.compareTo(upper) > 0 || score.scale() > (decimal ? 2 : 0)) throw invalid();
        return value;
    }

    private static Long id(JsonNode value) {
        String raw = value.asString();
        if (!raw.matches("[1-9][0-9]{0,18}")) throw invalid();
        try { return Long.valueOf(raw); } catch (NumberFormatException exception) { throw invalid(); }
    }

    private static AppException invalid() { return new AppException(ErrorCode.INVALID_PARAMETER_VALUE); }

    private static Map<String, Integer> activityScores() {
        Map<String, Integer> fields = new LinkedHashMap<>();
        for (String group : List.of("khong_dung_thuoc", "dung_thuoc_deu", "dung_thuoc_khong_deu")) {
            fields.put("hss7_san_phu_" + group, 21);
            fields.put("iss7_ngua_" + group, 21);
            fields.put("uas7_tong_" + group, 42);
        }
        return fields;
    }

    private enum Kind {
        ACTIVITY("danhgiamucdohoatdongbenh", "ma_danh_gia_hoat_dong", "assessment_id", "thoi_diem_danh_gia",
                ErrorCode.ACTIVITY_ASSESSMENT_NOT_FOUND, ACTIVITY_SCORES),
        PROMS("ketquaproms", "ma_ket_qua_proms", "proms_id", "thoi_diem_cap_nhat", ErrorCode.PROMS_NOT_FOUND, PROM_SCORES);
        private final String table;
        private final String id;
        private final String responseId;
        private final String timestamp;
        private final ErrorCode missing;
        private final Map<String, Integer> scores;

        Kind(String table, String id, String responseId, String timestamp, ErrorCode missing, Map<String, Integer> scores) {
            this.table = table;
            this.id = id;
            this.responseId = responseId;
            this.timestamp = timestamp;
            this.missing = missing;
            this.scores = scores;
        }
    }
}
