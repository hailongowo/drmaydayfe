package com.example.drmayday.features.form.service;

import com.example.drmayday.features.form.dto.AnswerCountResponse;
import com.example.drmayday.features.form.dto.AnswerResponse;
import com.example.drmayday.features.form.dto.CreateFormRecordRequest;
import com.example.drmayday.features.form.dto.FormRecordResponse;
import com.example.drmayday.features.form.dto.UpsertAnswersRequest;

import java.util.List;

public interface FormRecordService {

    /**
     * MEDICAL_RECORDS_CREATE_FORM_RECORD - Creates a medical record that follows a form template, with its empty
     * CAP or MAN subtype and optional first answers, all or nothing. The record starts as {@code pending}.
     */
    FormRecordResponse createFormRecord(CreateFormRecordRequest request);

    /**
     * MEDICAL_RECORDS_UPSERT_ANSWERS - Writes answers per question: an answer is inserted or overwritten, an item with
     * no value deletes it, and questions not in the request keep their answer. All or nothing.
     */
    AnswerCountResponse upsertAnswers(String recordId, UpsertAnswersRequest request);

    /** MEDICAL_RECORDS_GET_ANSWERS - Returns every stored answer of a record, sorted by answer id. */
    List<AnswerResponse> getAnswers(String recordId);
}
