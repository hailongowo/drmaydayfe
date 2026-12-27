package com.example.drmayday.features.form.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.FormAnswer;
import com.example.drmayday.entity.FormQuestion;
import com.example.drmayday.entity.FormSection;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.QuestionOption;
import com.example.drmayday.features.form.dto.AnswerItemRequest;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.FormQuestionRepository;
import com.example.drmayday.repository.FormSectionRepository;
import com.example.drmayday.repository.QuestionOptionRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.StringNode;

import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Checks answers against a form template and writes them. Used by creating a form record and by upserting answers,
 * so both apply the same rules. {@link #validate} writes nothing and reads only the template; {@link #write} stores
 * what {@code validate} resolved. Callers run both inside one transaction, so a request is all or nothing.
 *
 * <p>Answer shape per question type: see spec 0009, "Answer shape per type". A field the type does not use is an
 * error, never ignored. Answer contents are health data and are never logged.
 */
@Component
public class FormAnswerWriter {

    static final int MAX_TEXT_LENGTH = 10_000;
    private static final Pattern DATE_PATTERN = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");
    private static final String FK_QUESTION = "fk_cautraloi_cauhoimauphieu";
    private static final String FK_OPTION = "fk_cautraloi_luachoncauhoi";

    /** What {@link #write} does with one resolved item. */
    enum Action {
        /** Remove the stored answer, if any. */
        DELETE,
        /** Insert or overwrite with the resolved option, text and value. */
        UPSERT,
        /** An image question: create an empty row when missing, keep an existing row untouched. */
        ENSURE_EMPTY,
        /** A mix of text and image with no text: create an empty row, or keep the row and clear its text. */
        ENSURE_EMPTY_CLEAR_TEXT
    }

    /** An item that passed {@link #validate}, with the values to store. */
    public record ResolvedAnswer(String questionId, Action action, Long optionId, String text, JsonNode value) {
    }

    private final FormQuestionRepository questionRepository;
    private final FormSectionRepository sectionRepository;
    private final QuestionOptionRepository optionRepository;
    private final FormAnswerRepository answerRepository;
    private final FormLockSupport locks;

    public FormAnswerWriter(FormQuestionRepository questionRepository,
                            FormSectionRepository sectionRepository,
                            QuestionOptionRepository optionRepository,
                            FormAnswerRepository answerRepository,
                            FormLockSupport locks) {
        this.questionRepository = questionRepository;
        this.sectionRepository = sectionRepository;
        this.optionRepository = optionRepository;
        this.answerRepository = answerRepository;
        this.locks = locks;
    }

    /**
     * Checks every item against the template without writing. Items are checked in request order and the first
     * failing item decides the error: question in the template, then section allowed for a patient, then shape.
     */
    public List<ResolvedAnswer> validate(String templateId, List<AnswerItemRequest> items, boolean callerIsPatient) {
        if (items == null || items.isEmpty()) {
            return List.of();
        }
        Set<String> seen = new HashSet<>();
        for (AnswerItemRequest item : items) {
            if (!seen.add(item.questionId())) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE,
                        "Câu hỏi " + item.questionId() + " xuất hiện nhiều lần trong cùng một yêu cầu");
            }
        }

        // Share locks in id order, taken before any read of the questions or their choices, so an admin edit or
        // delete of a question (spec 0010) waits for this save and the other way round.
        // The 5 second timeout covers only these locks: the record and patient locks of the caller keep their own.
        Map<String, FormQuestion> questions = locks.translate(ErrorCode.ANSWER_INVALID, () -> {
            String previousTimeout = locks.currentLockTimeout();
            locks.startLockTimeout();
            List<FormQuestion> locked = questionRepository.lockAllForShare(new TreeSet<>(seen));
            locks.restoreLockTimeout(previousTimeout);
            return locked;
        }).stream().collect(Collectors.toMap(question -> question.getQuestionId(), question -> question));
        Set<Long> sectionIds = questions.values().stream()
                .map(question -> question.getSectionId())
                .collect(Collectors.toSet());
        Map<Long, FormSection> sections = new java.util.HashMap<>();
        for (FormSection section : sectionRepository.findAllById(sectionIds)) {
            sections.put(section.getSectionId(), section);
        }
        Set<String> choiceIds = questions.values().stream()
                .filter(q -> "radio".equals(q.getQuestionType()) || "checkbox".equals(q.getQuestionType()))
                .map(question -> question.getQuestionId()).collect(Collectors.toSet());
        Map<String, List<QuestionOption>> options = choiceIds.isEmpty() ? Map.of()
                : optionRepository.findByQuestionIdIn(choiceIds).stream()
                        .collect(Collectors.groupingBy(option -> option.getQuestionId()));

        List<ResolvedAnswer> resolved = new ArrayList<>(items.size());
        for (AnswerItemRequest item : items) {
            FormQuestion question = questions.get(item.questionId());
            FormSection section = question == null ? null : sections.get(question.getSectionId());
            if (question == null || section == null || !templateId.equals(section.getTemplateId())) {
                throw invalid(item.questionId(), "câu hỏi không tồn tại hoặc không thuộc mẫu phiếu của hồ sơ");
            }
            if (callerIsPatient && "doctor".equals(section.getFilledBy())) {
                throw new AppException(ErrorCode.FORM_SECTION_NOT_FOR_PATIENT);
            }
            resolved.add(resolve(question, options.getOrDefault(question.getQuestionId(), List.of()), item));
        }
        return resolved;
    }

    /** Stores resolved items for a record. Upserts per question; questions not in the list keep their answer. */
    public void write(MedicalRecord record, List<ResolvedAnswer> items, Long callerAccountId) {
        if (items.isEmpty()) {
            return;
        }
        List<String> questionIds = new ArrayList<>(items.size());
        for (ResolvedAnswer item : items) {
            questionIds.add(item.questionId());
        }
        Map<String, FormAnswer> existing = answerRepository
                .findByMedicalRecordIdAndQuestionIdIn(record.getMedicalRecordId(), questionIds).stream()
                .collect(Collectors.toMap(answer -> answer.getQuestionId(), answer -> answer));

        for (ResolvedAnswer item : items) {
            FormAnswer current = existing.get(item.questionId());
            switch (item.action()) {
                case DELETE -> {
                    if (current != null) {
                        answerRepository.delete(current);
                    }
                }
                case ENSURE_EMPTY -> {
                    if (current == null) {
                        answerRepository.save(newAnswer(record, item, callerAccountId));
                    }
                }
                case ENSURE_EMPTY_CLEAR_TEXT -> {
                    if (current == null) {
                        answerRepository.save(newAnswer(record, item, callerAccountId));
                    } else {
                        current.setAnswerText(null);
                        current.setAnsweredByAccountId(callerAccountId);
                    }
                }
                case UPSERT -> {
                    if (current == null) {
                        answerRepository.save(newAnswer(record, item, callerAccountId));
                    } else {
                        // All three value columns are replaced; the ones this type does not use become NULL.
                        current.setOptionId(item.optionId());
                        current.setAnswerText(item.text());
                        current.setAnswerValue(item.value());
                        current.setAnsweredByAccountId(callerAccountId);
                    }
                }
            }
        }
        try {
            answerRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            if (isForeignKeyViolationOn(ex, FK_QUESTION) || isForeignKeyViolationOn(ex, FK_OPTION)) {
                throw new AppException(ErrorCode.ANSWER_INVALID,
                        "Câu hỏi hoặc lựa chọn vừa bị xóa khỏi mẫu phiếu, hãy tải lại mẫu phiếu và thử lại");
            }
            throw ex;
        }
    }

    private static FormAnswer newAnswer(MedicalRecord record, ResolvedAnswer item, Long callerAccountId) {
        boolean empty = item.action() == Action.ENSURE_EMPTY || item.action() == Action.ENSURE_EMPTY_CLEAR_TEXT;
        return FormAnswer.builder()
                .medicalRecordId(record.getMedicalRecordId())
                .questionId(item.questionId())
                .optionId(empty ? null : item.optionId())
                .answerText(empty ? null : item.text())
                .answerValue(empty ? null : item.value())
                .answeredByAccountId(callerAccountId)
                .build();
    }

    // ── Shape rules per question type ──

    private ResolvedAnswer resolve(FormQuestion question, List<QuestionOption> options, AnswerItemRequest item) {
        String id = question.getQuestionId();
        JsonNode option = item.questionOptionId();
        JsonNode text = item.answerText();
        JsonNode value = item.answerValue();
        boolean noOption = absent(option);
        boolean noText = absent(text);
        boolean noValue = absent(value);

        return switch (question.getQuestionType()) {
            case "text" -> {
                requireNone(id, "câu hỏi dạng văn bản chỉ nhận answer_text", !noOption || !noValue);
                yield noText ? delete(id) : upsert(id, null, textOf(id, text), null);
            }
            case "date" -> {
                requireNone(id, "câu hỏi dạng ngày chỉ nhận answer_text", !noOption || !noValue);
                if (noText) {
                    yield delete(id);
                }
                String date = textOf(id, text);
                if (!DATE_PATTERN.matcher(date).matches()) {
                    throw invalid(id, "answer_text phải là ngày dạng yyyy-MM-dd");
                }
                try {
                    LocalDate.parse(date);
                } catch (RuntimeException ex) {
                    throw invalid(id, "answer_text không phải là một ngày có thật");
                }
                yield upsert(id, null, date, null);
            }
            case "number" -> {
                requireNone(id, "câu hỏi dạng số chỉ nhận answer_value", !noOption || !noText);
                if (noValue) {
                    yield delete(id);
                }
                if (!value.isNumber() || ((value.isDouble() || value.isFloat()) && !Double.isFinite(value.doubleValue()))) {
                    throw invalid(id, "answer_value phải là một số hợp lệ");
                }
                yield upsert(id, null, null, value);
            }
            case "radio" -> resolveRadio(id, options, option, text, value, noOption, noText, noValue);
            case "checkbox" -> resolveCheckbox(id, options, text, value, option, noOption, noText, noValue);
            case "image_upload" -> {
                requireNone(id, "câu hỏi tải ảnh không nhận giá trị nào", !noOption || !noText || !noValue);
                yield new ResolvedAnswer(id, Action.ENSURE_EMPTY, null, null, null);
            }
            case "mix_text_image" -> {
                requireNone(id, "câu hỏi văn bản kèm ảnh chỉ nhận answer_text", !noOption || !noValue);
                yield noText ? new ResolvedAnswer(id, Action.ENSURE_EMPTY_CLEAR_TEXT, null, null, null)
                        : upsert(id, null, textOf(id, text), null);
            }
            default -> throw invalid(id, "câu hỏi loại " + question.getQuestionType() + " không nhận câu trả lời");
        };
    }

    private ResolvedAnswer resolveRadio(String id, List<QuestionOption> options, JsonNode option, JsonNode text,
                                        JsonNode value, boolean noOption, boolean noText, boolean noValue) {
        requireNone(id, "câu hỏi chọn một không nhận answer_value", !noValue);
        if (noOption) {
            requireNone(id, "answer_text cần kèm một lựa chọn", !noText);
            return delete(id);
        }
        if (!option.isIntegralNumber() || !option.canConvertToLong()) {
            throw invalid(id, "question_option_id phải là một số nguyên");
        }
        long optionId = option.longValue();
        QuestionOption chosen = options.stream().filter(o -> o.getOptionId() == optionId).findFirst()
                .orElseThrow(() -> invalid(id, "lựa chọn " + optionId + " không thuộc câu hỏi này"));
        String extra = null;
        if (!noText) {
            requireNone(id, "lựa chọn này không cho nhập thêm văn bản", !Boolean.TRUE.equals(chosen.getAllowExtraText()));
            extra = textOf(id, text);
        }
        return upsert(id, chosen.getOptionId(), extra, StringNode.valueOf(chosen.getValue()));
    }

    private ResolvedAnswer resolveCheckbox(String id, List<QuestionOption> options, JsonNode text, JsonNode value,
                                           JsonNode option, boolean noOption, boolean noText, boolean noValue) {
        requireNone(id, "câu hỏi chọn nhiều không nhận question_option_id", !noOption);
        if (noValue) {
            requireNone(id, "answer_text cần kèm ít nhất một lựa chọn", !noText);
            return delete(id);
        }
        if (!value.isArray()) {
            throw invalid(id, "answer_value phải là một mảng các giá trị lựa chọn");
        }
        Map<String, QuestionOption> byValue = options.stream()
                .collect(Collectors.toMap(questionOption -> questionOption.getValue(), questionOption -> questionOption));
        Set<String> chosen = new LinkedHashSet<>();
        ArrayNode stored = JsonNodeFactory.instance.arrayNode();
        for (JsonNode element : value) {
            if (!element.isString()) {
                throw invalid(id, "mỗi phần tử của answer_value phải là một chuỗi");
            }
            String optionValue = element.stringValue();
            if (!byValue.containsKey(optionValue)) {
                throw invalid(id, "giá trị lựa chọn " + optionValue + " không thuộc câu hỏi này");
            }
            if (!chosen.add(optionValue)) {
                throw invalid(id, "giá trị lựa chọn " + optionValue + " bị lặp lại");
            }
            stored.add(optionValue);
        }
        String extra = null;
        if (!noText) {
            boolean allowed = chosen.stream().anyMatch(v -> Boolean.TRUE.equals(byValue.get(v).getAllowExtraText()));
            requireNone(id, "không lựa chọn nào được chọn cho nhập thêm văn bản", !allowed);
            extra = textOf(id, text);
        }
        return upsert(id, null, extra, stored);
    }

    // ── Helpers ──

    /** Absent means missing, JSON null, a blank string or an empty array. Anything else is present. */
    private static boolean absent(JsonNode node) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return true;
        }
        if (node.isString()) {
            return node.stringValue().isBlank();
        }
        return node.isArray() && node.isEmpty();
    }

    private static String textOf(String questionId, JsonNode node) {
        if (!node.isString()) {
            throw invalid(questionId, "answer_text phải là một chuỗi");
        }
        String text = node.stringValue();
        if (text.length() > MAX_TEXT_LENGTH) {
            throw invalid(questionId, "answer_text dài tối đa " + MAX_TEXT_LENGTH + " ký tự");
        }
        return text;
    }

    private static void requireNone(String questionId, String message, boolean violated) {
        if (violated) {
            throw invalid(questionId, message);
        }
    }

    private static ResolvedAnswer delete(String id) {
        return new ResolvedAnswer(id, Action.DELETE, null, null, null);
    }

    private static ResolvedAnswer upsert(String id, Long optionId, String text, JsonNode value) {
        return new ResolvedAnswer(id, Action.UPSERT, optionId, text, value);
    }

    private static AppException invalid(String questionId, String reason) {
        return new AppException(ErrorCode.ANSWER_INVALID, "Câu trả lời của câu hỏi " + questionId + " không hợp lệ: " + reason);
    }

    private static boolean isForeignKeyViolationOn(Throwable ex, String constraint) {
        for (Throwable t = ex; t != null; t = t.getCause()) {
            if (t instanceof SQLException sql && "23503".equals(sql.getSQLState())
                    && sql.getMessage() != null && sql.getMessage().contains(constraint)) {
                return true;
            }
            if (t.getCause() == t) {
                break;
            }
        }
        return false;
    }
}
