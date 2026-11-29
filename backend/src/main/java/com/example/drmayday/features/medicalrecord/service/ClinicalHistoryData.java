package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.repository.MedicalRecordRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ClinicalHistoryData {
    public enum Kind {
        ALLERGY("hoancanhkhoiphatdiung", "ma_hoan_canh_khoi_phat", null, allergyFields()),
        PREVIOUS("benhsucacdotbenhtruoc", "ma_tien_su", "MAN", List.of(
                "tung_co_dot_tuong_tu", "tuoi_khoi_phat", "so_dot_truoc", "kieu_dien_bien", "bieu_hien_dot_truoc",
                "bieu_hien_san_phu", "bieu_hien_phu_mach", "bieu_hien_khac_ghi_ro", "da_tung_nhap_vien",
                "so_lan_nhap_vien", "thoi_gian_tu_dot_gan_nhat", "dien_bien_cac_dot_truoc", "dieu_tri_truoc_do")),
        INFECTION("tinhtrangnhiemtrung", "ma_tinh_trang_nhiem_trung", "CAP", List.of(
                "ho_hap_ho", "ho_hap_dau_hong", "ho_hap_hat_hoi", "ho_hap_so_mui", "ho_hap_thoi_gian",
                "ho_hap_khoang_cach", "tiet_nieu_tieu_rat", "tiet_nieu_tieu_buot", "tiet_nieu_thoi_gian",
                "tiet_nieu_khoang_cach", "da_mun", "da_nhot", "da_thoi_gian", "da_khoang_cach",
                "khac_ghi_ro", "khac_thoi_gian", "khac_khoang_cach"));

        final String table;
        final String id;
        final String type;
        final List<String> fields;

        Kind(String table, String id, String type, List<String> fields) {
            this.table = table;
            this.id = id;
            this.type = type;
            this.fields = fields;
        }
    }

    private static final Set<String> ALLERGIES = Set.of("Khong", "Phan ve", "Di ung");
    private static final Set<String> COURSES = Set.of("Lien tuc, hau nhu khong co giai doan het trieu chung",
            "Tung dot, giua cac dot het hoan toan", "Khong ro");
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final MedicalRecordRepository records;

    public JsonNode read(Kind kind, Long recordId) {
        ObjectNode stored = raw(kind, recordId);
        return stored == null ? null : response(kind, recordId, stored);
    }

    @Transactional
    public JsonNode write(Kind kind, JsonNode input) {
        var rawId = input.path("record_id");
        String value = rawId.asString("");
        if (rawId.isNull() || rawId.isMissingNode()) throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER);
        if ((!rawId.isString() && !rawId.isIntegralNumber()) || !value.matches("[1-9][0-9]{0,17}")) throw invalid();
        Long recordId = Long.valueOf(value);
        var record = records.findForUpdate(recordId).orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        if (!SecurityUtils.hasRole("ADMIN") && (!SecurityUtils.hasRole("BAC_SI") || record.getAssignedDoctorId() != null
                && !record.getAssignedDoctorId().equals(SecurityUtils.getCurrentUserId()))) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        if (record.getCompletedAt() != null) throw invalid();
        if (kind.type != null && !kind.type.equals(record.getMedicalRecordType())) throw new AppException(ErrorCode.RECORD_TYPE_MISMATCH);
        ObjectNode data = raw(kind, recordId);
        if (data == null) data = json.createObjectNode();
        for (String field : kind.fields) {
            if (input.has(field)) data.set(field, input.get(field));
        }
        if (kind == Kind.ALLERGY) validateAllergy(data);
        else if (kind == Kind.PREVIOUS) validatePrevious(data, input);
        else validateInfection(data);

        String columns = String.join(",", kind.fields);
        String values = kind.fields.stream().map(field -> "x." + field).collect(Collectors.joining(","));
        String replacements = kind.fields.stream().map(field -> "excluded." + field).collect(Collectors.joining(","));
        String sql = "INSERT INTO " + kind.table + " (ma_ho_so," + columns + ") "
                + "SELECT ?," + values + " FROM jsonb_populate_record(NULL::" + kind.table + ",cast(? AS jsonb)) x "
                + "ON CONFLICT(ma_ho_so) DO UPDATE SET (" + columns + ")=(" + replacements + ") "
                + "RETURNING to_jsonb(" + kind.table + ".*)::text";
        ObjectNode saved = (ObjectNode) json.readTree(jdbc.sql(sql).params(recordId, data.toString()).query(String.class).single());
        return response(kind, recordId, saved);
    }

    private ObjectNode raw(Kind kind, Long recordId) {
        return jdbc.sql("SELECT to_jsonb(t)::text FROM " + kind.table + " t WHERE ma_ho_so=?")
                .param(recordId).query(String.class).optional().map(value -> (ObjectNode) json.readTree(value)).orElse(null);
    }

    private static JsonNode response(Kind kind, Long id, ObjectNode stored) {
        stored.put("record_id", id.toString()).put(kind.id, stored.path(kind.id).asString());
        if (kind == Kind.PREVIOUS) {
            String hospitalized = stored.path("da_tung_nhap_vien").asString("");
            if ("Có".equals(hospitalized)) stored.put("da_tung_nhap_vien", true);
            else if ("Không".equals(hospitalized)) stored.put("da_tung_nhap_vien", false);
            else stored.putNull("da_tung_nhap_vien");
            if (!stored.hasNonNull("bieu_hien_dot_truoc")) {
                boolean wheals = stored.path("bieu_hien_san_phu").asBoolean(false);
                boolean edema = stored.path("bieu_hien_phu_mach").asBoolean(false);
                if (wheals || edema) stored.put("bieu_hien_dot_truoc", wheals && edema ? "San phu + phu mach"
                        : wheals ? "San phu" : "Phu mach");
                else if (stored.hasNonNull("bieu_hien_khac_ghi_ro")) stored.put("bieu_hien_dot_truoc", "Khac");
            }
        }
        stored.remove("ma_ho_so");
        return stored;
    }

    private static void validateAllergy(ObjectNode data) {
        for (String group : List.of("thuc_an", "thuoc", "con_trung", "khac")) {
            text(data, group + "_nghi_ngo");
            nonNegative(data, group + "_thoi_gian", false);
            String flag = group + "_tung_bi";
            booleanValue(data, flag);
            String detail = text(data, group + "_tien_su_ghi_ro");
            String type = text(data, group + "_loai_tien_su");
            if (type != null && !ALLERGIES.contains(type)) throw invalid();
            if (data.path(flag).asBoolean(false) && (detail == null || detail.isBlank())) throw invalid();
            if (data.path(flag).isBoolean() && !data.path(flag).booleanValue()) {
                data.putNull(group + "_tien_su_ghi_ro");
            }
        }
    }

    private static void validatePrevious(ObjectNode data, JsonNode input) {
        booleanValue(data, "tung_co_dot_tuong_tu");
        for (String field : List.of("tuoi_khoi_phat", "so_dot_truoc", "so_lan_nhap_vien")) nonNegative(data, field, true);
        if (data.path("tuoi_khoi_phat").asInt(0) > Short.MAX_VALUE) throw invalid();
        nonNegative(data, "thoi_gian_tu_dot_gan_nhat", false);
        String course = text(data, "kieu_dien_bien");
        if (course != null && !COURSES.contains(course)) throw invalid();
        text(data, "dien_bien_cac_dot_truoc");
        String manifestation = text(data, "bieu_hien_dot_truoc");
        if (manifestation != null && !Set.of("San phu", "Phu mach", "San phu + phu mach", "Khac").contains(manifestation)) throw invalid();
        if (input.has("bieu_hien_dot_truoc")) {
            data.put("bieu_hien_san_phu", Set.of("San phu", "San phu + phu mach").contains(manifestation == null ? "" : manifestation));
            data.put("bieu_hien_phu_mach", Set.of("Phu mach", "San phu + phu mach").contains(manifestation == null ? "" : manifestation));
        }
        if (input.has("da_tung_nhap_vien")) {
            booleanValue(input, "da_tung_nhap_vien");
            if (input.path("da_tung_nhap_vien").isNull()) data.putNull("da_tung_nhap_vien");
            else data.put("da_tung_nhap_vien", input.path("da_tung_nhap_vien").booleanValue() ? "Có" : "Không");
        }
        String hospitalized = text(data, "da_tung_nhap_vien");
        if ("Không".equals(hospitalized)) data.put("so_lan_nhap_vien", 0);
        else if (!"Có".equals(hospitalized)) data.putNull("so_lan_nhap_vien");
        else if (data.path("so_lan_nhap_vien").asInt(1) == 0) throw invalid();
        if (data.hasNonNull("dieu_tri_truoc_do")) {
            JsonNode rows = data.path("dieu_tri_truoc_do");
            if (!rows.isArray() || rows.size() > 100) throw invalid();
            for (JsonNode row : rows) {
                String name = text(row, "ten_thuoc");
                if (name == null || name.isBlank()) throw invalid();
                for (String field : List.of("lieu_dung", "thoi_gian_dung", "tuan_thu", "dap_ung")) text(row, field);
            }
        }
    }

    private static void validateInfection(JsonNode data) {
        for (String field : Kind.INFECTION.fields) {
            if (field.endsWith("_thoi_gian") || field.endsWith("_khoang_cach")) nonNegative(data, field, false);
            else if (!"khac_ghi_ro".equals(field)) booleanValue(data, field);
        }
        String other = text(data, "khac_ghi_ro");
        if (other != null && other.isBlank()) throw invalid();
    }

    private static void nonNegative(JsonNode input, String field, boolean integer) {
        if (!input.hasNonNull(field)) return;
        JsonNode value = input.get(field);
        if (!value.isNumber() || integer && (!value.isIntegralNumber() || !value.canConvertToInt())
                || value.decimalValue().signum() < 0) throw invalid();
    }

    private static void booleanValue(JsonNode input, String field) {
        if (input.hasNonNull(field) && !input.get(field).isBoolean()) throw invalid();
    }

    private static String text(JsonNode input, String field) {
        if (!input.hasNonNull(field)) return null;
        JsonNode value = input.get(field);
        if (!value.isString()) throw invalid();
        return value.asString();
    }

    private static List<String> allergyFields() {
        List<String> fields = new ArrayList<>();
        for (String group : List.of("thuc_an", "thuoc", "con_trung", "khac")) {
            for (String suffix : List.of("_nghi_ngo", "_thoi_gian", "_tung_bi", "_loai_tien_su", "_tien_su_ghi_ro")) {
                fields.add(group + suffix);
            }
        }
        return List.copyOf(fields);
    }

    private static AppException invalid() { return new AppException(ErrorCode.INVALID_PARAMETER_VALUE); }
}
