package com.example.drmayday.features.forms;

import com.example.drmayday.common.dto.BaseResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class DynamicFormController {
    private final DynamicFormService forms;

    @GetMapping("/templates/all")
    public BaseResponse<List<JsonNode>> list(@RequestParam(name = "is_active", required = false) String active,
                                             @RequestParam(name = "record_id", required = false) Long recordId) {
        return BaseResponse.ok(forms.list(active, recordId));
    }

    @GetMapping("/templates/{id}")
    public BaseResponse<JsonNode> get(@PathVariable String id,
                                      @RequestParam(name = "record_id", required = false) Long recordId) {
        return BaseResponse.ok(forms.get(id, recordId));
    }

    @PostMapping("/templates")
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> create(@RequestBody JsonNode input) {
        return BaseResponse.created(forms.create(input));
    }

    @PutMapping("/templates/{id}")
    public BaseResponse<JsonNode> update(@PathVariable String id, @RequestBody JsonNode input) {
        return BaseResponse.ok(forms.update(id, input));
    }

    @DeleteMapping("/templates/{id}")
    public BaseResponse<Void> delete(@PathVariable String id) {
        forms.delete(id);
        return BaseResponse.ok();
    }

    @PostMapping("/templates/{templateId}/sections")
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> createSection(@PathVariable String templateId, @RequestBody JsonNode input) {
        return BaseResponse.created(forms.section(templateId, null, input));
    }

    @PutMapping("/templates/sections/{id}")
    public BaseResponse<JsonNode> updateSection(@PathVariable String id, @RequestBody JsonNode input) {
        return BaseResponse.ok(forms.section(null, id, input));
    }

    @DeleteMapping("/templates/sections/{id}")
    public BaseResponse<Void> deleteSection(@PathVariable String id) {
        forms.section(null, id, null);
        return BaseResponse.ok();
    }

    @PostMapping("/templates/sections/{sectionId}/questions")
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<JsonNode> createQuestion(@PathVariable String sectionId, @RequestBody JsonNode input) {
        return BaseResponse.created(forms.question(sectionId, null, input));
    }

    @PutMapping("/templates/questions/{id}")
    public BaseResponse<JsonNode> updateQuestion(@PathVariable String id, @RequestBody JsonNode input) {
        return BaseResponse.ok(forms.question(null, id, input));
    }

    @DeleteMapping("/templates/questions/{id}")
    public BaseResponse<Void> deleteQuestion(@PathVariable String id) {
        forms.question(null, id, null);
        return BaseResponse.ok();
    }

    @GetMapping("/medical-records/{id}/answers")
    public BaseResponse<List<JsonNode>> answers(@PathVariable Long id) {
        return BaseResponse.ok(forms.answers(id));
    }

    @PutMapping("/medical-records/{id}/answers")
    public BaseResponse<Map<String, Integer>> saveAnswers(@PathVariable Long id, @RequestBody JsonNode input) {
        return BaseResponse.ok(Map.of("count", forms.saveAnswers(id, input)));
    }
}
