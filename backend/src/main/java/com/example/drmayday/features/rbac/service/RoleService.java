package com.example.drmayday.features.rbac.service;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Role;
import com.example.drmayday.features.rbac.dto.CreateRoleRequest;
import com.example.drmayday.features.rbac.dto.RoleResponse;
import com.example.drmayday.repository.RoleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class RoleService {
    private final RoleRepository roles;

    @Transactional(readOnly = true)
    public List<RoleResponse> list() {
        return roles.findAll(Sort.by("roleId")).stream().map(RoleResponse::from).toList();
    }

    @Transactional
    public RoleResponse create(CreateRoleRequest request) {
        String displayName = request.name().strip();
        String name = displayName.toLowerCase(Locale.ROOT);
        if (name.length() > 50 || name.startsWith("role_")) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        }
        Long parentId = parseParentId(request.parentRoleId());
        if (parentId != null && !roles.existsById(parentId)) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Vai trò cha không tồn tại");
        }
        if (roles.existsByNameIgnoreCase(name)) {
            throw new AppException(ErrorCode.RBAC_NAME_ALREADY_EXISTS);
        }
        try {
            return RoleResponse.from(roles.saveAndFlush(Role.builder()
                    .name(name).displayName(displayName).description(request.description()).parentRoleId(parentId)
                    .build()));
        } catch (DataIntegrityViolationException ex) {
            if (ex.getCause() instanceof org.hibernate.exception.ConstraintViolationException violation
                    && "uq_vai_tro_ten".equals(violation.getConstraintName())) {
                throw new AppException(ErrorCode.RBAC_NAME_ALREADY_EXISTS);
            }
            throw ex;
        }
    }

    private Long parseParentId(String value) {
        if (value == null) return null;
        try {
            long id = Long.parseLong(value);
            if (id > 0) return id;
        } catch (NumberFormatException ignored) {
            // Use the same validation error for malformed and non-positive IDs.
        }
        throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
    }
}
