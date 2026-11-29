package com.example.drmayday.features.rbac.service;

import com.example.drmayday.features.rbac.dto.EditPermissionRequest;
import com.example.drmayday.features.rbac.dto.CreatePermissionRequest;
import com.example.drmayday.features.rbac.dto.PermissionResponse;
import com.example.drmayday.entity.Permission;
import com.example.drmayday.repository.PermissionRepository;
import com.example.drmayday.common.exception.ResourceNotFoundException;
import com.example.drmayday.common.exception.BadRequestException;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class PermissionService {

    private static final Logger log = LoggerFactory.getLogger(PermissionService.class);
    private final PermissionRepository permissionRepository;

    @Transactional(readOnly = true)
    public List<PermissionResponse> listPermissions() {
        return permissionRepository.findAll(Sort.by("permissionId")).stream()
                .map(PermissionResponse::fromEntity).toList();
    }

    @Transactional
    public PermissionResponse createPermission(CreatePermissionRequest request) {
        String name = request.name().strip().toLowerCase(Locale.ROOT);
        if (name.length() > 100) throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        if (permissionRepository.existsByNameIgnoreCase(name)) {
            throw new AppException(ErrorCode.RBAC_NAME_ALREADY_EXISTS);
        }
        OffsetDateTime now = OffsetDateTime.now();
        try {
            return PermissionResponse.fromEntity(permissionRepository.saveAndFlush(Permission.builder()
                    .name(name).description(request.description()).createdAt(now).updatedAt(now).build()));
        } catch (DataIntegrityViolationException ex) {
            if (ex.getCause() instanceof org.hibernate.exception.ConstraintViolationException violation
                    && "uq_quyen_han_ten".equals(violation.getConstraintName())) {
                throw new AppException(ErrorCode.RBAC_NAME_ALREADY_EXISTS);
            }
            throw ex;
        }
    }

    @Transactional
    public PermissionResponse editPermission(String idStr, EditPermissionRequest req) {
        Long id = parseId(idStr);

        Permission permission = permissionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy quyền hạn với id: " + idStr));

        if (req != null) {
            if (req.getPermissionName() != null && !req.getPermissionName().trim().isEmpty()) {
                String newName = req.getPermissionName().trim();
                permissionRepository.findByName(newName)
                        .filter(p -> !p.getPermissionId().equals(id))
                        .ifPresent(p -> {
                            throw new BadRequestException("Tên quyền hạn đã tồn tại: " + newName);
                        });
                permission.setName(newName);
            }
            if (req.getDescription() != null) {
                permission.setDescription(req.getDescription());
            }
            if (req.getGroupName() != null) {
                permission.setPermissionGroup(req.getGroupName());
            }
            permission.setUpdatedAt(OffsetDateTime.now());
        }

        Permission updated = permissionRepository.save(permission);
        log.info("Successfully updated permission id={}", id);
        return PermissionResponse.fromEntity(updated);
    }

    @Transactional
    public void deletePermission(String idStr) {
        Long id = parseId(idStr);

        Permission permission = permissionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy quyền hạn với id: " + idStr));

        permissionRepository.delete(permission);
        log.info("Successfully deleted permission id={} ({})", id, permission.getName());
    }

    private Long parseId(String idStr) {
        if (idStr == null || idStr.trim().isEmpty()) {
            throw new BadRequestException("ID quyền hạn không được để trống");
        }
        try {
            return Long.parseLong(idStr.trim());
        } catch (NumberFormatException e) {
            throw new BadRequestException("ID quyền hạn không hợp lệ: " + idStr);
        }
    }
}
