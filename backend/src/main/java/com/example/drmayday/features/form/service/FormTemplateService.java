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

/** Builds, reads, edits and deletes dynamic form templates (specs 0008 and 0010). */
public interface FormTemplateService {

    /** TEMPLATES_CREATE_TEMPLATE */
    TemplateResponse createTemplate(CreateTemplateRequest request);

    /** TEMPLATES_CREATE_SECTION */
    SectionResponse createSection(String templateId, CreateSectionRequest request);

    /** TEMPLATES_CREATE_QUESTION */
    QuestionResponse createQuestion(Long sectionId, CreateQuestionRequest request);

    /** TEMPLATES_GET_TEMPLATE_DETAIL */
    TemplateTreeResponse getTemplateTree(String templateId);

    /** TEMPLATES_GET_LIST_TEMPLATES: {@code page} starts at 1, {@code active} null means no filter. */
    PageResponse<TemplateResponse> listTemplates(Boolean active, int page, int limit);

    /** TEMPLATES_UPDATE_TEMPLATE */
    TemplateResponse updateTemplate(String templateId, UpdateTemplateRequest request);

    /** TEMPLATES_DELETE_TEMPLATE */
    void deleteTemplate(String templateId);

    /** TEMPLATES_UPDATE_SECTION */
    SectionResponse updateSection(Long sectionId, UpdateSectionRequest request);

    /** TEMPLATES_UPDATE_QUESTION */
    QuestionResponse updateQuestion(String questionId, UpdateQuestionRequest request);

    /** TEMPLATES_DELETE_SECTION */
    void deleteSection(Long sectionId);

    /** TEMPLATES_DELETE_QUESTION */
    void deleteQuestion(String questionId);
}
