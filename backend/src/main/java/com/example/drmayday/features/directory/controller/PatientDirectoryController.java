package com.example.drmayday.features.directory.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.directory.dto.CreateDirectoryPatientRequest;
import com.example.drmayday.features.directory.dto.CreatedDirectoryPatientResponse;
import com.example.drmayday.features.directory.dto.DirectoryPatientResponse;
import com.example.drmayday.features.directory.service.PatientDirectoryService;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/doctor/patients")
@RequiredArgsConstructor
public class PatientDirectoryController {
    private final PatientDirectoryService directory;

    public record DirectoryPage(String code, String message, @JsonProperty("total_records") String totalRecords,
                                List<DirectoryPatientResponse> data) {}

    @GetMapping
    @PreAuthorize("hasRole('BAC_SI')")
    public DirectoryPage list(@RequestParam(defaultValue = "") String keyword,
                              @RequestParam(defaultValue = "") String gender,
                              @RequestParam(name = "min_year", required = false) Integer minYear,
                              @RequestParam(name = "max_year", required = false) Integer maxYear,
                              @RequestParam(defaultValue = "1") int page,
                              @RequestParam(defaultValue = "20") int limit) {
        var results = directory.search(keyword, gender, minYear, maxYear, page, limit);
        return new DirectoryPage("1000", "Thành công", Long.toString(results.getTotalElements()), results.getContent());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('BAC_SI', 'LE_TAN')")
    public BaseResponse<CreatedDirectoryPatientResponse> create(@Valid @RequestBody CreateDirectoryPatientRequest request) {
        return BaseResponse.created(directory.create(request));
    }
}
