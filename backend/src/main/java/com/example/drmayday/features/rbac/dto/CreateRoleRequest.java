package com.example.drmayday.features.rbac.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateRoleRequest {

    @JsonProperty("role_name")
    @JsonAlias({"roleName", "ten_vai_tro", "tenVaiTro", "name"})
    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @Size(max = 50, message = "INVALID_PARAMETER_VALUE")
    private String roleName;

    @JsonProperty("display_name")
    @JsonAlias({"displayName", "ten_hien_thi", "tenHienThi"})
    @NotBlank(message = "MISSING_REQUIRED_PARAMETER")
    @Size(max = 100, message = "INVALID_PARAMETER_VALUE")
    private String displayName;

    @JsonProperty("role_description")
    @JsonAlias({"description", "mo_ta_vai_tro", "moTaVaiTro", "mo_ta"})
    private String description;
}
