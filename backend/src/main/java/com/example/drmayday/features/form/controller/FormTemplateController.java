package com.example.drmayday.features.form.controller;

import com.example.drmayday.common.dto.BaseResponse;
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
import com.example.drmayday.features.form.service.FormTemplateService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Dynamic form templates: build and edit (admin) and read (any logged in user). Specs 0008 and 0010. */
@RestController
@RequestMapping("/api/v1/templates")
public class FormTemplateController {

    private final FormTemplateService formTemplateService;

    public FormTemplateController(FormTemplateService formTemplateService) {
        this.formTemplateService = formTemplateService;
    }

    /** TEMPLATES_CREATE_TEMPLATE (tmpl01) - Creates an empty template. */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<TemplateResponse>> createTemplate(
            @Valid @RequestBody CreateTemplateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BaseResponse.created("Tạo mẫu phiếu thành công", formTemplateService.createTemplate(request)));
    }

    /** TEMPLATES_CREATE_SECTION (sec01) - Adds a section to a template. */
    @PostMapping("/{template_id}/sections")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<SectionResponse>> createSection(
            @PathVariable("template_id") String templateId,
            @Valid @RequestBody CreateSectionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BaseResponse.created("Thêm phần vào mẫu phiếu thành công", formTemplateService.createSection(templateId, request)));
    }

    /** TEMPLATES_CREATE_QUESTION (ques01) - Adds a question with its options to a section. */
    @PostMapping("/sections/{section_id}/questions")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<QuestionResponse>> createQuestion(
            @PathVariable("section_id") Long sectionId,
            @Valid @RequestBody CreateQuestionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BaseResponse.created("Thêm câu hỏi vào mẫu phiếu thành công", formTemplateService.createQuestion(sectionId, request)));
    }

    /** TEMPLATES_GET_TEMPLATE_DETAIL (tmpl03) - Reads the whole template tree. */
    @GetMapping("/{id}")
    public ResponseEntity<BaseResponse<TemplateTreeResponse>> getTemplateTree(@PathVariable("id") String id) {
        return ResponseEntity.ok(BaseResponse.success("Lấy chi tiết mẫu phiếu thành công", formTemplateService.getTemplateTree(id)));
    }

    /** TEMPLATES_GET_LIST_TEMPLATES (tmpl02) - Lists templates with paging and an optional is_active filter. */
    @GetMapping("/all")
    public ResponseEntity<BaseResponse<PageResponse<TemplateResponse>>> listTemplates(
            @RequestParam(name = "is_active", required = false) Boolean active,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit) {
        return ResponseEntity.ok(BaseResponse.success("Lấy danh sách mẫu phiếu thành công", formTemplateService.listTemplates(active, page, limit)));
    }

    /** TEMPLATES_UPDATE_TEMPLATE (tmpl04) - Edits the general information of a template. */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<TemplateResponse>> updateTemplate(
            @PathVariable("id") String id,
            @Valid @RequestBody UpdateTemplateRequest request) {
        return ResponseEntity.ok(BaseResponse.success("Cập nhật mẫu phiếu thành công",
                formTemplateService.updateTemplate(id, request)));
    }

    /** TEMPLATES_DELETE_TEMPLATE (tmpl05) - Deletes an unused template with its whole tree. */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<Object>> deleteTemplate(@PathVariable("id") String id) {
        formTemplateService.deleteTemplate(id);
        return ResponseEntity.ok(BaseResponse.success("Xóa mẫu phiếu thành công", java.util.Map.of()));
    }

    /** TEMPLATES_UPDATE_SECTION (sec02) - Edits a section; fields left out are kept. */
    @PutMapping("/sections/{section_id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<SectionResponse>> updateSection(
            @PathVariable("section_id") Long sectionId,
            @Valid @RequestBody UpdateSectionRequest request) {
        return ResponseEntity.ok(BaseResponse.success("Cập nhật phần của mẫu phiếu thành công",
                formTemplateService.updateSection(sectionId, request)));
    }

    /** TEMPLATES_UPDATE_QUESTION (ques02) - Edits a question and, when sent, replaces its list of choices. */
    @PutMapping("/questions/{question_id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<QuestionResponse>> updateQuestion(
            @PathVariable("question_id") String questionId,
            @Valid @RequestBody UpdateQuestionRequest request) {
        return ResponseEntity.ok(BaseResponse.success("Cập nhật câu hỏi thành công",
                formTemplateService.updateQuestion(questionId, request)));
    }

    /** TEMPLATES_DELETE_SECTION (sec03) - Deletes an unanswered section with its questions and choices. */
    @DeleteMapping("/sections/{section_id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<Object>> deleteSection(@PathVariable("section_id") Long sectionId) {
        formTemplateService.deleteSection(sectionId);
        return ResponseEntity.ok(BaseResponse.success("Xóa phần của mẫu phiếu thành công", java.util.Map.of()));
    }

    /** TEMPLATES_DELETE_QUESTION (ques03) - Deletes an unanswered question that has no children. */
    @DeleteMapping("/questions/{question_id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<Object>> deleteQuestion(@PathVariable("question_id") String questionId) {
        formTemplateService.deleteQuestion(questionId);
        return ResponseEntity.ok(BaseResponse.success("Xóa câu hỏi thành công", java.util.Map.of()));
    }
}
