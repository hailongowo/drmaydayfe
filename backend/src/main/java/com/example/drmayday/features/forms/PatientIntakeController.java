package com.example.drmayday.features.forms;

import com.example.drmayday.common.dto.BaseResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/me/medical-records")
@PreAuthorize("hasRole('BENH_NHAN')")
@RequiredArgsConstructor
public class PatientIntakeController {
    private final DynamicFormService forms;

    @GetMapping
    public BaseResponse<List<Map<String, Object>>> list() {
        return BaseResponse.ok(forms.listIntakeRecords());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<Map<String, Object>> create(@RequestBody JsonNode input) {
        return BaseResponse.created(forms.createIntakeRecord(input));
    }
}
