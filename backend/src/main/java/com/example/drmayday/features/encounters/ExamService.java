package com.example.drmayday.features.encounters;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.AcuteVisit;
import com.example.drmayday.entity.ChronicVisit;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.repository.*;
import lombok.RequiredArgsConstructor;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.*;

@Service
@Transactional
@RequiredArgsConstructor
public class ExamService {
    private static final Set<String> TYPES = Set.of("Kham lan dau", "Tai kham");
    private static final Set<String> ADHERENCE = Set.of("Dung deu", "Khong deu", "Tu dung thuoc", "Khong duoc ke don");
    private static final Set<String> REASONS = Set.of("Quen uong", "Thay do nen tu dung", "Tac dung phu",
            "Khong do", "Khong mua duoc thuoc", "Ly do khac");
    private static final Set<String> RESPONSES = Set.of("Het han trieu chung", "Do nhieu", "Do mot phan",
            "Khong do", "Nang hon truoc");
    private final MedicalRecordRepository records;
    private final MedicalVisitRepository visits;
    private final AcuteVisitRepository acute;
    private final ChronicVisitRepository chronic;
    private final EmployeeRepository employees;
    private final ClinicRoomRepository rooms;
    private final UserAccountRepository accounts;
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public Map<String, Object> create(JsonNode input) {
        requireStaff();
        Long recordId = id(input.path("record_id"));
        MedicalRecord record = records.findForUpdate(recordId).orElseThrow(ExamService::missingRecord);
        authorize(record);
        if (Set.of("completed", "cancelled").contains(record.getStatus())) throw forbidden();
        Long clinician = doctorPerson(record);
        int number = visits.maxVisitNumber(recordId) + 1;
        if (input.hasNonNull("lan_kham_thu")) {
            JsonNode node = input.path("lan_kham_thu");
            if (!node.isIntegralNumber() || !node.canConvertToInt() || node.asInt() < 1) throw invalid();
            number = node.asInt();
        }
        MedicalVisit visit = MedicalVisit.builder().medicalRecordId(recordId).medicalRecordType(record.getMedicalRecordType())
                .physicianId(clinician).visitNumber(number).visitDate(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")))
                .visitType(number == 1 ? "Kham lan dau" : "Tai kham").serumSampleStored(false).fever(false).build();
        apply(visit, input);
        try {
            visits.saveAndFlush(visit);
        } catch (DataIntegrityViolationException ex) {
            if (ex.getCause() instanceof ConstraintViolationException constraint
                    && "uq_phienkham_lan_kham".equals(constraint.getConstraintName())) {
                throw new AppException(ErrorCode.EXAM_NUMBER_ALREADY_EXISTS);
            }
            throw ex;
        }
        if ("CAP".equals(record.getMedicalRecordType())) {
            acute.saveAndFlush(AcuteVisit.builder().medicalVisitId(visit.getMedicalVisitId()).build());
        } else {
            chronic.saveAndFlush(ChronicVisit.builder().medicalVisitId(visit.getMedicalVisitId()).build());
        }
        return describe(visit, true);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(Long recordId) {
        authorize(records.findById(recordId).orElseThrow(ExamService::missingRecord));
        return visits.findByMedicalRecordIdOrderByVisitNumber(recordId).stream().map(v -> describe(v, false)).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(Long examId) { return describe(scopedExam(examId, false), true); }

    public Map<String, Object> update(Long examId, JsonNode input) {
        requireStaff();
        MedicalVisit visit = scopedExam(examId, true);
        if (SecurityUtils.hasRole("BAC_SI") && !personId().equals(visit.getPhysicianId())) throw forbidden();
        if (Set.of("completed", "cancelled").contains(visit.getMedicalRecord().getStatus())) throw forbidden();
        apply(visit, input);
        return describe(visit, true);
    }

    @Transactional(readOnly = true)
    public JsonNode followUp(Long examId) {
        scopedExam(examId, false);
        return jdbc.sql("SELECT response::text FROM patient_exam_follow_up WHERE exam_id=?")
                .param(examId).query(String.class).optional().map(json::readTree)
                .orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND));
    }

    public JsonNode saveFollowUp(Long examId, JsonNode input) {
        if (!SecurityUtils.hasRole("BENH_NHAN")) throw forbidden();
        MedicalVisit visit = scopedExam(examId, true);
        String adherence = text(input, "tuan_thu");
        String response = text(input, "dap_ung");
        if (adherence == null || !ADHERENCE.contains(adherence) || response == null || !RESPONSES.contains(response)) throw invalid();
        JsonNode reasons = input.path("ly_do");
        JsonNode media = input.path("attachment_ids");
        if (!reasons.isArray() || !media.isArray() || media.size() > 10) throw invalid();
        boolean requiresReason = Set.of("Khong deu", "Tu dung thuoc").contains(adherence);
        if (requiresReason == reasons.isEmpty()) throw invalid();
        Set<String> uniqueReasons = new HashSet<>();
        for (JsonNode item : reasons) {
            if (!REASONS.contains(item.asString("")) || !uniqueReasons.add(item.asString())) throw invalid();
        }
        var output = json.createObjectNode().put("exam_id", examId.toString()).put("tuan_thu", adherence)
                .put("dap_ung", response).put("cau_hoi", Objects.requireNonNullElse(text(input, "cau_hoi"), ""));
        output.put("tac_dung_phu", text(input, "tac_dung_phu"));
        output.set("ly_do", reasons);
        output.set("attachment_ids", media);
        Set<Long> identifiers = new HashSet<>();
        for (JsonNode item : media) {
            Long attachment = id(item);
            if (!identifiers.add(attachment)) throw invalid();
            if (!jdbc.sql("SELECT EXISTS(SELECT FROM tepdinhkem WHERE ma_ho_so=? AND ma_tep_dinh_kem=?)")
                    .params(visit.getMedicalRecordId(), attachment).query(Boolean.class).single()) throw forbidden();
        }
        jdbc.sql("""
                INSERT INTO patient_exam_follow_up(exam_id,response) VALUES (?,cast(? AS jsonb))
                ON CONFLICT(exam_id) DO UPDATE SET response=excluded.response,updated_at=CURRENT_TIMESTAMP
                """).params(examId, output.toString()).update();
        jdbc.sql("DELETE FROM patient_exam_follow_up_attachment WHERE exam_id=?").param(examId).update();
        for (Long attachment : identifiers) {
            jdbc.sql("INSERT INTO patient_exam_follow_up_attachment(exam_id,attachment_id) VALUES (?,?)")
                    .params(examId, attachment).update();
        }
        return output;
    }

    private void apply(MedicalVisit visit, JsonNode input) {
        if (input.hasNonNull("ngay_kham")) visit.setVisitDate(date(input, "ngay_kham"));
        if (input.has("loai_phien_kham")) {
            String type = text(input, "loai_phien_kham");
            if (type == null || !TYPES.contains(type)) throw invalid();
            visit.setVisitType(type);
        }
        if (input.has("ma_phong_kham")) {
            JsonNode value = input.path("ma_phong_kham");
            Long roomId = value.isNull() ? null : id(value);
            if (roomId != null && !rooms.existsById(roomId)) throw new AppException(ErrorCode.ROOM_NOT_FOUND);
            visit.setClinicRoomId(roomId);
        }
        if (input.hasNonNull("luu_huyet_thanh")) visit.setSerumSampleStored(bool(input, "luu_huyet_thanh"));
        if (input.hasNonNull("sot")) visit.setFever(bool(input, "sot"));
        if (input.has("sot_nhiet_do_c")) {
            JsonNode temperature = input.path("sot_nhiet_do_c");
            if (temperature.isNull()) visit.setFeverTemperatureCelsius(null);
            else {
                if (!temperature.isNumber()) throw invalid();
                visit.setFeverTemperatureCelsius(temperature.decimalValue());
            }
        }
        if (!Boolean.TRUE.equals(visit.getFever())) visit.setFeverTemperatureCelsius(null);
        else if (visit.getFeverTemperatureCelsius() == null || visit.getFeverTemperatureCelsius().signum() <= 0
                || visit.getFeverTemperatureCelsius().compareTo(new BigDecimal("999.9")) > 0) throw invalid();
        if (input.has("ngay_hen_tai_kham")) visit.setFollowUpDate(date(input, "ngay_hen_tai_kham"));
        if (visit.getFollowUpDate() != null && visit.getFollowUpDate().isBefore(visit.getVisitDate())) throw invalid();
        if (input.has("tom_tat_buoi_kham")) visit.setVisitSummary(text(input, "tom_tat_buoi_kham"));
        if (input.has("huong_xu_tri_lan_sau")) visit.setNextVisitManagement(text(input, "huong_xu_tri_lan_sau"));
        if (input.has("dan_do")) visit.setInstructions(text(input, "dan_do"));
    }

    private Map<String, Object> describe(MedicalVisit visit, boolean detail) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("exam_id", visit.getMedicalVisitId().toString());
        data.put("record_id", visit.getMedicalRecordId().toString());
        data.put("loai_benh_an", visit.getMedicalRecordType());
        data.put("lan_kham_thu", visit.getVisitNumber());
        data.put("ngay_kham", visit.getVisitDate());
        data.put("loai_phien_kham", Objects.requireNonNullElse(visit.getVisitType(),
                visit.getVisitNumber() == 1 ? "Kham lan dau" : "Tai kham"));
        data.put("luu_huyet_thanh", Boolean.TRUE.equals(visit.getSerumSampleStored()));
        data.put("sot", Boolean.TRUE.equals(visit.getFever()));
        data.put("sot_nhiet_do_c", visit.getFeverTemperatureCelsius());
        data.put("ngay_hen_tai_kham", visit.getFollowUpDate());
        data.put("dan_do", visit.getInstructions());
        data.put("ma_bac_si", visit.getPhysicianId().toString());
        employees.findById(visit.getPhysicianId()).ifPresent(employee ->
                data.put("bac_si", Map.of("ma_bac_si", employee.getEmployeeId().toString(), "ho_ten", employee.getPerson().getFullName())));
        if (visit.getClinicRoomId() != null) {
            data.put("ma_phong_kham", visit.getClinicRoomId().toString());
            rooms.findById(visit.getClinicRoomId()).ifPresent(room -> data.put("phong_kham", Map.of(
                    "ma_phong_kham", room.getClinicRoomId().toString(), "ten_phong_kham", room.getName())));
        }
        if (!SecurityUtils.hasRole("BENH_NHAN")) {
            data.put("tom_tat_buoi_kham", visit.getVisitSummary());
            data.put("huong_xu_tri_lan_sau", visit.getNextVisitManagement());
            if (detail) {
                String table = "CAP".equals(visit.getMedicalRecordType()) ? "phienkhamcap" : "phienkhamman";
                jdbc.sql("SELECT to_jsonb(v)::text FROM " + table + " v WHERE v.ma_phien_kham=?")
                        .param(visit.getMedicalVisitId()).query(String.class).optional()
                        .ifPresent(value -> {
                            JsonNode clinical = json.readTree(value);
                            data.put("chi_tiet_lam_sang", clinical);
                            data.put("findings", findings(visit, clinical));
                        });
            }
        }
        return data;
    }

    private ObjectNode findings(MedicalVisit visit, JsonNode raw) {
        ObjectNode wire = ((ObjectNode) raw).deepCopy();
        wire.put("exam_id", visit.getMedicalVisitId().toString());
        if ("CAP".equals(visit.getMedicalRecordType())) {
            for (String group : List.of("da", "ho_hap", "tuan_hoan", "tieu_hoa")) {
                String old = "trieu_chung_" + group;
                String target = "da".equals(group) ? "trieu_chung_da_niem_mac" : old;
                wire.set(old + "_ghi_ro", raw.path(old));
                if (raw.hasNonNull("co_" + old)) wire.set(target, raw.path("co_" + old));
                else if (raw.hasNonNull(old)) wire.put(target, true);
                else wire.putNull(target);
            }
        } else {
            wire.set("phu_vi_tri_mat", raw.path("phu_mi_mat"));
            wire.set("phu_vi_tri_moi", raw.path("phu_moi"));
            wire.set("phu_vi_tri_luoi", raw.path("phu_luoi"));
            wire.set("phu_vi_tri_thanh_quan", raw.path("phu_thanh_quan"));
            if (raw.hasNonNull("phu_ban_tay") || raw.hasNonNull("phu_ban_chan")) {
                wire.put("phu_vi_tri_ban_tay_chan",
                        raw.path("phu_ban_tay").asBoolean(false) || raw.path("phu_ban_chan").asBoolean(false));
            }
            wire.set("phu_vi_tri_bo_phan_sinh_duc", raw.path("phu_sinh_duc"));
            wire.set("thoi_gian_ton_tai_phu_mach", raw.path("thoi_gian_ton_tai_phu_mach_khong_dung_thuoc"));
        }
        return wire;
    }

    private MedicalVisit scopedExam(Long id, boolean lock) {
        MedicalVisit visit = (lock ? visits.findForUpdate(id) : visits.findById(id))
                .orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND));
        authorize(visit.getMedicalRecord());
        return visit;
    }

    private void authorize(MedicalRecord record) {
        String role = SecurityUtils.getCurrentUser().getRoleName();
        if ("admin".equals(role)) return;
        if ("benh_nhan".equals(role) && personId().equals(record.getPatientId())) return;
        if ("bac_si".equals(role) && (record.getAssignedDoctorId() == null
                || record.getAssignedDoctorId().equals(SecurityUtils.getCurrentUserId()))) return;
        throw forbidden();
    }

    private Long doctorPerson(MedicalRecord record) {
        Long account = SecurityUtils.hasRole("ADMIN") && record.getAssignedDoctorId() != null
                ? record.getAssignedDoctorId() : SecurityUtils.getCurrentUserId();
        Long person = accounts.findActivePersonId(account).orElseThrow(ExamService::forbidden);
        if (!employees.existsById(person)) throw forbidden();
        return person;
    }

    private Long personId() { return accounts.findActivePersonId(SecurityUtils.getCurrentUserId()).orElseThrow(ExamService::forbidden); }
    private static void requireStaff() { if (!SecurityUtils.hasRole("ADMIN") && !SecurityUtils.hasRole("BAC_SI")) throw forbidden(); }
    private static Long id(JsonNode value) {
        String raw = value.asString("");
        if ((!value.isString() && !value.isIntegralNumber()) || !raw.matches("[1-9][0-9]{0,17}")) throw invalid();
        return Long.parseLong(raw);
    }
    private static String text(JsonNode input, String key) {
        JsonNode value = input.path(key);
        if (value.isNull() || value.isMissingNode()) return null;
        if (!value.isString()) throw invalid();
        return value.asString();
    }
    private static LocalDate date(JsonNode input, String key) {
        String value = text(input, key);
        if (value == null) return null;
        try { return LocalDate.parse(value); } catch (DateTimeParseException ex) { throw invalid(); }
    }
    private static boolean bool(JsonNode input, String key) {
        JsonNode value = input.path(key);
        if (!value.isBoolean()) throw invalid();
        return value.booleanValue();
    }
    private static AppException invalid() { return new AppException(ErrorCode.INVALID_PARAMETER_VALUE); }
    private static AppException forbidden() { return new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA); }
    private static AppException missingRecord() { return new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND); }
}
