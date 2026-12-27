package com.example.drmayday.features.form.service;

import com.example.drmayday.common.dto.PageResponse;
import com.example.drmayday.features.form.dto.CreateQuestionRequest;
import com.example.drmayday.features.form.dto.CreateSectionRequest;
import com.example.drmayday.features.form.dto.CreateTemplateRequest;
import com.example.drmayday.features.form.dto.QuestionResponse;
import com.example.drmayday.features.form.dto.SectionResponse;
import com.example.drmayday.features.form.dto.TemplateResponse;
import com.example.drmayday.features.form.dto.TemplateTreeResponse;
import com.example.drmayday.features.form.dto.UpdateQuestionRequest;
import com.example.drmayday.features.form.dto.UpdateSectionRequest;
import com.example.drmayday.features.form.dto.UpdateTemplateRequest;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.FormQuestion;
import com.example.drmayday.entity.FormSection;
import com.example.drmayday.entity.FormTemplate;
import com.example.drmayday.entity.QuestionOption;
import com.example.drmayday.features.form.dto.CreateOptionRequest;
import com.example.drmayday.features.form.dto.SectionTreeResponse;
import com.example.drmayday.features.form.dto.UpdateOptionRequest;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.FormQuestionRepository;
import com.example.drmayday.repository.FormSectionRepository;
import com.example.drmayday.repository.FormTemplateRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.QuestionOptionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class FormTemplateService {


    private static final Logger log = LoggerFactory.getLogger(FormTemplateService.class);

    private static final int TEMPLATE_ID_MAX = 100;
    private static final int QUESTION_ID_MAX = 50;
    private static final int MAX_PAGE_SIZE = 100;
    private static final String RESERVED_TEMPLATE_ID = "all";
    private static final Set<String> FILLED_BY = Set.of("patient", "doctor", "both");
    private static final Set<String> QUESTION_TYPES = Set.of(
            "text", "number", "date", "radio", "checkbox",
            "image_upload", "label", "group_questions", "mix_text_image");
    private static final Set<String> NOT_REQUIRED_TYPES = Set.of("label", "group_questions");

    private final FormTemplateRepository templateRepository;
    private final FormSectionRepository sectionRepository;
    private final FormQuestionRepository questionRepository;
    private final QuestionOptionRepository optionRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final FormAnswerRepository answerRepository;
    private final FormLockSupport locks;

    public FormTemplateService(FormTemplateRepository templateRepository,
                                   FormSectionRepository sectionRepository,
                                   FormQuestionRepository questionRepository,
                                   QuestionOptionRepository optionRepository,
                                   MedicalRecordRepository medicalRecordRepository,
                                   FormAnswerRepository answerRepository,
                                   FormLockSupport locks) {
        this.templateRepository = templateRepository;
        this.sectionRepository = sectionRepository;
        this.questionRepository = questionRepository;
        this.optionRepository = optionRepository;
        this.medicalRecordRepository = medicalRecordRepository;
        this.answerRepository = answerRepository;
        this.locks = locks;
    }

    /** TEMPLATES_CREATE_TEMPLATE - Creates an empty form template. */
    @Transactional
    public TemplateResponse createTemplate(CreateTemplateRequest request) {
        String id = request.codeTemplate().trim();
        validateId(id, TEMPLATE_ID_MAX, "Mã mẫu phiếu");
        if (RESERVED_TEMPLATE_ID.equals(id)) {
            throw invalid("Mã mẫu phiếu không được là \"all\"");
        }
        String version = request.version() == null ? "1.0" : request.version().trim();
        if (version.isEmpty()) {
            throw invalid("Phiên bản mẫu phiếu không được để trống");
        }
        if (templateRepository.existsById(id)) {
            throw new AppException(ErrorCode.TEMPLATE_CODE_ALREADY_EXISTS);
        }
        FormTemplate template = FormTemplate.builder()
                .templateId(id)
                .name(request.name().trim())
                .description(blankToNull(request.description()))
                .version(version)
                .active(request.active() == null || request.active())
                .build();
        try {
            template = templateRepository.saveAndFlush(template);
        } catch (DataIntegrityViolationException exception) {
            if (hasConstraint(exception, "pk_mauphieukham")) {
                throw new AppException(ErrorCode.TEMPLATE_CODE_ALREADY_EXISTS);
            }
            throw exception;
        }
        log.info("Account {} created form template {}", callerId(), id);
        return TemplateResponse.from(template);
    }

    /** TEMPLATES_GET_LIST_TEMPLATES - Lists templates, newest first, optionally only active or inactive ones. */
    @Transactional(readOnly = true)
    public PageResponse<TemplateResponse> listTemplates(Boolean active, int page, int limit) {
        if (page < 1) {
            throw invalid("Số trang phải từ 1 trở lên");
        }
        if (limit < 1 || limit > MAX_PAGE_SIZE) {
            throw invalid("Số bản ghi mỗi trang phải từ 1 đến " + MAX_PAGE_SIZE);
        }
        Sort sort = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("templateId"));
        return PageResponse.of(templateRepository.findFiltered(active, PageRequest.of(page - 1, limit, sort)),
                TemplateResponse::from);
    }

    /** TEMPLATES_UPDATE_TEMPLATE - Edits name, description, version or the active flag. Never touches the tree. */
    @Transactional
    public TemplateResponse updateTemplate(String templateId, UpdateTemplateRequest request) {
        FormTemplate template = templateRepository.findById(templateId)
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_NOT_FOUND));
        if (request.name() != null) {
            String name = request.name().trim();
            if (name.isEmpty()) {
                throw invalid("Tên mẫu phiếu không được để trống");
            }
            template.setName(name);
        }
        if (request.description() != null) {
            template.setDescription(blankToNull(request.description()));
        }
        if (request.version() != null) {
            String version = request.version().trim();
            if (version.isEmpty()) {
                throw invalid("Phiên bản mẫu phiếu không được để trống");
            }
            template.setVersion(version);
        }
        if (request.active() != null) {
            template.setActive(request.active());
        }
        template = templateRepository.saveAndFlush(template);
        log.info("Account {} updated form template {}", callerId(), templateId);
        return TemplateResponse.from(template);
    }

    /**
     * TEMPLATES_DELETE_TEMPLATE - Deletes an unused template. The database cascades to sections, questions and
     * options. A template with medical records is refused, and so is one whose questions already have answers.
     */
    @Transactional
    public void deleteTemplate(String templateId) {
        if (!templateRepository.existsById(templateId)) {
            throw new AppException(ErrorCode.TEMPLATE_NOT_FOUND);
        }
        if (medicalRecordRepository.existsByTemplateId(templateId)) {
            throw new AppException(ErrorCode.TEMPLATE_IN_USE);
        }
        try {
            templateRepository.deleteById(templateId);
            templateRepository.flush();
        } catch (DataIntegrityViolationException exception) {
            // A record or answer appeared after the check, the foreign keys are the last guard.
            if (hasConstraint(exception, "fk_hosobenhan") || hasConstraint(exception, "fk_cautraloi")) {
                throw new AppException(ErrorCode.TEMPLATE_IN_USE);
            }
            throw exception;
        }
        log.info("Account {} deleted form template {}", callerId(), templateId);
    }

    /** TEMPLATES_CREATE_SECTION - Adds a section to a template, also an inactive or used one. */
    @Transactional
    public SectionResponse createSection(String templateId, CreateSectionRequest request) {
        if (!templateRepository.existsById(templateId)) {
            throw new AppException(ErrorCode.TEMPLATE_NOT_FOUND);
        }
        String filledBy = request.filledBy() == null ? "both" : request.filledBy();
        if (!FILLED_BY.contains(filledBy)) {
            throw invalid("Người điền phải là patient, doctor hoặc both");
        }
        FormSection section = FormSection.builder()
                .templateId(templateId)
                .title(request.title().trim())
                .displayOrder(request.order())
                .required(request.required() != null && request.required())
                .filledBy(filledBy)
                .build();
        section = sectionRepository.saveAndFlush(section);
        log.info("Account {} created section {} in template {}", callerId(), section.getSectionId(), templateId);
        return SectionResponse.from(section);
    }

    /** TEMPLATES_CREATE_QUESTION - Adds a question and its options in one transaction. */
    @Transactional
    public QuestionResponse createQuestion(Long sectionId, CreateQuestionRequest request) {
        return locks.translate(ErrorCode.QUESTION_HAS_ANSWERS, () -> applyQuestionCreate(sectionId, request));
    }

    private QuestionResponse applyQuestionCreate(Long sectionId, CreateQuestionRequest request) {
        locks.startLockTimeout();
        if (blankToNull(request.parentQuestionId()) != null) {
            // A question with a parent changes the parent chains of its template, so it takes the template lock first.
            String templateId = sectionRepository.findTemplateIdBySectionId(sectionId)
                    .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_SECTION_NOT_FOUND));
            locks.lockTemplate(templateId);
        }
        // Share lock: a question can't be added to a section that sec03 is deleting.
        FormSection section = sectionRepository.lockForShare(sectionId)
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_SECTION_NOT_FOUND));

        String questionId = request.questionId().trim();
        validateId(questionId, QUESTION_ID_MAX, "Mã câu hỏi");

        String type = request.typeQuestion();
        boolean required = request.required() != null && request.required();
        checkTypeAndRequired(type, required);
        List<CreateOptionRequest> optionRequests = request.options() == null ? List.of() : request.options();
        validateOptions(type, optionRequests.stream().map(o -> o.optionValue().trim()).toList());
        JsonNode showIf = jsonObjectOrNull(request.showIfAnswer(), "show_if_answer");
        JsonNode conditionRules = jsonObjectOrNull(request.conditionRules(), "condition_rules");

        String parentId = blankToNull(request.parentQuestionId());
        if (parentId != null) {
            parentId = parentId.trim();
            checkParent(parentId, section);
        }
        if (questionRepository.existsById(questionId)) {
            throw new AppException(ErrorCode.QUESTION_ID_ALREADY_EXISTS);
        }

        FormQuestion question = FormQuestion.builder()
                .questionId(questionId)
                .sectionId(sectionId)
                .content(request.questionText().trim())
                .questionType(type)
                .placeholder(blankToNull(request.placeholder()))
                .displayOrder(request.order())
                .required(required)
                .parentQuestionId(parentId)
                .displayCondition(showIf)
                .conditionRule(conditionRules)
                .helpText(blankToNull(request.helpText()))
                .allowPhoto(request.allowImage() != null && request.allowImage())
                .build();
        try {
            question = questionRepository.saveAndFlush(question);
        } catch (DataIntegrityViolationException exception) {
            if (hasConstraint(exception, "pk_cauhoimauphieu")) {
                throw new AppException(ErrorCode.QUESTION_ID_ALREADY_EXISTS);
            }
            throw exception;
        }

        List<QuestionOption> options = new ArrayList<>();
        for (CreateOptionRequest o : optionRequests) {
            options.add(QuestionOption.builder()
                    .questionId(questionId)
                    .label(o.optionText().trim())
                    .value(o.optionValue().trim())
                    .displayOrder(o.order())
                    .allowExtraText(o.hasTextInput() != null && o.hasTextInput())
                    .requiresPhoto(o.triggerImageUpload() != null && o.triggerImageUpload())
                    .photoLabel(blankToNull(o.imageUploadLabel()))
                    .build());
        }
        List<QuestionOption> savedOptions = new ArrayList<>(
                options.isEmpty() ? List.of() : optionRepository.saveAllAndFlush(options));
        savedOptions.sort(optionOrder());
        log.info("Account {} created question {} in section {}", callerId(), questionId, sectionId);
        return QuestionResponse.from(question, savedOptions);
    }

    /**
     * TEMPLATES_UPDATE_SECTION - Edits title, order, required flag or who fills the section. Absent fields are kept,
     * an explicit null is refused. Allowed on used templates and on answered sections: existing answers stay as
     * they are and a changed {@code filled_by} only applies to later answer writes.
     */
    @Transactional
    public SectionResponse updateSection(Long sectionId, UpdateSectionRequest request) {
        for (String field : List.of("title", "order", "is_required", "filled_by")) {
            if (request.has(field) && isNullField(request, field)) {
                throw invalid("Trường " + field + " không được để null");
            }
        }
        String title = null;
        if (request.has("title")) {
            title = request.getTitle().trim();
            if (title.isEmpty()) {
                throw invalid("Tiêu đề phần không được để trống");
            }
        }
        String newTitle = title;
        return locks.translate(ErrorCode.SECTION_HAS_ANSWERS, () -> {
            locks.startLockTimeout();
            FormSection section = sectionRepository.lockForUpdate(sectionId)
                    .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_SECTION_NOT_FOUND));
            if (request.has("filled_by") && !FILLED_BY.contains(request.getFilledBy())) {
                throw invalid("Người điền phải là patient, doctor hoặc both");
            }
            if (newTitle != null) {
                section.setTitle(newTitle);
            }
            if (request.has("order")) {
                section.setDisplayOrder(request.getOrder());
            }
            if (request.has("is_required")) {
                section.setRequired(request.getRequired());
            }
            if (request.has("filled_by")) {
                section.setFilledBy(request.getFilledBy());
            }
            FormSection saved = sectionRepository.saveAndFlush(section);
            log.info("Account {} updated section {}", callerId(), sectionId);
            return SectionResponse.from(saved);
        });
    }

    private static boolean isNullField(UpdateSectionRequest request, String field) {
        return switch (field) {
            case "title" -> request.getTitle() == null;
            case "order" -> request.getOrder() == null;
            case "is_required" -> request.getRequired() == null;
            default -> request.getFilledBy() == null;
        };
    }

    /**
     * TEMPLATES_UPDATE_QUESTION - Edits a question and, when {@code options} is sent, its whole list of choices in one
     * transaction. Absent fields are kept; an explicit null clears the optional ones. Refuses anything that would
     * change the meaning of an existing answer: a new type, a new value on a kept choice, or removing a choice that
     * an answer uses. The question row is locked first, so an answer write and this edit never interleave.
     */
    @Transactional
    public QuestionResponse updateQuestion(String questionId, UpdateQuestionRequest request) {
        for (String field : List.of("question_text", "type_question", "order", "is_required", "allow_image")) {
            if (request.has(field) && isNullField(request, field)) {
                throw invalid("Trường " + field + " không được để null");
            }
        }
        return locks.translate(ErrorCode.QUESTION_HAS_ANSWERS, () -> applyQuestionUpdate(questionId, request));
    }

    private QuestionResponse applyQuestionUpdate(String questionId, UpdateQuestionRequest request) {
        locks.startLockTimeout();
        String parentId = request.has("parent_question_id") ? blankToNull(request.getParentQuestionId()) : null;
        if (parentId != null) {
            parentId = parentId.trim();
        }
        String templateId = null;
        if (parentId != null) {
            // Parent changes serialize per template. The template id is read as a plain value, before any lock.
            templateId = questionRepository.findTemplateIdByQuestionId(questionId)
                    .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND));
            locks.lockTemplate(templateId);
        }
        FormQuestion question = questionRepository.lockForUpdate(questionId)
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND));
        List<QuestionOption> existing = new ArrayList<>(optionRepository.findByQuestionId(questionId));
        existing.sort(optionOrder());
        Map<Long, QuestionOption> existingById = existing.stream()
                .collect(Collectors.toMap(option -> option.getOptionId(), option -> option));
        List<UpdateOptionRequest> requested = request.has("options") ? request.getOptions() : null;

        Set<Long> keptIds = new HashSet<>();
        if (requested != null) {
            for (UpdateOptionRequest element : requested) {
                if (element.id() == null) {
                    continue;
                }
                if (!existingById.containsKey(element.id())) {
                    throw invalid("Lựa chọn " + element.id() + " không thuộc câu hỏi này");
                }
                if (!keptIds.add(element.id())) {
                    throw invalid("Lựa chọn " + element.id() + " bị lặp lại trong danh sách");
                }
            }
        }

        // The question as it would be after the edit, checked with the same rules as create.
        String newText = null;
        if (request.has("question_text")) {
            newText = request.getQuestionText().trim();
            if (newText.isEmpty()) {
                throw invalid("Nội dung câu hỏi không được để trống");
            }
        }
        String type = request.has("type_question") ? request.getTypeQuestion() : question.getQuestionType();
        boolean required = request.has("is_required") ? request.getRequired() : Boolean.TRUE.equals(question.getRequired());
        checkTypeAndRequired(type, required);
        List<String> finalValues;
        if (requested != null) {
            finalValues = requested.stream().map(o -> o.optionValue().trim()).toList();
        } else {
            finalValues = new ArrayList<>();
            for (QuestionOption option : existing) {
                if (option != null) {
                    finalValues.add(option.getValue());
                }
            }
        }
        validateOptions(type, finalValues);
        JsonNode showIf = request.has("show_if_answer")
                ? jsonObjectOrNull(request.getShowIfAnswer(), "show_if_answer") : question.getDisplayCondition();
        JsonNode conditionRules = request.has("condition_rules")
                ? jsonObjectOrNull(request.getConditionRules(), "condition_rules") : question.getConditionRule();

        if (request.has("parent_question_id") && parentId != null
                && !parentId.equals(question.getParentQuestionId())) {
            checkNewParent(question, templateId, parentId);
        }

        // Rules that protect existing answers. All the native queries run before any entity changes.
        boolean answered = answerRepository.existsByQuestionId(questionId);
        if (answered && !type.equals(question.getQuestionType())) {
            throw new AppException(ErrorCode.QUESTION_HAS_ANSWERS,
                    "Câu hỏi đã có câu trả lời nên không đổi được loại câu hỏi");
        }
        if (answered && requested != null) {
            for (UpdateOptionRequest element : requested) {
                if (element.id() != null && !element.optionValue().trim().equals(existingById.get(element.id()).getValue())) {
                    throw new AppException(ErrorCode.QUESTION_HAS_ANSWERS,
                            "Câu hỏi đã có câu trả lời nên không đổi được giá trị của lựa chọn " + element.id());
                }
            }
        }
        List<QuestionOption> dropped = requested == null ? List.of()
                : existing.stream().filter(o -> !keptIds.contains(o.getOptionId())).toList();
        if (answered && !dropped.isEmpty()) {
            // The query is ordered by choice id, so the first dropped id in use is the lowest one (D30).
            Set<Long> droppedIds = dropped.stream().map(o -> o.getOptionId()).collect(Collectors.toSet());
            answerRepository.findUsedOptionIds(questionId).stream().filter(droppedIds::contains).findFirst()
                    .ifPresent(id -> {
                        throw new AppException(ErrorCode.OPTION_IN_USE, "Lựa chọn " + existingById.get(id).getValue()
                                + " đã được dùng trong câu trả lời nên không xóa được");
                    });
        }

        // Write.
        if (newText != null) {
            question.setContent(newText);
        }
        if (request.has("type_question")) {
            question.setQuestionType(type);
        }
        if (request.has("placeholder")) {
            question.setPlaceholder(blankToNull(request.getPlaceholder()));
        }
        if (request.has("order")) {
            question.setDisplayOrder(request.getOrder());
        }
        if (request.has("is_required")) {
            question.setRequired(required);
        }
        if (request.has("parent_question_id")) {
            question.setParentQuestionId(parentId);
        }
        if (request.has("show_if_answer")) {
            question.setDisplayCondition(showIf);
        }
        if (request.has("condition_rules")) {
            question.setConditionRule(conditionRules);
        }
        if (request.has("help_text")) {
            question.setHelpText(blankToNull(request.getHelpText()));
        }
        if (request.has("allow_image")) {
            question.setAllowPhoto(request.getAllowImage());
        }

        List<QuestionOption> finalOptions = new ArrayList<>(existing);
        int inserted = 0;
        int updated = 0;
        try {
            if (requested == null) {
                questionRepository.flush();
            } else {
                finalOptions = writeOptions(questionId, existing, dropped, requested);
                inserted = (int) requested.stream().filter(o -> o.id() == null).count();
                updated = keptIds.size();
            }
        } catch (DataIntegrityViolationException exception) {
            if (hasConstraint(exception, "uq_luachoncauhoi_cauhoi_gia_tri")) {
                throw invalid("Danh sách lựa chọn có giá trị bị trùng");
            }
            throw exception;
        }
        finalOptions.sort(optionOrder());
        log.info("Account {} updated question {} (choices: {} inserted, {} updated, {} deleted)",
                callerId(), questionId, inserted, updated, dropped.size());
        return QuestionResponse.from(question, finalOptions);
    }

    /**
     * Writes the final list of choices in four steps, each flushed before the next, so no unique key on the choice
     * value fires halfway: (1) delete the dropped choices; (2) give every kept choice whose value changes a temporary
     * value, so two choices can swap values (Postgres checks that unique key per row, not at commit); (3) set the
     * final fields on every kept choice; (4) insert the new choices last, because identity ids insert at persist time
     * and would otherwise run before the deletes. Value changes only happen on unanswered questions, so no answer ever
     * refers to a temporary value.
     */
    private List<QuestionOption> writeOptions(String questionId, List<QuestionOption> existing,
                                              List<QuestionOption> dropped, List<UpdateOptionRequest> requested) {
        optionRepository.deleteAll(dropped);
        optionRepository.flush();

        Map<Long, QuestionOption> existingById = new java.util.HashMap<>();
        for (QuestionOption option : existing) {
            existingById.put(option.getOptionId(), option);
        }
        boolean anyValueChanged = false;
        for (UpdateOptionRequest element : requested) {
            if (element.id() == null) {
                continue;
            }
            QuestionOption option = existingById.get(element.id());
            if (!element.optionValue().trim().equals(option.getValue())) {
                // At most 50 characters: "~tmp~" plus 32 hex digits. Real values can't collide with it.
                option.setValue("~tmp~" + UUID.randomUUID().toString().replace("-", ""));
                anyValueChanged = true;
            }
        }
        if (anyValueChanged) {
            optionRepository.flush();
        }

        List<QuestionOption> result = new ArrayList<>();
        List<QuestionOption> fresh = new ArrayList<>();
        for (UpdateOptionRequest element : requested) {
            if (element.id() == null) {
                fresh.add(QuestionOption.builder()
                        .questionId(questionId)
                        .label(element.optionText().trim())
                        .value(element.optionValue().trim())
                        .displayOrder(element.order())
                        .allowExtraText(Boolean.TRUE.equals(element.hasTextInput()))
                        .requiresPhoto(Boolean.TRUE.equals(element.triggerImageUpload()))
                        .photoLabel(blankToNull(element.imageUploadLabel()))
                        .build());
                continue;
            }
            QuestionOption option = existingById.get(element.id());
            option.setLabel(element.optionText().trim());
            option.setValue(element.optionValue().trim());
            option.setDisplayOrder(element.order());
            option.setAllowExtraText(Boolean.TRUE.equals(element.hasTextInput()));
            option.setRequiresPhoto(Boolean.TRUE.equals(element.triggerImageUpload()));
            option.setPhotoLabel(blankToNull(element.imageUploadLabel()));
            result.add(option);
        }
        optionRepository.flush();
        if (!fresh.isEmpty()) {
            result.addAll(optionRepository.saveAllAndFlush(fresh));
        }
        return result;
    }

    /** A new parent must exist (404), sit in the same template, not be the question itself and not close a loop. */
    private void checkNewParent(FormQuestion question, String templateId, String parentId) {
        if (parentId.equals(question.getQuestionId())) {
            throw invalid("Câu hỏi không thể là câu hỏi cha của chính nó");
        }
        FormQuestion parent = questionRepository.lockForShare(parentId)
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND));
        String parentTemplate = sectionRepository.findById(parent.getSectionId())
                .map(section -> section.getTemplateId())
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND));
        if (!parentTemplate.equals(templateId)) {
            throw invalid("Câu hỏi cha phải thuộc cùng mẫu phiếu với câu hỏi này");
        }
        Set<String> visited = new HashSet<>();
        String cursor = parent.getParentQuestionId();
        while (cursor != null) {
            if (cursor.equals(question.getQuestionId()) || !visited.add(cursor)) {
                throw invalid("Câu hỏi cha này tạo thành vòng lặp với chuỗi câu hỏi cha hiện có");
            }
            cursor = questionRepository.findById(cursor)
                    .map(questionInChain -> questionInChain.getParentQuestionId())
                    .orElse(null);
        }
    }

    private static boolean isNullField(UpdateQuestionRequest request, String field) {
        return switch (field) {
            case "question_text" -> request.getQuestionText() == null;
            case "type_question" -> request.getTypeQuestion() == null;
            case "order" -> request.getOrder() == null;
            case "is_required" -> request.getRequired() == null;
            default -> request.getAllowImage() == null;
        };
    }

    /**
     * TEMPLATES_DELETE_SECTION - Deletes a section with all its questions and choices. Refused when any question of
     * the section has an answer in any record, or is the parent of a question in another section. A parent and its
     * child inside the same section go together.
     */
    @Transactional
    public void deleteSection(Long sectionId) {
        locks.translate(ErrorCode.SECTION_HAS_ANSWERS, () -> {
            locks.startLockTimeout();
            FormSection section = sectionRepository.lockForUpdate(sectionId)
                    .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_SECTION_NOT_FOUND));
            List<String> questionIds = questionRepository.lockBySectionForUpdate(sectionId).stream()
                    .map(question -> question.getQuestionId()).toList();
            if (!questionIds.isEmpty()) {
                if (answerRepository.existsByQuestionIdIn(questionIds)) {
                    throw FormLockSupport.conflict(ErrorCode.SECTION_HAS_ANSWERS);
                }
                questionRepository.findFirstByParentQuestionIdInAndSectionIdNotOrderByQuestionIdAsc(questionIds, sectionId)
                        .ifPresent(child -> {
                            throw new AppException(ErrorCode.QUESTION_HAS_CHILDREN,
                                    "Một câu hỏi của phần này đang là câu hỏi cha của câu hỏi " + child.getQuestionId()
                                            + " ở phần khác");
                        });
            }
            sectionRepository.delete(section);
            sectionRepository.flush();
            log.info("Account {} deleted section {} of template {} with {} questions",
                    callerId(), sectionId, section.getTemplateId(), questionIds.size());
        });
    }

    /** TEMPLATES_DELETE_QUESTION - Deletes a question with its choices. Refused when answered or a parent. */
    @Transactional
    public void deleteQuestion(String questionId) {
        locks.translate(ErrorCode.QUESTION_HAS_ANSWERS, () -> {
            locks.startLockTimeout();
            FormQuestion question = questionRepository.lockForUpdate(questionId)
                    .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND));
            if (answerRepository.existsByQuestionId(questionId)) {
                throw FormLockSupport.conflict(ErrorCode.QUESTION_HAS_ANSWERS);
            }
            questionRepository.findFirstByParentQuestionIdInOrderByQuestionIdAsc(List.of(questionId))
                    .ifPresent(child -> {
                        throw new AppException(ErrorCode.QUESTION_HAS_CHILDREN,
                                "Câu hỏi đang là câu hỏi cha của câu hỏi " + child.getQuestionId());
                    });
            questionRepository.delete(question);
            questionRepository.flush();
            log.info("Account {} deleted question {}", callerId(), questionId);
        });
    }

    /** TEMPLATES_GET_TEMPLATE_DETAIL - Loads the whole template tree with a fixed number of queries. */
    @Transactional(readOnly = true)
    public TemplateTreeResponse getTemplateTree(String templateId) {
        FormTemplate template = templateRepository.findById(templateId)
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_NOT_FOUND));

        List<FormSection> sections = new ArrayList<>(sectionRepository.findByTemplateId(templateId));
        sections.sort(Comparator.comparing((FormSection section) -> section.getDisplayOrder(),
                        Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(section -> section.getSectionId()));
        List<Long> sectionIds = sections.stream()
                .map((FormSection section) -> section.getSectionId())
                .toList();

        List<FormQuestion> questions = sectionIds.isEmpty()
                ? List.of() : questionRepository.findBySectionIdIn(sectionIds);
        List<String> questionIds = questions.stream().map(question -> question.getQuestionId()).toList();
        List<QuestionOption> options = questionIds.isEmpty()
                ? List.of() : optionRepository.findByQuestionIdIn(questionIds);

        Map<String, List<QuestionOption>> optionsByQuestion = options.stream()
                .sorted(optionOrder())
                .collect(Collectors.groupingBy(option -> option.getQuestionId()));
        Map<Long, List<QuestionResponse>> questionsBySection = questions.stream()
                .sorted(Comparator.comparing((FormQuestion question) -> question.getDisplayOrder(),
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing((FormQuestion question) -> question.getQuestionId()))
                .collect(Collectors.groupingBy(question -> question.getSectionId(),
                        Collectors.mapping(q -> QuestionResponse.from(q, optionsByQuestion.get(q.getQuestionId())),
                                Collectors.toList())));

        List<SectionTreeResponse> tree = sections.stream()
                .map(s -> SectionTreeResponse.of(SectionResponse.from(s),
                        questionsBySection.getOrDefault(s.getSectionId(), List.of())))
                .toList();
        return TemplateTreeResponse.of(TemplateResponse.from(template), tree);
    }

    private void checkParent(String parentId, FormSection section) {
        // Share lock: the parent can't be deleted or changed by ques02 until this question is saved.
        FormQuestion parent = questionRepository.lockForShare(parentId)
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND));
        FormSection parentSection = sectionRepository.findById(parent.getSectionId())
                .orElseThrow(() -> new AppException(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND));
        String parentTemplate = parentSection.getTemplateId();
        if (!parentTemplate.equals(section.getTemplateId())) {
            throw invalid("Câu hỏi cha phải thuộc cùng mẫu phiếu với phần này");
        }
    }

    /** Rules shared by create and update question: the type is one of the nine, label and group can't be required. */
    private static void checkTypeAndRequired(String type, boolean required) {
        if (!QUESTION_TYPES.contains(type)) {
            throw invalid("Loại câu hỏi không hợp lệ: " + type);
        }
        if (required && NOT_REQUIRED_TYPES.contains(type)) {
            throw invalid("Câu hỏi loại " + type + " không được đặt bắt buộc");
        }
    }

    /** Rules shared by create and update question: how many choices a type takes, and no duplicate values. */
    private static void validateOptions(String type, List<String> values) {
        int count = values.size();
        if ("radio".equals(type) && count < 2) {
            throw invalid("Câu hỏi radio cần ít nhất 2 lựa chọn");
        }
        if ("checkbox".equals(type) && count < 1) {
            throw invalid("Câu hỏi checkbox cần ít nhất 1 lựa chọn");
        }
        if (!"radio".equals(type) && !"checkbox".equals(type) && count > 0) {
            throw invalid("Câu hỏi loại " + type + " không được có lựa chọn");
        }
        Set<String> seen = new HashSet<>();
        for (String value : values) {
            if (!seen.add(value)) {
                throw invalid("Giá trị lựa chọn \"" + value + "\" bị trùng");
            }
        }
    }

    private static JsonNode jsonObjectOrNull(JsonNode node, String field) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return null;
        }
        if (!node.isObject()) {
            throw invalid("Trường " + field + " phải là một đối tượng JSON");
        }
        return node;
    }

    private static void validateId(String id, int maxLength, String label) {
        if (id.isEmpty()) {
            throw invalid(label + " không được để trống");
        }
        if (id.length() > maxLength) {
            throw invalid(label + " dài tối đa " + maxLength + " ký tự");
        }
        if (!id.matches("^[A-Za-z0-9_-]+$")) {
            throw invalid(label + " chỉ gồm chữ cái, số, dấu gạch dưới và dấu gạch ngang");
        }
    }

    private static Comparator<QuestionOption> optionOrder() {
        return Comparator.comparing(
                        (QuestionOption option) -> option.getDisplayOrder(),
                        Comparator.nullsLast(Comparator.<Integer>naturalOrder()))
                .thenComparing((QuestionOption option) -> option.getOptionId());
    }

    private static AppException invalid(String message) {
        return new AppException(ErrorCode.INVALID_PARAMETER_VALUE, message);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static boolean hasConstraint(Throwable throwable, String constraintName) {
        for (Throwable cause = throwable; cause != null; cause = cause.getCause()) {
            String message = cause.getMessage();
            if (message != null && message.toLowerCase(Locale.ROOT).contains(constraintName)) {
                return true;
            }
            if (cause.getCause() == cause) {
                break;
            }
        }
        return false;
    }

    private static Object callerId() {
        try {
            return SecurityUtils.getCurrentUserId();
        } catch (AppException exception) {
            return "unknown";
        }
    }

}
