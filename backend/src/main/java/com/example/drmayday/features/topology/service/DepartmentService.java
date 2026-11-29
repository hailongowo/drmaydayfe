package com.example.drmayday.features.topology.service;

import com.example.drmayday.features.topology.dto.DepartmentRequest;
import com.example.drmayday.features.topology.dto.DepartmentResponse;

import java.util.List;

public interface DepartmentService {
    DepartmentResponse createDepartment(DepartmentRequest request);
    List<DepartmentResponse> getListDepartments(Long branchId);
    DepartmentResponse getDepartmentDetails(String id);
    DepartmentResponse editDepartment(String id, DepartmentRequest request);
    void deleteDepartment(String id);
}
