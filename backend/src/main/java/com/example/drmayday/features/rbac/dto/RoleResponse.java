package com.example.drmayday.features.rbac.dto;

import com.example.drmayday.entity.Role;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record RoleResponse(
        @JsonProperty("role_id") String roleId,
        @JsonProperty("role_name") String roleName,
        String description,
        @JsonProperty("parent_role_id") String parentRoleId) {

    public static RoleResponse from(Role role) {
        return new RoleResponse(role.getRoleId().toString(), role.getName(), role.getDescription(),
                role.getParentRoleId() == null ? null : role.getParentRoleId().toString());
    }
}
