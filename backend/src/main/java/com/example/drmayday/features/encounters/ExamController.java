package com.example.drmayday.features.encounters;

import com.example.drmayday.common.dto.BaseResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/exams")
public class ExamController {
    private final ExamService exams;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<Map<String, Object>> create(@RequestBody JsonNode input) {
        return BaseResponse.created(exams.create(input));
    }

    @GetMapping
    public BaseResponse<List<Map<String, Object>>> list(@RequestParam("record_id") Long recordId) {
        return BaseResponse.ok(exams.list(recordId));
    }

    @GetMapping("/{id}")
    public BaseResponse<Map<String, Object>> detail(@PathVariable Long id) {
        return BaseResponse.ok(exams.detail(id));
    }

    @PutMapping("/{id}")
    public BaseResponse<Map<String, Object>> update(@PathVariable Long id, @RequestBody JsonNode input) {
        return BaseResponse.ok(exams.update(id, input));
    }

    @GetMapping("/{id}/patient-follow-up")
    public BaseResponse<JsonNode> followUp(@PathVariable Long id) {
        return BaseResponse.ok(exams.followUp(id));
    }

    @PutMapping("/{id}/patient-follow-up")
    public BaseResponse<JsonNode> saveFollowUp(@PathVariable Long id, @RequestBody JsonNode input) {
        return BaseResponse.ok(exams.saveFollowUp(id, input));
    }
}
