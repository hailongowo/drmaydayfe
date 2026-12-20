package com.example.drmayday.features.form.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.form.dto.AnswerCountResponse;
import com.example.drmayday.features.form.dto.AnswerResponse;
import com.example.drmayday.features.form.dto.CreateFormRecordRequest;
import com.example.drmayday.features.form.dto.FormRecordResponse;
import com.example.drmayday.features.form.dto.UpsertAnswersRequest;
import com.example.drmayday.features.form.service.FormRecordService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Dynamic form records and their answers (spec 0009). The underscore path is deliberate: it lives beside the
 * older {@code /api/v1/medical-records} routes. Nurses are refused on all three routes.
 */
@RestController
@RequestMapping("/api/v1/medical_records")
@PreAuthorize("hasAnyRole('ADMIN','BAC_SI','BENH_NHAN')")
public class FormRecordController {

    private final FormRecordService formRecordService;

    public FormRecordController(FormRecordService formRecordService) {
        this.formRecordService = formRecordService;
    }

    /** MEDICAL_RECORDS_CREATE_FORM_RECORD (medrec03) - Creates a record that follows a template, with optional first answers. */
    @PostMapping
    public ResponseEntity<BaseResponse<FormRecordResponse>> createFormRecord(
            @Valid @RequestBody CreateFormRecordRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BaseResponse.created("Tạo hồ sơ bệnh án theo mẫu phiếu thành công", formRecordService.createFormRecord(request)));
    }

    /**
     * MEDICAL_RECORDS_UPSERT_ANSWERS (medrec10) - Write style: per question upsert. An item with no value deletes
     * that question's answer, and questions not in the request keep theirs.
     */
    @PutMapping("/{id}/answers")
    public ResponseEntity<BaseResponse<AnswerCountResponse>> upsertAnswers(
            @PathVariable("id") String id,
            @Valid @RequestBody UpsertAnswersRequest request) {
        return ResponseEntity.ok(BaseResponse.success("Lưu câu trả lời thành công", formRecordService.upsertAnswers(id, request)));
    }

    /** MEDICAL_RECORDS_GET_ANSWERS (medrec08) - Reads every answer of a record. */
    @GetMapping("/{id}/answers")
    public ResponseEntity<BaseResponse<List<AnswerResponse>>> getAnswers(@PathVariable("id") String id) {
        return ResponseEntity.ok(BaseResponse.success("Lấy câu trả lời của hồ sơ thành công", formRecordService.getAnswers(id)));
    }
}
