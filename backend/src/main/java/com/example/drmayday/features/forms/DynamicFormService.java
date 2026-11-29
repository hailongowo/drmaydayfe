package com.example.drmayday.features.forms;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.features.medicalrecord.dto.CreateMedicalRecordRequest;
import com.example.drmayday.features.medicalrecord.service.MedicalRecordService;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.RolePermissionRepository;
import com.example.drmayday.repository.UserAccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@Transactional
@RequiredArgsConstructor
public class DynamicFormService {
    private static final Set<String> VIEW_ROLES = Set.of("admin", "bac_si", "benh_nhan");
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final MedicalRecordRepository records;
    private final UserAccountRepository accounts;
    private final RolePermissionRepository permissions;
    private final MedicalRecordService medicalRecords;

    public List<Map<String, Object>> listIntakeRecords() {
        Long patient = intakePatient();
        return jdbc.sql("""
                SELECT h.ma_ho_so,h.trang_thai,t.template_code FROM hosobenhan h
                JOIN dynamic_form_record t ON t.record_id=h.ma_ho_so
                WHERE h.ma_benh_nhan=? AND t.template_code IN ('INTAKE_A','INTAKE_B')
                ORDER BY h.ma_ho_so DESC
                """).param(patient).query((rs, row) -> intakeResponse(rs.getLong(1), rs.getString(3), rs.getString(2))).list();
    }

    public Map<String, Object> createIntakeRecord(JsonNode request) {
        Long patient = intakePatient();
        String code = switch (required(request, "template_id")) {
            case "2", "INTAKE_A" -> "INTAKE_A";
            case "1", "INTAKE_B" -> "INTAKE_B";
            default -> throw invalid();
        };
        JsonNode template = read(code, true);
        if (!"1".equals(text(template, "is_active"))) throw forbidden();
        JsonNode classifications = request.path("answers");
        if (!classifications.isArray() || classifications.size() > 2) throw invalid();
        Set<String> seen = new HashSet<>();
        for (JsonNode answer : classifications) {
            String key = required(answer, "question_id");
            String value = required(answer, "answer_value");
            if (!seen.add(key)) throw invalid();
            boolean valid = switch (key) {
                case "Q_THOI_GIAN" -> value.equals("INTAKE_A".equals(code) ? "duoi_6_tuan" : "tu_6_tuan");
                case "Q_BIEU_HIEN" -> Set.of("san_phu", "phu_mach", "ca_hai").contains(value);
                default -> false;
            };
            if (!valid) throw invalid();
        }
        var body = new CreateMedicalRecordRequest();
        body.setPatientId(patient);
        body.setLoaiBenhAn("INTAKE_A".equals(code) ? "CAP" : "MAN");
        body.setTrangThai("draft");
        var created = medicalRecords.createMedicalRecord(body);
        jdbc.sql("INSERT INTO dynamic_form_record(record_id,template_code,snapshot) VALUES (?,?,cast(? AS jsonb))")
                .params(created.getRecordId(), code, template.toString()).update();
        return intakeResponse(created.getRecordId(), code, created.getTrangThai());
    }

    private Long intakePatient() {
        if (!SecurityUtils.hasRole("BENH_NHAN")) throw forbidden();
        return accounts.findActivePersonId(SecurityUtils.getCurrentUserId()).orElseThrow(DynamicFormService::forbidden);
    }

    private static Map<String, Object> intakeResponse(Long recordId, String code, String status) {
        boolean acute = "INTAKE_A".equals(code);
        return Map.of("record_id", recordId.toString(), "template_id", acute ? "2" : "1",
                "branch", acute ? "A" : "B", "trang_thai", status);
    }

    public List<JsonNode> list(String active, Long recordId) {
        checkReader();
        if (active != null && !Set.of("0", "1").contains(active)) throw invalid();
        if (SecurityUtils.hasRole("BENH_NHAN")) {
            if (recordId == null) return List.of();
            return List.of(templateForRecord(recordId, false));
        }
        return jdbc.sql("SELECT definition::text FROM dynamic_form_template ORDER BY code")
                .query(String.class).list().stream().map(json::readTree)
                .filter(template -> active == null || active.equals(text(template, "is_active"))).toList();
    }

    public JsonNode get(String code, Long recordId) {
        checkReader();
        if (recordId != null) {
            var assigned = templateForRecord(recordId, false);
            String assignedCode = text(assigned, "code_template");
            if (code.equals(assignedCode)
                    || "TMPL_URT_ACUTE".equals(code) && "INTAKE_A".equals(assignedCode)
                    || "TMPL_URT_CHRONIC".equals(code) && "INTAKE_B".equals(assignedCode)) return assigned;
            if (SecurityUtils.hasRole("BENH_NHAN")) throw forbidden();
        } else if (SecurityUtils.hasRole("BENH_NHAN")) {
            throw forbidden();
        }
        return read(code, false);
    }

    public JsonNode create(JsonNode input) {
        checkDesigner();
        String code = required(input, "code_template");
        if (!code.matches("[A-Za-z0-9_-]{1,80}")) throw invalid();
        ObjectNode result = json.createObjectNode().put("id", code).put("code_template", code)
                .put("created_at", now());
        setHeader(result, input);
        result.putArray("sections");
        int rows = jdbc.sql("INSERT INTO dynamic_form_template (code, definition) VALUES (?, cast(? AS jsonb)) ON CONFLICT DO NOTHING")
                .params(code, result.toString()).update();
        if (rows == 0) throw new AppException(ErrorCode.PATIENT_ALREADY_HAS_ACTIVE_RECORD, "Mã mẫu đã tồn tại");
        return result;
    }

    public JsonNode update(String code, JsonNode input) {
        checkDesigner();
        ObjectNode tree = read(code, true);
        if (!code.equals(required(input, "code_template"))) throw invalid();
        if (text(tree, "version").equals(required(input, "version"))) requireUnusedVersion(tree);
        setHeader(tree, input);
        save(tree);
        return tree;
    }

    public void delete(String code) {
        checkDesigner();
        read(code, true);
        if (jdbc.sql("SELECT EXISTS (SELECT FROM dynamic_form_record WHERE template_code=?)")
                .param(code).query(Boolean.class).single()) throw inUse();
        jdbc.sql("DELETE FROM dynamic_form_template WHERE code=?").param(code).update();
    }

    public JsonNode section(String templateCode, String id, JsonNode input) {
        checkDesigner();
        ObjectNode tree = templateCode != null ? read(templateCode, true) : findTree(id, false);
        requireUnusedVersion(tree);
        ArrayNode sections = (ArrayNode) tree.get("sections");
        ObjectNode section = id == null ? json.createObjectNode().put("section_id", nextId())
                .put("template_id", text(tree, "code_template")) : find(sections, "section_id", id);
        if (input == null) {
            sections.remove(index(sections, "section_id", id));
        } else {
            section.put("title", required(input, "title")).put("order", order(input))
                    .put("is_required", flag(input, "is_required"))
                    .put("filled_by", choice(input, "filled_by", Set.of("patient", "doctor", "patdoc")));
            if (id == null) {
                section.putArray("questions");
                sections.add(section);
            }
        }
        validateGraph(tree);
        save(tree);
        return section;
    }

    public JsonNode question(String sectionId, String id, JsonNode input) {
        checkDesigner();
        ObjectNode tree = findTree(id == null ? sectionId : id, id != null);
        requireUnusedVersion(tree);
        for (JsonNode section : tree.path("sections")) {
            ArrayNode questions = (ArrayNode) section.get("questions");
            int pos = id == null ? -1 : index(questions, "id", id);
            if (id == null ? sectionId.equals(text(section, "section_id")) : pos >= 0) {
                if (input == null) {
                    questions.remove(pos);
                    validateGraph(tree);
                    save(tree);
                    return null;
                }
                ObjectNode question = checkedQuestion(input, id == null ? nextId() : id, text(section, "section_id"));
                if (pos < 0) questions.add(question); else questions.set(pos, question);
                validateGraph(tree);
                save(tree);
                return question;
            }
        }
        throw missing();
    }

    public List<JsonNode> answers(Long recordId) {
        checkRecord(recordId, false);
        return jdbc.sql("""
                SELECT (value || jsonb_build_object(
                    'id',id,'medical_record_id',record_id,'question_id',question_id,'answered_by',answered_by,
                    'created_at',created_at,'updated_at',updated_at))::text
                FROM dynamic_form_answer WHERE record_id=? ORDER BY id
                """).param(recordId).query(String.class).list().stream().map(json::readTree).toList();
    }

    public int saveAnswers(Long recordId, JsonNode input) {
        var record = checkRecord(recordId, true);
        if (Set.of("completed", "cancelled").contains(record.getStatus())) throw forbidden();
        JsonNode answers = input.path("answers");
        if (!answers.isArray() || answers.isEmpty()) throw invalid();
        boolean pinned = hasSnapshot(recordId);
        String requested = text(input, "template_id");
        JsonNode tree = !pinned && !requested.isBlank() && !SecurityUtils.hasRole("BENH_NHAN")
                ? read(requested, true) : templateForRecord(recordId, true);
        if ((!requested.isBlank() && !requested.equals(text(tree, "code_template")))
                || (!text(input, "template_version").isBlank()
                    && !text(input, "template_version").equals(text(tree, "version")))) throw invalid();
        Map<String, JsonNode> assigned = new HashMap<>();
        for (JsonNode section : tree.path("sections")) {
            String filledBy = text(section, "filled_by");
            if ("patdoc".equals(filledBy) || (SecurityUtils.hasRole("BENH_NHAN")
                    ? "patient".equals(filledBy) : "doctor".equals(filledBy))) {
                for (JsonNode question : section.path("questions")) assigned.put(text(question, "question_id"), question);
            }
        }
        Map<String, JsonNode> current = new HashMap<>();
        for (JsonNode stored : answers(recordId)) current.put(text(stored, "question_id"), stored);
        Set<String> seen = new HashSet<>();
        for (JsonNode answer : answers) {
            String qid = required(answer, "question_id");
            if (!seen.add(qid)) throw invalid();
            if (!assigned.containsKey(qid)) throw forbidden();
            validateAnswer(assigned.get(qid), answer);
            current.put(qid, answer);
        }
        for (String qid : seen) {
            JsonNode question = assigned.get(qid);
            if (!visible(question, questions(tree), current)) throw invalid();
        }
        String code = required(tree, "code_template");
        boolean submitted = input.path("submit").asBoolean(false) && SecurityUtils.hasRole("BENH_NHAN")
                && code.startsWith("INTAKE_");
        if (submitted) {
            Map<String, JsonNode> graph = questions(tree);
            for (JsonNode question : assigned.values()) {
                if ("1".equals(text(question, "is_required"))
                        && !"system_output".equals(text(question, "intake_control"))
                        && visible(question, graph, current)
                        && !current.containsKey(text(question, "question_id"))) {
                    throw invalid();
                }
            }
        }
        if (!text(tree, "is_active").equals("1") && !pinned) throw forbidden();
        jdbc.sql("INSERT INTO dynamic_form_record (record_id, template_code, snapshot) VALUES (?, ?, cast(? AS jsonb)) ON CONFLICT DO NOTHING")
                .params(recordId, code, tree.toString()).update();
        for (JsonNode answer : answers) {
            String questionId = required(answer, "question_id");
            jdbc.sql("""
                    INSERT INTO dynamic_form_answer (record_id, question_id, answered_by, value)
                    VALUES (?, ?, ?, cast(? AS jsonb))
                    ON CONFLICT (record_id, question_id) DO UPDATE SET
                       answered_by=excluded.answered_by,value=excluded.value,updated_at=CURRENT_TIMESTAMP
                    """).params(recordId, questionId, SecurityUtils.getCurrentUserId(), answer.toString()).update();
            linkSubmittedImages(recordId, questionId, assigned.get(questionId), answer);
        }
        if (submitted && "draft".equals(record.getStatus())) {
            record.setStatus("pending");
        }
        return answers.size();
    }

    private void linkSubmittedImages(Long recordId, String questionId, JsonNode question, JsonNode answer) {
        JsonNode identifiers = answer.path("answer_value").path("attachment_ids");
        if (identifiers.isMissingNode() || identifiers.isNull()) return;
        if (!identifiers.isArray() || identifiers.size() > 10) throw invalid();
        String option = text(answer.path("answer_value"), "option_value");
        boolean allowsImages = "1".equals(text(question, "allow_image"));
        for (JsonNode candidate : question.path("options")) {
            if (option.equals(text(candidate, "option_value")) && "1".equals(text(candidate, "trigger_image_upload"))) {
                allowsImages = true;
            }
        }
        if (!allowsImages && !identifiers.isEmpty()) throw forbidden();
        for (JsonNode identifier : identifiers) {
            String value = identifier.asString("");
            if (!value.matches("[1-9][0-9]{0,17}")) throw invalid();
            boolean exists = jdbc.sql("SELECT EXISTS (SELECT FROM tepdinhkem WHERE ma_ho_so=? AND ma_tep_dinh_kem=?)")
                    .params(recordId, Long.parseLong(value)).query(Boolean.class).single();
            if (!exists) throw forbidden();
            jdbc.sql("""
                    INSERT INTO answer_image_link (answer_id, attachment_id, option_value)
                    SELECT id, ?, ? FROM dynamic_form_answer WHERE record_id=? AND question_id=?
                    ON CONFLICT DO NOTHING
                    """).params(Long.parseLong(value), option.isBlank() ? "answer" : option, recordId, questionId).update();
        }
    }

    private com.example.drmayday.entity.MedicalRecord checkRecord(Long id, boolean lock) {
        checkReader();
        var record = (lock ? records.findForUpdate(id) : records.findById(id))
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        Long userId = SecurityUtils.getCurrentUserId();
        if (SecurityUtils.hasRole("BENH_NHAN")
                && !accounts.findActivePersonId(userId).filter(record.getPatientId()::equals).isPresent()) throw forbidden();
        if (SecurityUtils.hasRole("BAC_SI") && record.getAssignedDoctorId() != null
                && !userId.equals(record.getAssignedDoctorId())) throw forbidden();
        return record;
    }

    private JsonNode templateForRecord(Long recordId, boolean lock) {
        var record = checkRecord(recordId, lock);
        return jdbc.sql("SELECT snapshot::text FROM dynamic_form_record WHERE record_id=?").param(recordId)
                .query(String.class).optional().map(json::readTree)
                .orElseGet(() -> read("CAP".equals(record.getMedicalRecordType()) ? "TMPL_URT_ACUTE" : "TMPL_URT_CHRONIC", lock));
    }

    private boolean hasSnapshot(Long recordId) {
        return jdbc.sql("SELECT EXISTS (SELECT FROM dynamic_form_record WHERE record_id=?)")
                .param(recordId).query(Boolean.class).single();
    }

    private void checkReader() {
        if (!VIEW_ROLES.contains(SecurityUtils.getCurrentUser().getRoleName())) throw forbidden();
    }

    private void checkDesigner() {
        if (SecurityUtils.hasRole("ADMIN")) return;
        Long roleId = SecurityUtils.getCurrentUser().getRoleId();
        if (SecurityUtils.hasRole("BAC_SI") && roleId != null && permissions.findPermissionsByRoleId(roleId).stream()
                .anyMatch(p -> "manage_templates".equals(p.getName()))) return;
        throw forbidden();
    }

    private void requireUnusedVersion(JsonNode tree) {
        boolean used = jdbc.sql("SELECT EXISTS (SELECT FROM dynamic_form_record WHERE template_code=? AND snapshot->>'version'=?)")
                .params(text(tree, "code_template"), text(tree, "version")).query(Boolean.class).single();
        if (used) throw inUse();
    }

    private ObjectNode read(String code, boolean lock) {
        return jdbc.sql("SELECT definition::text FROM dynamic_form_template WHERE code=?" + (lock ? " FOR UPDATE" : ""))
                .param(code).query(String.class).optional().map(value -> (ObjectNode) json.readTree(value))
                .orElseThrow(DynamicFormService::missing);
    }

    private ObjectNode findTree(String id, boolean question) {
        String contains = question
                ? "EXISTS (SELECT FROM jsonb_array_elements(s->'questions') AS q WHERE q->>'id'=?)"
                : "s->>'section_id'=?";
        return jdbc.sql("""
                SELECT definition::text FROM dynamic_form_template
                WHERE EXISTS (SELECT FROM jsonb_array_elements(definition->'sections') AS s WHERE
                """ + contains + ") FOR UPDATE").param(id).query(String.class).optional()
                .map(value -> (ObjectNode) json.readTree(value)).orElseThrow(DynamicFormService::missing);
    }

    private void save(ObjectNode tree) {
        tree.put("updated_at", now());
        jdbc.sql("UPDATE dynamic_form_template SET definition=cast(? AS jsonb) WHERE code=?")
                .params(tree.toString(), text(tree, "code_template")).update();
    }

    private String nextId() {
        return jdbc.sql("SELECT nextval('dynamic_form_item_id')").query(Long.class).single().toString();
    }

    private void setHeader(ObjectNode result, JsonNode input) {
        result.put("name", required(input, "name")).put("description", text(input, "description"))
                .put("version", required(input, "version")).put("is_active", flag(input, "is_active"))
                .put("updated_at", now());
    }

    private ObjectNode checkedQuestion(JsonNode input, String id, String sectionId) {
        String type = choice(input, "type_question", Set.of("radio", "checkbox", "text", "textarea", "number"));
        ObjectNode question = json.createObjectNode().put("id", id).put("section_id", sectionId)
                .put("question_id", required(input, "question_id")).put("question_text", required(input, "question_text"))
                .put("type_question", type).put("order", order(input)).put("allow_image", flag(input, "allow_image"))
                .put("is_required", flag(input, "is_required")).put("placeholder", text(input, "placeholder"))
                .put("help_text", text(input, "help_text"));
        for (String key : List.of("parent_question_id", "show_if_answer")) {
            if (text(input, key).isBlank()) question.putNull(key); else question.put(key, text(input, key));
        }
        Set<String> values = new HashSet<>();
        ArrayNode options = question.putArray("options");
        if (!input.path("options").isArray()) throw invalid();
        for (JsonNode option : input.path("options")) {
            String value = required(option, "option_value");
            if (!values.add(value)) throw invalid();
            options.addObject().put("id", nextId()).put("option_text", required(option, "option_text"))
                    .put("option_value", value).put("order", order(option))
                    .put("trigger_image_upload", flag(option, "trigger_image_upload"));
        }
        if (Set.of("radio", "checkbox").contains(type) != !options.isEmpty()) throw invalid();
        return question;
    }

    private static void validateGraph(JsonNode tree) {
        Map<String, JsonNode> questions = questions(tree);
        for (String qid : questions.keySet()) {
            Set<String> visited = new HashSet<>();
            for (String id = qid; !id.isBlank(); id = text(questions.get(id), "parent_question_id")) {
                if (!visited.add(id) || !questions.containsKey(id)) throw invalid();
                JsonNode question = questions.get(id);
                if (text(question, "parent_question_id").isBlank() != text(question, "show_if_answer").isBlank()) {
                    throw invalid();
                }
            }
        }
    }

    private static Map<String, JsonNode> questions(JsonNode tree) {
        Map<String, JsonNode> questions = new HashMap<>();
        for (JsonNode section : tree.path("sections")) {
            for (JsonNode question : section.path("questions")) {
                if (questions.put(required(question, "question_id"), question) != null) throw invalid();
            }
        }
        return questions;
    }

    private static void validateAnswer(JsonNode question, JsonNode answer) {
        String control = text(question, "intake_control");
        if ("photo_upload".equals(control)) {
            if (answer.path("answer_value").path("attachment_ids").isEmpty()) throw invalid();
            return;
        }
        if ("matrix_table".equals(control)) {
            JsonNode rows = answer.path("answer_value").path("matrix_rows");
            if (!rows.isArray() || rows.isEmpty() || rows.size() > 100) throw invalid();
            for (JsonNode row : rows) {
                if (!row.isObject()) throw invalid();
                for (JsonNode field : row.values()) {
                    if (!field.isString() || field.asString().length() > 2048) throw invalid();
                }
            }
            return;
        }
        if ("system_output".equals(control)) throw invalid();
        String type = text(question, "type_question");
        if ("radio".equals(type)) {
            JsonNode optionId = answer.path("question_option_id");
            if (!optionId.isIntegralNumber()) throw invalid();
            for (JsonNode option : question.path("options")) {
                if (text(option, "id").equals(optionId.asString())) return;
            }
            throw invalid();
        }
        if ("checkbox".equals(type)) {
            JsonNode values = answer.path("answer_value").path("selected_values");
            if (!values.isArray()) throw invalid();
            Set<String> allowed = new HashSet<>();
            for (JsonNode option : question.path("options")) allowed.add(text(option, "option_value"));
            for (JsonNode value : values) if (!value.isString() || !allowed.contains(value.asString())) throw invalid();
            return;
        }
        String value = required(answer, "answer_text");
        if ("number".equals(type) && !value.matches("-?[0-9]+(?:[.,][0-9]+)?")) throw invalid();
    }

    private boolean visible(JsonNode question, Map<String, JsonNode> questions, Map<String, JsonNode> answers) {
        String parent = text(question, "parent_question_id");
        if (parent.isBlank()) return true;
        JsonNode parentQuestion = questions.get(parent);
        JsonNode parentAnswer = answers.get(parent);
        if (parentQuestion == null || parentAnswer == null || !visible(parentQuestion, questions, answers)) return false;
        String condition = text(question, "show_if_answer");
        Set<String> candidates = new HashSet<>();
        candidates.add(text(parentAnswer, "answer_text"));
        for (JsonNode option : parentQuestion.path("options")) {
            if (text(option, "id").equals(parentAnswer.path("question_option_id").asString(""))) {
                candidates.add(text(option, "option_value"));
            }
        }
        for (JsonNode value : parentAnswer.path("answer_value").path("selected_values")) {
            candidates.add(value.asString(""));
        }
        if (condition.startsWith("{") || condition.startsWith("[") || condition.startsWith("\"")) {
            try {
                JsonNode parsed = json.readTree(condition);
                JsonNode set = parsed.isArray() ? parsed : parsed.path("in");
                if (set.isArray()) {
                    for (JsonNode item : set) if (candidates.contains(item.asString(""))) return true;
                    return false;
                }
                if (parsed.isString()) return candidates.contains(parsed.asString());
                if (parsed.path("equals").isString()) return candidates.contains(parsed.path("equals").asString());
                if (parsed.path("includes").isString()) return candidates.contains(parsed.path("includes").asString());
            } catch (tools.jackson.core.JacksonException ignored) {
                return candidates.contains(condition);
            }
        }
        return candidates.contains(condition);
    }

    private static ObjectNode find(ArrayNode list, String key, String id) {
        int pos = index(list, key, id);
        if (pos < 0) throw missing();
        return (ObjectNode) list.get(pos);
    }

    private static int index(ArrayNode list, String key, String id) {
        for (int i = 0; i < list.size(); i++) if (id.equals(text(list.get(i), key))) return i;
        return -1;
    }

    private static String order(JsonNode input) {
        String value = required(input, "order");
        if (!value.matches("[1-9][0-9]{0,8}")) throw invalid();
        return value;
    }

    private static String flag(JsonNode input, String field) {
        return choice(input, field, Set.of("0", "1"));
    }

    private static String choice(JsonNode input, String field, Set<String> choices) {
        String value = required(input, field);
        if (!choices.contains(value)) throw invalid();
        return value;
    }

    private static String required(JsonNode input, String field) {
        String value = text(input, field).strip();
        if (value.isEmpty()) throw invalid();
        return value;
    }

    private static String text(JsonNode input, String field) {
        return input.path(field).isString() ? input.path(field).asString() : "";
    }

    private static String now() { return OffsetDateTime.now().toString(); }
    private static AppException invalid() { return new AppException(ErrorCode.INVALID_PARAMETER_VALUE); }
    private static AppException forbidden() { return new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA); }
    private static AppException missing() { return new AppException(ErrorCode.TEMPLATE_NOT_FOUND); }
    private static AppException inUse() { return new AppException(ErrorCode.MEDICAL_RECORD_HAS_CHILD_DATA, "Mẫu đang được hồ sơ sử dụng"); }
}
