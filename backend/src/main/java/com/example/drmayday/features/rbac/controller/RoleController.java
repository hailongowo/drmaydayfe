package com.example.drmayday.features.rbac.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.rbac.dto.CreateRoleRequest;
import com.example.drmayday.features.rbac.dto.RoleResponse;
import com.example.drmayday.features.rbac.service.RoleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/roles")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class RoleController {
    private final RoleService roles;

    @GetMapping
    public BaseResponse<List<RoleResponse>> list() {
        return BaseResponse.ok(roles.list());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<RoleResponse> create(@Valid @RequestBody CreateRoleRequest request) {
        return BaseResponse.created(roles.create(request));
    }
}
