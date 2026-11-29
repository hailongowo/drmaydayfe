package com.example.drmayday.features.topology.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.topology.dto.DepartmentRequest;
import com.example.drmayday.features.topology.dto.DepartmentResponse;
import com.example.drmayday.features.topology.service.DepartmentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/departments")
public class DepartmentController {
    private final DepartmentService departmentService;

    public DepartmentController(DepartmentService departmentService) {
        this.departmentService = departmentService;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<DepartmentResponse>> createDepartment(
            @Valid @RequestBody DepartmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BaseResponse.created(departmentService.createDepartment(request)));
    }

    @GetMapping
    public ResponseEntity<BaseResponse<List<DepartmentResponse>>> getListDepartments(
            @RequestParam(name = "branch_id", required = false) Long branchId) {
        return ResponseEntity.ok(BaseResponse.success(departmentService.getListDepartments(branchId)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<BaseResponse<DepartmentResponse>> getDepartmentDetails(@PathVariable String id) {
        return ResponseEntity.ok(BaseResponse.success(departmentService.getDepartmentDetails(id)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<DepartmentResponse>> editDepartment(
            @PathVariable String id, @Valid @RequestBody DepartmentRequest request) {
        return ResponseEntity.ok(BaseResponse.success(departmentService.editDepartment(id, request)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<BaseResponse<Void>> deleteDepartment(@PathVariable String id) {
        departmentService.deleteDepartment(id);
        return ResponseEntity.ok(BaseResponse.ok());
    }
}
