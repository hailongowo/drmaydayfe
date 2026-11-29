package com.example.drmayday.features.rbac.service;

import com.example.drmayday.features.rbac.dto.SetRolePermissionsRequest;
import com.example.drmayday.features.rbac.dto.PermissionResponse;
import com.example.drmayday.entity.Permission;
import com.example.drmayday.entity.Role;
import com.example.drmayday.entity.RolePermission;
import com.example.drmayday.entity.RolePermissionId;
import com.example.drmayday.repository.PermissionRepository;
import com.example.drmayday.repository.RolePermissionRepository;
import com.example.drmayday.repository.RoleRepository;
import com.example.drmayday.common.exception.BadRequestException;
import com.example.drmayday.common.exception.ResourceNotFoundException;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.LinkedHashSet;
import java.util.List;

@Service
@RequiredArgsConstructor
public class RolePermissionService {

    private static final Logger log = LoggerFactory.getLogger(RolePermissionService.class);
    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final RolePermissionRepository rolePermissionRepository;

    @Transactional
    public void setRolePermissions(String roleIdStr, SetRolePermissionsRequest req) {
        Long roleId = parseId(roleIdStr, "vai trò");

        Role role = roleRepository.findForPermissionChange(roleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vai trò với id: " + roleIdStr));

        if (req == null || req.getPermissionIds() == null) {
            throw new BadRequestException("Danh sách permission_ids không được để trống");
        }

        var permIds = new LinkedHashSet<Long>();
        for (String pIdStr : req.getPermissionIds()) {
            if (!permIds.add(parseId(pIdStr, "quyền hạn"))) {
                throw new BadRequestException("Danh sách permission_ids có ID trùng");
            }
        }

        if (permissionRepository.findAllById(permIds).size() != permIds.size()) {
            throw new BadRequestException("Một hoặc nhiều quyền hạn không tồn tại trong hệ thống");
        }

        // Remove the role's existing permission assignments.
        rolePermissionRepository.deleteByRoleId(roleId);

        // Save the new permission assignments.
        if (!permIds.isEmpty()) {
            OffsetDateTime now = OffsetDateTime.now();
            List<RolePermission> rolePermissions = permIds.stream()
                    .map(pId -> RolePermission.builder()
                            .id(new RolePermissionId(roleId, pId))
                            .assignedAt(now)
                            .build())
                    .toList();
            rolePermissionRepository.saveAll(rolePermissions);
        }

        log.info("Successfully assigned {} permissions to role id={} ({})",
                permIds.size(), roleId, role.getName());
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> getRolePermissions(String roleIdStr) {
        Long roleId = parseId(roleIdStr, "vai trò");
        var account = SecurityUtils.getCurrentUser();
        if (!SecurityUtils.hasRole("ADMIN") && !roleId.equals(account.getRoleId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }

        roleRepository.findById(roleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vai trò với id: " + roleIdStr));

        return permissionsFor(roleId);
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> getOwnPermissions() {
        Long roleId = SecurityUtils.getCurrentUser().getRoleId();
        if (roleId == null) {
            throw new AppException(ErrorCode.TOKEN_INVALID);
        }
        return permissionsFor(roleId);
    }

    private List<PermissionResponse> permissionsFor(Long roleId) {
        return rolePermissionRepository.findPermissionsByRoleId(roleId).stream()
                .map(PermissionResponse::fromEntity)
                .toList();
    }

    @Transactional
    public void deleteRolePermission(String roleIdStr, String permissionIdStr) {
        Long roleId = parseId(roleIdStr, "vai trò");
        Long permissionId = parseId(permissionIdStr, "quyền hạn");

        roleRepository.findForPermissionChange(roleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vai trò với id: " + roleIdStr));

        permissionRepository.findById(permissionId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy quyền hạn với id: " + permissionIdStr));

        if (!rolePermissionRepository.existsByIdRoleIdAndIdPermissionId(roleId, permissionId)) {
            throw new ResourceNotFoundException(String.format("Vai trò id=%d chưa được gán quyền hạn id=%d", roleId, permissionId));
        }

        rolePermissionRepository.deleteByRoleIdAndPermissionId(roleId, permissionId);
        log.info("Successfully revoked permission id={} from role id={}", permissionId, roleId);
    }

    private Long parseId(String idStr, String entityName) {
        if (idStr == null || idStr.trim().isEmpty()) {
            throw new BadRequestException("ID " + entityName + " không được để trống");
        }
        try {
            long id = Long.parseLong(idStr.trim());
            if (id <= 0) throw new NumberFormatException();
            return id;
        } catch (NumberFormatException e) {
            throw new BadRequestException("ID " + entityName + " không hợp lệ: " + idStr);
        }
    }
}
