package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.ClinicalAccess;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.repository.AttachmentRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Transactional
public class LesionTrackingController {
    private static final String EPISODES = "/lesion-episodes";
    private static final String LOCATIONS = "/lesion-locations";
    private static final String PHOTOS = "/lesion-photos";
    private static final String READ = "hasAnyRole('BENH_NHAN','BAC_SI','ADMIN')";
    private static final String WRITE = "hasRole('BENH_NHAN')";
    private static final String CONTEXT_FIELDS = """
            thoi_diem_xuat_hien thoi_gian_dung_thuoc_truoc_khi_xuat_hien
            hoan_canh_xuat_hien hoan_canh_xuat_hien_khac don_vi_thoi_gian
            """;
    private final JdbcClient db;
    private final ObjectMapper json;
    private final ClinicalAccess access;
    private final MedicalRecordRepository records;
    private final UserAccountRepository accounts;
    private final AttachmentRepository attachments;

    @GetMapping(EPISODES)
    @PreAuthorize(READ)
    public BaseResponse<List<JsonNode>> episodes(@RequestParam(required = false) Long ho_so_man_id) {
        if (ho_so_man_id != null) {
            chronicRecord(ho_so_man_id);
            return ok(rows(Kind.EPISODE, "ma_ho_so_man = ?", ho_so_man_id));
        }
        if (SecurityUtils.hasRole("BENH_NHAN")) {
            return ok(rows(Kind.EPISODE, "ma_benh_nhan = ?", patient()));
        }
        if (SecurityUtils.hasRole("ADMIN")) return ok(rows(Kind.EPISODE, "ma_ho_so_man IS NOT NULL"));
        return ok(rows(Kind.EPISODE, """
                ma_ho_so_man IN (SELECT ma_ho_so FROM public.hosobenhan WHERE ma_tai_khoan_bac_si = ?)
                """, SecurityUtils.getCurrentUserId()));
    }

    @GetMapping(EPISODES + "/{id}")
    @PreAuthorize(READ)
    public BaseResponse<JsonNode> episode(@PathVariable Long id) { return ok(episodeFor(id, false)); }

    @PostMapping(EPISODES)
    @PreAuthorize(WRITE)
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> createEpisode(@RequestBody JsonNode body) {
        ObjectNode row = fields(Kind.EPISODE, body);
        Long person = patient();
        Long recordId = optionalId(body, "ho_so_man_id");
        if (recordId != null) chronicRecord(recordId);
        row.put("ma_benh_nhan", person);
        if (recordId != null) row.put("ma_ho_so_man", recordId);
        validateContext(row, "ten_dot_ton_thuong_da", "ten_thuoc_dung_gan_thoi_diem_xuat_hien");
        return BaseResponse.created("OK", insert(Kind.EPISODE, row));
    }

    @PutMapping(EPISODES + "/{id}")
    @PreAuthorize(WRITE)
    public BaseResponse<JsonNode> updateEpisode(@PathVariable Long id, @RequestBody JsonNode body) {
        JsonNode current = episodeFor(id, true);
        ObjectNode changes = fields(Kind.EPISODE, body);
        validateContext(merged(Kind.EPISODE, current, changes), "ten_dot_ton_thuong_da",
                "ten_thuoc_dung_gan_thoi_diem_xuat_hien");
        return ok(update(Kind.EPISODE, id, changes));
    }

    @DeleteMapping(EPISODES + "/{id}")
    @PreAuthorize(WRITE)
    public BaseResponse<Void> deleteEpisode(@PathVariable Long id) {
        episodeFor(id, true);
        return delete(Kind.EPISODE, id);
    }

    @GetMapping(LOCATIONS)
    @PreAuthorize(READ)
    public BaseResponse<List<JsonNode>> locations(@RequestParam Long episode_id) {
        episodeFor(episode_id, false);
        return ok(rows(Kind.LOCATION, "ma_dot_ton_thuong_da = ?", episode_id));
    }

    @PostMapping(LOCATIONS)
    @PreAuthorize(WRITE)
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> createLocation(@RequestBody JsonNode body) {
        ObjectNode row = fields(Kind.LOCATION, body);
        Long episodeId = requiredId(body, "episode_id");
        episodeFor(episodeId, true);
        row.put("ma_dot_ton_thuong_da", episodeId);
        validateContext(row, "vi_tri_co_the", "ten_thuoc_lien_quan");
        return BaseResponse.created("OK", insert(Kind.LOCATION, row));
    }

    @PutMapping(LOCATIONS + "/{id}")
    @PreAuthorize(WRITE)
    public BaseResponse<JsonNode> updateLocation(@PathVariable Long id, @RequestBody JsonNode body) {
        JsonNode current = locationFor(id, true);
        ObjectNode changes = fields(Kind.LOCATION, body);
        validateContext(merged(Kind.LOCATION, current, changes), "vi_tri_co_the", "ten_thuoc_lien_quan");
        return ok(update(Kind.LOCATION, id, changes));
    }

    @DeleteMapping(LOCATIONS + "/{id}")
    @PreAuthorize(WRITE)
    public BaseResponse<Void> deleteLocation(@PathVariable Long id) {
        locationFor(id, true);
        return delete(Kind.LOCATION, id);
    }

    @GetMapping(PHOTOS)
    @PreAuthorize(READ)
    public BaseResponse<List<JsonNode>> photos(@RequestParam(required = false) Long episode_id,
                                                @RequestParam(required = false) Long location_id) {
        Parent parent = photoParent(episode_id, location_id, false);
        List<JsonNode> photos = location_id == null
                ? rows(Kind.PHOTO, "ma_dot_ton_thuong_da = ?", parent.episodeId())
                : rows(Kind.PHOTO, "ma_vi_tri_ton_thuong = ?", location_id);
        return ok(photos.stream().map(this::photoView).toList());
    }

    @PostMapping(PHOTOS)
    @PreAuthorize(WRITE)
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> createPhoto(@RequestBody JsonNode body) {
        ObjectNode row = fields(Kind.PHOTO, body);
        Long location = optionalId(body, "location_id");
        Parent parent = photoParent(optionalId(body, "episode_id"), location, true);
        Long attachmentId = requiredId(body, "attachment_id");
        var file = attachments.findById(attachmentId).orElseThrow(() -> new AppException(ErrorCode.ATTACHMENT_NOT_FOUND));
        var record = chronicRecord(file.getMedicalRecordId());
        Long linkedRecord = optionalId(parent.episode(), "ma_ho_so_man");
        if (linkedRecord != null && !linkedRecord.equals(record.getMedicalRecordId())
                || !"image".equalsIgnoreCase(file.getMediaType()) && (file.getMediaType() == null
                || !file.getMediaType().startsWith("image/"))) throw forbidden();
        row.put("ma_tep_dinh_kem", attachmentId);
        row.put("ma_dot_ton_thuong_da", parent.episodeId());
        if (location != null) row.put("ma_vi_tri_ton_thuong", location);
        validatePhoto(row, true);
        return BaseResponse.created("OK", photoView(insert(Kind.PHOTO, row)));
    }

    @PutMapping(PHOTOS + "/{id}")
    @PreAuthorize(WRITE)
    public BaseResponse<JsonNode> updatePhoto(@PathVariable Long id, @RequestBody JsonNode body) {
        photoFor(id, true);
        ObjectNode changes = fields(Kind.PHOTO, body);
        validatePhoto(changes, false);
        return ok(photoView(update(Kind.PHOTO, id, changes)));
    }

    @DeleteMapping(PHOTOS + "/{id}")
    @PreAuthorize(WRITE)
    public BaseResponse<Void> deletePhoto(@PathVariable Long id) {
        photoFor(id, true);
        return delete(Kind.PHOTO, id);
    }

    @GetMapping(PHOTOS + "/{id}/analysis")
    @PreAuthorize(READ)
    public BaseResponse<JsonNode> analysis(@PathVariable Long id) {
        photoFor(id, false);
        return ok(db.sql("""
                SELECT jsonb_build_object('photo_id', photo_id::text, 'status', status,
                    'so_luong_not_san', wheal_count, 'chi_so_auas_cuc_bo', local_auas)::text
                FROM public.lesion_photo_analysis WHERE photo_id = ?
                """).param(id).query(String.class).optional().map(json::readTree).orElseGet(
                () -> json.createObjectNode().put("photo_id", id.toString()).putNull("status")));
    }

    private JsonNode episodeFor(Long id, boolean write) {
        JsonNode row = find(Kind.EPISODE, id, write);
        if (SecurityUtils.hasRole("BENH_NHAN")) {
            if (!patient().equals(requiredId(row, "ma_benh_nhan"))) throw forbidden();
        } else {
            Long record = optionalId(row, "ma_ho_so_man");
            if (record == null || write) throw forbidden();
            chronicRecord(record);
        }
        return row;
    }

    private JsonNode locationFor(Long id, boolean write) {
        JsonNode row = find(Kind.LOCATION, id, write);
        episodeFor(requiredId(row, "ma_dot_ton_thuong_da"), false);
        return row;
    }

    private JsonNode photoFor(Long id, boolean write) {
        JsonNode row = find(Kind.PHOTO, id, write);
        photoParent(optionalId(row, "ma_dot_ton_thuong_da"), optionalId(row, "ma_vi_tri_ton_thuong"), false);
        return row;
    }

    private Parent photoParent(Long episodeId, Long locationId, boolean write) {
        if (locationId != null) {
            Long parentId = requiredId(locationFor(locationId, false), "ma_dot_ton_thuong_da");
            if (episodeId != null && !episodeId.equals(parentId)) throw invalid();
            episodeId = parentId;
        }
        if (episodeId == null) throw new AppException(ErrorCode.LESION_MISSING_PARENT);
        return new Parent(episodeId, episodeFor(episodeId, write));
    }

    private com.example.drmayday.entity.MedicalRecord chronicRecord(Long id) {
        var record = records.findById(id).orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        if (!"MAN".equals(record.getMedicalRecordType())) throw invalid();
        access.requireRecordRead(record);
        return record;
    }

    private Long patient() {
        return accounts.findActivePersonId(SecurityUtils.getCurrentUserId()).orElseThrow(LesionTrackingController::forbidden);
    }

    private JsonNode find(Kind kind, Long id, boolean lock) {
        String sql = "SELECT " + kind.projection() + " FROM public." + kind.table + " t WHERE " + kind.id + " = ?";
        return db.sql(sql + (lock ? " FOR UPDATE" : "")).param(id).query(String.class).optional()
                .map(json::readTree).orElseThrow(() -> new AppException(kind.missing));
    }

    private List<JsonNode> rows(Kind kind, String condition, Object... values) {
        return db.sql("SELECT " + kind.projection() + " FROM public." + kind.table
                + " t WHERE " + condition + " ORDER BY " + kind.id)
                .params(values).query(String.class).list().stream().map(json::readTree).toList();
    }

    private JsonNode insert(Kind kind, ObjectNode data) {
        var columns = columns(kind, data);
        String names = String.join(", ", columns);
        String sql = "INSERT INTO public." + kind.table + " (" + names + ") SELECT " + names
                + " FROM jsonb_populate_record(NULL::public." + kind.table + ", CAST(? AS jsonb)) RETURNING " + kind.id;
        return find(kind, db.sql(sql).param(data.toString()).query(Long.class).single(), false);
    }

    private JsonNode update(Kind kind, Long id, ObjectNode changes) {
        var columns = columns(kind, changes);
        if (!columns.isEmpty()) {
            String assignments = columns.stream().map(name -> name + " = patch." + name).collect(Collectors.joining(", "));
            db.sql("UPDATE public." + kind.table + " t SET " + assignments + ", thoi_diem_cap_nhat = CURRENT_TIMESTAMP"
                    + " FROM jsonb_populate_record(NULL::public." + kind.table + ", CAST(? AS jsonb)) patch"
                    + " WHERE t." + kind.id + " = ?").params(changes.toString(), id).update();
        }
        return find(kind, id, false);
    }

    private BaseResponse<Void> delete(Kind kind, Long id) {
        try {
            db.sql("DELETE FROM public." + kind.table + " WHERE " + kind.id + " = ?").param(id).update();
        } catch (DataIntegrityViolationException exception) {
            throw new AppException(ErrorCode.LESION_HAS_CHILDREN);
        }
        return ok(null);
    }

    private static List<String> columns(Kind kind, ObjectNode data) {
        List<String> columns = new ArrayList<>(kind.fields);
        columns.addAll(kind.parents);
        return columns.stream().filter(data::has).toList();
    }

    private ObjectNode fields(Kind kind, JsonNode body) {
        if (!body.isObject()) throw invalid();
        ObjectNode data = json.createObjectNode();
        for (String key : kind.fields) {
            if (body.has(key)) data.set(key, body.get(key));
        }
        return data;
    }

    private ObjectNode merged(Kind kind, JsonNode current, ObjectNode changes) {
        ObjectNode combined = fields(kind, current);
        for (String key : kind.fields) {
            if (changes.has(key)) combined.set(key, changes.get(key));
        }
        return combined;
    }

    private JsonNode photoView(JsonNode row) {
        String id = requiredId(row, "ma_tep_dinh_kem").toString();
        ObjectNode data = (ObjectNode) row;
        String url = "/api/v1/attachments/" + id + "/content";
        data.put("url_anh", url);
        data.putObject("attachment").put("attachment_id", id).put("duong_dan_url", url);
        return data;
    }

    private static void validateContext(ObjectNode row, String title, String medication) {
        if (text(row, title, 255) == null) throw invalid();
        text(row, medication, 255);
        text(row, "thoi_gian_dung_thuoc_truoc_khi_xuat_hien", 100);
        String context = text(row, "hoan_canh_xuat_hien", 255);
        String other = text(row, "hoan_canh_xuat_hien_khac", 4000);
        if (Set.of("Khác", "Khac").contains(context == null ? "" : context) && other == null) throw invalid();
        String unit = text(row, "don_vi_thoi_gian", 50);
        if (unit != null && !Set.of("hour", "day").contains(unit)) throw invalid();
        text(row, "chi_tiet_dot_ton_thuong", 4000);
        timestamp(row, "thoi_diem_xuat_hien", false);
    }

    private static void validatePhoto(ObjectNode row, boolean create) {
        if (create || row.has("thoi_diem_chup")) timestamp(row, "thoi_diem_chup", true);
        String milestone = text(row, "moc_tien_trien", 50);
        if (milestone != null && !Set.of("start", "peak", "normal").contains(milestone)) {
            throw new AppException(ErrorCode.LESION_INVALID_MILESTONE);
        }
        for (String key : List.of("diem_ngua_nrs", "diem_dau_nrs", "diem_bong_rat_nrs", "so_luong_not_san")) {
            JsonNode value = row.path(key);
            int max = key.equals("so_luong_not_san") ? Integer.MAX_VALUE : 10;
            if (!empty(value) && (!value.isIntegralNumber() || !value.canConvertToInt()
                    || value.asInt() < 0 || value.asInt() > max)) throw new AppException(ErrorCode.LESION_INVALID_SCORE);
        }
        JsonNode index = row.path("chi_so_auas_cuc_bo");
        if (!empty(index) && (!index.isNumber() || index.decimalValue().signum() < 0
                || index.decimalValue().compareTo(BigDecimal.valueOf(1000)) >= 0
                || index.decimalValue().stripTrailingZeros().scale() > 2)) {
            throw new AppException(ErrorCode.LESION_INVALID_SCORE);
        }
    }

    private static void timestamp(ObjectNode row, String field, boolean required) {
        String text = text(row, field, 70);
        if (text == null && !required) return;
        if (text == null) throw invalid();
        try {
            row.put(field, OffsetDateTime.parse(text).toString());
        } catch (DateTimeParseException exception) {
            throw invalid();
        }
    }

    private static String text(ObjectNode row, String field, int max) {
        JsonNode value = row.path(field);
        if (empty(value)) return null;
        if (!value.isString() || value.asString().length() > max || value.asString().indexOf(0) >= 0) throw invalid();
        String text = value.asString().strip();
        if (text.isEmpty()) row.putNull(field);
        else row.put(field, text);
        return text.isEmpty() ? null : text;
    }

    private static Long optionalId(JsonNode row, String field) {
        JsonNode value = row.path(field);
        if (empty(value)) return null;
        String id = value.asString();
        if (!id.matches("[1-9][0-9]{0,18}")) throw invalid();
        try { return Long.valueOf(id); } catch (NumberFormatException exception) { throw invalid(); }
    }

    private static Long requiredId(JsonNode row, String field) {
        Long id = optionalId(row, field);
        if (id == null) throw invalid();
        return id;
    }

    private static boolean empty(JsonNode value) { return value.isMissingNode() || value.isNull(); }
    private static AppException invalid() { return new AppException(ErrorCode.INVALID_PARAMETER_VALUE); }
    private static AppException forbidden() { return new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA); }
    private static <T> BaseResponse<T> ok(T data) { return BaseResponse.success("OK", data); }
    private record Parent(Long episodeId, JsonNode episode) {}

    private enum Kind {
        EPISODE("dottonthuongda", "ma_dot_ton_thuong_da", ErrorCode.LESION_EPISODE_NOT_FOUND,
                "ten_dot_ton_thuong_da ten_thuoc_dung_gan_thoi_diem_xuat_hien chi_tiet_dot_ton_thuong " + CONTEXT_FIELDS,
                "ma_benh_nhan ma_ho_so_man", "'episode_id', ma_dot_ton_thuong_da::text, 'patient_id', ma_benh_nhan::text, 'ho_so_man_id', ma_ho_so_man::text"),
        LOCATION("vitritonthuong", "ma_vi_tri_ton_thuong", ErrorCode.LESION_LOCATION_NOT_FOUND,
                "vi_tri_co_the ten_thuoc_lien_quan " + CONTEXT_FIELDS,
                "ma_dot_ton_thuong_da", "'location_id', ma_vi_tri_ton_thuong::text, 'episode_id', ma_dot_ton_thuong_da::text"),
        PHOTO("anhchuptonthuong", "ma_anh", ErrorCode.LESION_PHOTO_NOT_FOUND,
                "thoi_diem_chup moc_tien_trien diem_ngua_nrs diem_dau_nrs diem_bong_rat_nrs so_luong_not_san chi_so_auas_cuc_bo",
                "ma_tep_dinh_kem ma_dot_ton_thuong_da ma_vi_tri_ton_thuong",
                "'photo_id', ma_anh::text, 'attachment_id', ma_tep_dinh_kem::text, 'episode_id', ma_dot_ton_thuong_da::text, 'location_id', ma_vi_tri_ton_thuong::text");

        private final String table;
        private final String id;
        private final ErrorCode missing;
        private final List<String> fields;
        private final List<String> parents;
        private final String aliases;

        Kind(String table, String id, ErrorCode missing, String fields, String parents, String aliases) {
            this.table = table;
            this.id = id;
            this.missing = missing;
            this.fields = Arrays.asList(fields.trim().split("\\s+"));
            this.parents = Arrays.asList(parents.split(" "));
            this.aliases = aliases;
        }

        String projection() { return "(to_jsonb(t) || jsonb_build_object(" + aliases + "))::text"; }
    }
}
