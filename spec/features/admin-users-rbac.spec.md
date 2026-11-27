# F24 · Quản trị · admin-users-rbac

## 1. Metadata & Traceability

**Vai trò:** Admin, người dùng đọc quyền được phép. **Ưu tiên đề xuất:** P2. **Phụ thuộc:** F01,F23.

3.pdf, XLSX 19–37 trong [danh mục nguồn](../00-overview.md). Controller liên quan: AdminUserController, PermissionController, RolePermissionController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [3.pdf](<../../docs/3.pdf>).

## 2. Scope & User Flows

Người → tài khoản → bệnh nhân/nhân viên, điều chuyển, vai trò, quyền và gán/thu hồi. Mobile dùng kết quả để điều hướng.

Quản trị → tạo người → tài khoản → hồ sơ con → phân công → gán tập quyền.

Tạo người thành công nhưng tạo tài khoản lỗi: giữ person_id, thử lại đúng bước. POST quyền thay toàn bộ tập.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| person_id đã tồn tại, role hợp lệ, quyền chọn không trùng | Kiểm tra hồ sơ người và vai trò. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | gán tập quyền. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra hồ sơ người và vai trò. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Không giữ danh sách quản trị sau logout; thay quyền và điều chuyển chỉ thực hiện online. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### ADMIN_GET_LIST_USERS · [MISMATCH]

GET `/api/v1/admin/users` · Excel dòng 19. Excel trả mảng, BE trả Spring Page. Adapter lấy content/totalElements; page bắt đầu 1.

Wire: [MISMATCH] `—` → `Page<UserResponse>`, 200 · ADMIN · query `page=1, limit=20` · [AdminUserController](../../backend/src/main/java/com/example/drmayday/features/admin/controller/AdminUserController.java).

```json
{
  "query": {
    "page": 1,
    "limit": 1
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [
        {
          "user_id": "41",
          "full_name": "Nguyễn An (QA)",
          "phone": "0900000041",
          "role_id": "4",
          "is_active": "1",
          "created_at": "2026-11-25T02:00:00Z",
          "updated_at": "2026-11-25T02:00:00Z"
        }
      ],
      "number": 0,
      "totalElements": 1,
      "totalPages": 1
    }
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": {
    "content": [],
    "number": 0,
    "totalElements": 0,
    "totalPages": 0
  }
}
```

Fixture phân trang với một bản/trang. Khóa 1, 2, 3 ứng với chỉ số trang trong request.

```json
{
  "1": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [
        {
          "user_id": "41",
          "full_name": "Nguyễn An (QA)",
          "phone": "0900000041",
          "role_id": "4",
          "is_active": "1",
          "created_at": "2026-11-25T02:00:00Z",
          "updated_at": "2026-11-25T02:00:00Z"
        }
      ],
      "number": 0,
      "totalElements": 2,
      "totalPages": 2
    }
  },
  "2": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [
        {
          "user_id": "42",
          "full_name": "Nguyễn An (QA)",
          "phone": "0900000041",
          "role_id": "4",
          "is_active": "1",
          "created_at": "2026-11-25T02:00:00Z",
          "updated_at": "2026-11-25T02:00:00Z"
        }
      ],
      "number": 1,
      "totalElements": 2,
      "totalPages": 2
    }
  },
  "3": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [],
      "number": 2,
      "totalElements": 2,
      "totalPages": 2
    }
  }
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 403 Forbidden
- 1000: OK
- 3102: Admin role required
```

### ADMIN_GET_USER_DETAILS · [MATCH]

GET `/api/v1/admin/users/{id}` · Excel dòng 20. ID và is_active ở UserDetailsResponse là chuỗi.

Wire: [MATCH] `—` → `UserDetailsResponse`, 200 · ADMIN · [AdminUserController](../../backend/src/main/java/com/example/drmayday/features/admin/controller/AdminUserController.java).

```json
{
  "path": {
    "id": "41"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "user_id": "41",
      "full_name": "Nguyễn An (QA)",
      "phone": "0900000041",
      "role_id": "4",
      "is_active": "1",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
- 3007: User account not found
```

### ADMIN_CREATE_PERSON · [MATCH]

POST `/api/v1/admin/persons` · Excel dòng 21. Tạo person trước; giữ person_id số trong kết quả.

Wire: [MATCH] `CreatePersonRequest` → `PersonProfileResponse`, 201 · ADMIN · [AdminUserController](../../backend/src/main/java/com/example/drmayday/features/admin/controller/AdminUserController.java).

```json
{
  "body": {
    "full_name": "Nguyễn An (QA)",
    "phone_number": "0900000041"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "person_id": 52,
      "full_name": "Nguyễn An (QA)",
      "phone_number": "0900000041",
      "date_of_birth": "1998-03-12",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 401 Unauthorized / 403 Forbidden
- 1001: Created successfully
- 2001: Missing required parameter
- 2002: Invalid parameter type
- 2003: Invalid parameter value (full_name rỗng, date_of_birth ở tương lai hoặc gender ngoài Nam/Nu)
- 2004: Invalid phone number format
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3102: Admin role required
```

### ADMIN_CREATE_USER · [MATCH]

POST `/api/v1/admin/users` · Excel dòng 22. Dùng person_id đã tạo, role_id tồn tại; trả ID số và is_active boolean.

Wire: [MATCH] `CreateUserRequest` → `CreatedUserResponse`, 201 · ADMIN · [AdminUserController](../../backend/src/main/java/com/example/drmayday/features/admin/controller/AdminUserController.java).

```json
{
  "body": {
    "person_id": 52,
    "role_id": 4,
    "username": "qa41",
    "password": "Demo-only-41"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "user_id": 41,
      "person_id": 52,
      "role_id": 4,
      "username": "qa41",
      "is_active": true,
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 404 Not Found / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter
- 2002: Invalid parameter type
- 2003: Invalid parameter value (role_id không tồn tại hoặc username không hợp lệ)
- 3011: Person already has a user account
- 3014: Person not found
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3102: Admin role required
```

### ADMIN_CREATE_PATIENT · [MATCH]

POST `/api/v1/admin/patients` · Excel dòng 23. Tạo hồ sơ bệnh nhân từ person_id, trùng hồ sơ → 409/3012.

Wire: [MATCH] `CreatePatientRequest` → `PatientProfileResponse`, 201 · ADMIN · [AdminUserController](../../backend/src/main/java/com/example/drmayday/features/admin/controller/AdminUserController.java).

```json
{
  "body": {
    "person_id": 52,
    "his_code": "HIS-QA-52"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "person_id": 52,
      "his_code": "HIS-QA-52",
      "occupation": "Khac"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 404 Not Found / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter
- 2002: Invalid parameter type
- 2003: Invalid parameter value (occupation không thuộc danh sách cho phép)
- 2004: Invalid phone number format
- 3012: Person is already registered as a patient
- 3014: Person not found
- 3015: Patient HIS code already exists
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3102: Admin role required
```

### ADMIN_CREATE_STAFF · [MATCH]

POST `/api/v1/admin/staff` · Excel dòng 24. Gắn person_id vào branch_id. Biến thể PDF tạo kèm tài khoản được ghi riêng.

Wire: [MATCH] `CreateStaffRequest` → `EmployeeProfileResponse`, 201 · ADMIN · [AdminUserController](../../backend/src/main/java/com/example/drmayday/features/admin/controller/AdminUserController.java).

```json
{
  "body": {
    "person_id": 52,
    "branch_id": 1
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "person_id": 52,
      "branch_id": 1
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 404 Not Found / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter
- 2002: Invalid parameter type
- 2003: Invalid parameter value (branch_id không tồn tại)
- 3013: Person is already registered as an employee
- 3014: Person not found
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3102: Admin role required
```

### ADMIN_EDIT_USER · [MATCH]

PUT `/api/v1/admin/users/{id}` · Excel dòng 25. Sửa tài khoản bằng ID. Đọc is_active dạng chuỗi.

Wire: [MATCH] `EditUserRequest` → `UserResponse`, 200 · ADMIN · [AdminUserController](../../backend/src/main/java/com/example/drmayday/features/admin/controller/AdminUserController.java).

```json
{
  "body": {
    "full_name": "Nguyễn An (QA)"
  },
  "path": {
    "id": "41"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "user_id": "41",
      "full_name": "Nguyễn An (QA)",
      "phone": "0900000041",
      "role_id": "4",
      "is_active": "1",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
- 3007: User not found
```

### ADMIN_DELETE_USER · [MISSING]

DELETE `/api/v1/admin/users/{id}` · Excel dòng 26. Admin xóa theo user_id. Giữ lịch sử y tế, đóng liên kết thiết bị. Tài khoản vắng → 404/3007. Schema J26/K26, lỗi M26.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object {} [X]
```

```json
{
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {}
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
- 3007: User not found
```

### ADMIN_ASSIGN_USER · [MISSING]

POST `/api/v1/admin/users/assign` · Excel dòng 27. Gửi user_id, branch_id, department_id, room_id. Quan hệ khoa/phòng chưa có trong cấu trúc BE hiện tại. Schema J27/K27, lỗi M27.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- user_id: string [O]
- branch_id: string [O]
- department_id: string [O]
- room_id: string [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: staff_id, user_id, branch_id, department_id, room_id
```

```json
{
  "body": {
    "user_id": "41",
    "branch_id": "1",
    "department_id": "1",
    "room_id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "user_id": "41",
      "staff_id": "1",
      "branch_id": "1",
      "department_id": "1",
      "room_id": "1"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request
- 1000: OK
- 2003: Invalid room or department
```

### RBAC_SET_ROLE · [MISSING]

POST `/api/v1/roles` · Excel dòng 29. Tạo role_name, description, parent_role_id. Mock kiểm tra vai trò cha tồn tại. Schema J29/K29, lỗi M29.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- role_name: string [O]
- description: string [X]
- parent_role_id: string [X]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: role_id, role_name, description, parent_role_id
```

```json
{
  "body": {
    "role_name": "bac_si"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "role_id": "4",
      "role_name": "bac_si",
      "description": "Mô tả mẫu",
      "parent_role_id": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 409 Conflict
- 1001: Created successfully
```

### RBAC_GET_ROLE · [MISSING]

GET `/api/v1/roles` · Excel dòng 30. Trả danh sách role_id, role_name, description, parent_role_id; mapper dựng cây từ quan hệ cha. Schema J30/K30, lỗi M30.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: role_id, role_name, description, parent_role_id
```

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "role_id": "4",
        "role_name": "bac_si",
        "description": "Mô tả mẫu",
        "parent_role_id": null
      }
    ]
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": []
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK
- 1000: OK
```

### RBAC_SET_PERMISSION · [MISSING]

POST `/api/v1/permissions` · Excel dòng 31. Tạo permission_name và description. Không dùng editPermission thay thao tác tạo. Schema J31/K31, lỗi M31.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- permission_name: string [O]
- description: string [X]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: permission_id, permission_name, description
```

```json
{
  "body": {
    "permission_name": "view_medical_records"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "permission_id": "1",
      "permission_name": "view_medical_records",
      "description": "Mô tả mẫu"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 409 Conflict
- 1001: Created successfully
```

### RBAC_GET_LIST_PERMISSION · [MISSING]

GET `/api/v1/permissions` · Excel dòng 32. Trả tập quyền để chọn khi gán role. GET quyền của một role chỉ chứa tập đã gán. Schema J32/K32, lỗi M32.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: permission_id, permission_name, description
```

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "permission_id": "1",
        "permission_name": "view_medical_records",
        "description": "Mô tả mẫu"
      }
    ]
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": []
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK
- 1000: OK
```

### RBAC_EDIT_PERMISSION · [MATCH]

PUT `/api/v1/permissions/{id}` · Excel dòng 33. BE hỗ trợ thêm group_name tùy chọn. Map các field đã biết.

Wire: [MATCH] `EditPermissionRequest` → `PermissionResponse`, 200 · ADMIN · [PermissionController](../../backend/src/main/java/com/example/drmayday/features/rbac/controller/PermissionController.java).

```json
{
  "body": {
    "permission_name": "view_medical_records"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "permission_id": "1",
      "permission_name": "view_medical_records",
      "description": "Mô tả mẫu",
      "group_name": "Ghi nhận QA"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
```

### RBAC_DELETE_PERMISSION · [MATCH]

DELETE `/api/v1/permissions/{id}` · Excel dòng 34. Xóa thành công trả Void. Không tìm thấy quyền → 404.

Wire: [MATCH] `—` → `Void`, 200 · ADMIN · [PermissionController](../../backend/src/main/java/com/example/drmayday/features/rbac/controller/PermissionController.java).

```json
{
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công"
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
```

### RBAC_SET_ROLE_PERMISSIONS · [MATCH]

POST `/api/v1/roles/{role_id}/permissions` · Excel dòng 35. Gửi toàn bộ permission_ids dưới dạng mảng chuỗi. Service thay tập liên kết.

Wire: [MATCH] `SetRolePermissionsRequest` → `Void`, 200 · ADMIN · [RolePermissionController](../../backend/src/main/java/com/example/drmayday/features/rbac/controller/RolePermissionController.java).

```json
{
  "body": {
    "permission_ids": [
      "1"
    ]
  },
  "path": {
    "role_id": "4"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công"
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request
- 1000: OK
```

### RBAC_GET_ROLE_PERMISSION · [MATCH]

GET `/api/v1/roles/{role_id}/permissions` · Excel dòng 36. Danh sách quyền theo role, không cần role ADMIN để đọc.

Wire: [MATCH] `—` → `List<PermissionResponse>`, 200 · JWT · [RolePermissionController](../../backend/src/main/java/com/example/drmayday/features/rbac/controller/RolePermissionController.java).

```json
{
  "path": {
    "role_id": "4"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "permission_id": "1",
        "permission_name": "view_medical_records",
        "description": "Mô tả mẫu",
        "group_name": "Ghi nhận QA"
      }
    ]
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": []
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
```

### RBAC_DELETE_ROLE_PERMISSIONS · [MATCH]

DELETE `/api/v1/roles/{role_id}/permissions/{permission_id}` · Excel dòng 37. Xóa đúng một liên kết role/permission.

Wire: [MATCH] `—` → `Void`, 200 · ADMIN · [RolePermissionController](../../backend/src/main/java/com/example/drmayday/features/rbac/controller/RolePermissionController.java).

```json
{
  "path": {
    "role_id": "4",
    "permission_id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công"
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [CreatePatientRequest](../../backend/src/main/java/com/example/drmayday/features/admin/dto/CreatePatientRequest.java) | `person_id: int64`, `his_code: string`, `occupation: string`, `ethnicity: string`, `health_insurance_number: string`, `health_insurance_valid_until: date`, `emergency_contact_name_address: string`, `emergency_contact_phone: string` |
| [CreatePersonRequest](../../backend/src/main/java/com/example/drmayday/features/admin/dto/CreatePersonRequest.java) | `full_name: string`, `phone_number: string`, `date_of_birth: date`, `gender: string`, `province_city: string`, `ward_commune: string`, `address_line: string` |
| [CreateStaffRequest](../../backend/src/main/java/com/example/drmayday/features/admin/dto/CreateStaffRequest.java) | `person_id: int64`, `branch_id: int64` |
| [CreateUserRequest](../../backend/src/main/java/com/example/drmayday/features/admin/dto/CreateUserRequest.java) | `person_id: int64`, `role_id: int64`, `username: string`, `password: string`, `is_active: boolean` |
| [CreatedUserResponse](../../backend/src/main/java/com/example/drmayday/features/admin/dto/CreatedUserResponse.java) | `user_id: int64`, `person_id: int64`, `role_id: int64`, `username: string`, `is_active: boolean`, `created_at: datetime`, `updated_at: datetime` |
| [EditPermissionRequest](../../backend/src/main/java/com/example/drmayday/features/rbac/dto/EditPermissionRequest.java) | `permission_name: string`, `description: string`, `group_name: string` |
| [EditUserRequest](../../backend/src/main/java/com/example/drmayday/features/admin/dto/EditUserRequest.java) | `full_name: string`, `role_id: string`, `is_active: string` |
| [EmployeeProfileResponse](../../backend/src/main/java/com/example/drmayday/features/profile/dto/EmployeeProfileResponse.java) | `person_id: int64`, `branch_id: int64` |
| [PatientProfileResponse](../../backend/src/main/java/com/example/drmayday/features/profile/dto/PatientProfileResponse.java) | `person_id: int64`, `his_code: string`, `occupation: string`, `ethnicity: string`, `health_insurance_number: string`, `health_insurance_valid_until: date`, `emergency_contact_name_address: string`, `emergency_contact_phone: string` |
| [PermissionResponse](../../backend/src/main/java/com/example/drmayday/features/rbac/dto/PermissionResponse.java) | `permission_id: string`, `permission_name: string`, `description: string`, `group_name: string` |
| [PersonProfileResponse](../../backend/src/main/java/com/example/drmayday/features/profile/dto/PersonProfileResponse.java) | `person_id: int64`, `full_name: string`, `date_of_birth: date`, `gender: string`, `phone_number: string`, `province_city: string`, `ward_commune: string`, `address_line: string`, `created_at: datetime`, `updated_at: datetime` |
| [SetRolePermissionsRequest](../../backend/src/main/java/com/example/drmayday/features/rbac/dto/SetRolePermissionsRequest.java) | `permission_ids: List<string>` |
| [UserDetailsResponse](../../backend/src/main/java/com/example/drmayday/features/admin/dto/UserDetailsResponse.java) | `user_id: string`, `full_name: string`, `phone: string`, `role_id: string`, `is_active: string`, `created_at: string`, `updated_at: string` |
| [UserResponse](../../backend/src/main/java/com/example/drmayday/features/admin/dto/UserResponse.java) | `user_id: string`, `full_name: string`, `phone: string`, `role_id: string`, `is_active: string`, `created_at: string`, `updated_at: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["admin-users-rbac"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra hồ sơ người và vai trò."
  },
  "401": {
    "code": "3002",
    "message": "Phiên hết hạn"
  },
  "403": {
    "code": "3106",
    "message": "Không có quyền"
  },
  "404": {
    "code": "2006",
    "message": "Không tìm thấy tài nguyên"
  },
  "500": {
    "code": "9999",
    "message": "Lỗi hệ thống nội bộ"
  }
}
```


## 5. Offline & Local Storage Behavior

Không giữ danh sách quản trị sau logout; thay quyền và điều chuyển chỉ thực hiện online. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Tạo người thành công nhưng tạo tài khoản lỗi: giữ person_id, thử lại đúng bước. POST quyền thay toàn bộ tập. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Admin, người dùng đọc quyền được phép, hoàn tất đường đi “Quản trị → tạo người → tài khoản → hồ sơ con → phân công → gán tập quyền”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “person_id đã tồn tại, role hợp lệ, quyền chọn không trùng” → thấy “Kiểm tra hồ sơ người và vai trò.” và không phát mutation.
- [ ] Tạo người thành công nhưng tạo tài khoản lỗi: giữ person_id, thử lại đúng bước. POST quyền thay toàn bộ tập.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Tạo người rồi giả lập lỗi khi tạo tài khoản. Retry dùng person_id đã cấp; không tạo lại người.
- [ ] Admin thay tập permission_ids, tải lại xác nhận quyền bị bỏ đã biến mất. Bệnh nhân gọi mutation quản trị nhận 403.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
