package com.example.drmayday.features.topology.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Branch;
import com.example.drmayday.entity.Department;
import com.example.drmayday.features.topology.dto.DepartmentRequest;
import com.example.drmayday.features.topology.dto.DepartmentResponse;
import com.example.drmayday.features.topology.service.DepartmentService;
import com.example.drmayday.repository.BranchRepository;
import com.example.drmayday.repository.ClinicRoomRepository;
import com.example.drmayday.repository.DepartmentRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class DepartmentServiceImpl implements DepartmentService {
    private final DepartmentRepository departments;
    private final BranchRepository branches;
    private final ClinicRoomRepository rooms;

    public DepartmentServiceImpl(DepartmentRepository departments, BranchRepository branches,
                                 ClinicRoomRepository rooms) {
        this.departments = departments;
        this.branches = branches;
        this.rooms = rooms;
    }

    @Override
    @Transactional
    public DepartmentResponse createDepartment(DepartmentRequest request) {
        Long branchId = parseId(request.branchId(), ErrorCode.INVALID_PARAMETER_TYPE);
        requireActiveBranch(branchId);
        return save(Department.builder()
                .branchId(branchId)
                .name(request.name().trim())
                .description(description(request))
                .build());
    }

    @Override
    @Transactional(readOnly = true)
    public List<DepartmentResponse> getListDepartments(Long branchId) {
        if (branchId != null && !branches.existsById(branchId)) {
            throw new AppException(ErrorCode.BRANCH_NOT_FOUND);
        }
        List<Department> result = branchId == null ? departments.findAllByOrderByDepartmentIdAsc()
                : departments.findAllByBranchIdOrderByDepartmentIdAsc(branchId);
        return result.stream().map(DepartmentResponse::from).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public DepartmentResponse getDepartmentDetails(String id) {
        return DepartmentResponse.from(departments.findById(parseId(id, ErrorCode.DEPARTMENT_NOT_FOUND))
                .orElseThrow(() -> new AppException(ErrorCode.DEPARTMENT_NOT_FOUND)));
    }

    @Override
    @Transactional
    public DepartmentResponse editDepartment(String id, DepartmentRequest request) {
        Department department = lockDepartment(id);
        Long branchId = parseId(request.branchId(), ErrorCode.INVALID_PARAMETER_TYPE);
        if (!branchId.equals(department.getBranchId())) {
            requireActiveBranch(branchId);
            if (rooms.existsByDepartmentId(department.getDepartmentId())) {
                throw new AppException(ErrorCode.DEPARTMENT_HAS_ROOMS);
            }
            department.setBranchId(branchId);
        }
        department.setName(request.name().trim());
        department.setDescription(description(request));
        return save(department);
    }

    @Override
    @Transactional
    public void deleteDepartment(String id) {
        // The composite FK detaches rooms while preserving their branches and IDs.
        departments.delete(lockDepartment(id));
    }

    private Department lockDepartment(String id) {
        return departments.findByIdForUpdate(parseId(id, ErrorCode.DEPARTMENT_NOT_FOUND))
                .orElseThrow(() -> new AppException(ErrorCode.DEPARTMENT_NOT_FOUND));
    }

    private void requireActiveBranch(Long branchId) {
        Branch branch = branches.findById(branchId)
                .orElseThrow(() -> new AppException(ErrorCode.BRANCH_NOT_FOUND));
        if (!Boolean.TRUE.equals(branch.getActive())) {
            throw new AppException(ErrorCode.BRANCH_INACTIVE);
        }
    }

    private DepartmentResponse save(Department department) {
        try {
            return DepartmentResponse.from(departments.saveAndFlush(department));
        } catch (DataIntegrityViolationException ex) {
            if (FacilitySqlErrors.isUniqueViolation(ex)) {
                throw new AppException(ErrorCode.DEPARTMENT_NAME_ALREADY_EXISTS);
            }
            if (FacilitySqlErrors.isForeignKeyViolation(ex)) {
                throw new AppException(ErrorCode.BRANCH_NOT_FOUND);
            }
            throw ex;
        }
    }

    private String description(DepartmentRequest request) {
        return request.description() == null ? "" : request.description().trim();
    }

    static Long parseId(String id, ErrorCode errorCode) {
        try {
            long value = Long.parseLong(id);
            if (value > 0) return value;
        } catch (NumberFormatException ignored) {
            // Use the endpoint's established envelope below.
        }
        throw new AppException(errorCode);
    }
}
