# Prompt phiên agy CLI F24 · Quản trị người dùng và phân quyền RBAC (`admin-users-rbac`)

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng quy trình trong `PROMPTS.md` và dùng stack hiện có. Phiên này chỉ xử lý F24 `admin-users-rbac`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/admin-users-rbac.spec.md`. Khảo sát phần tích hợp F01 (`auth/session`), F23 (`topology` · chi nhánh/khoa/phòng), cache, phiên và các adapter mẫu có cả `remote` + `mock` (như F17/F18/F23). Đọc `AdminUserController`, `PermissionController`, `RolePermissionController`, toàn bộ DTO liên quan (`CreatePersonRequest`, `CreateUserRequest`, `CreatedUserResponse`, `CreatePatientRequest`, `CreateStaffRequest`, `EditUserRequest`, `UserResponse`, `UserDetailsResponse`, `EditPermissionRequest`, `PermissionResponse`, `SetRolePermissionsRequest`), service, security và `ErrorCode` (`3007`, `3011`–`3015`, `3102`, `2001`–`2004`) để xác minh hợp đồng thật.

Liệt kê method/path, phân loại (`MATCH`/`MISMATCH`/`MISSING`), nguồn và mapper cho đủ **18 thao tác**:
- Quản trị người dùng có trên BE (7):
  - `GET /api/v1/admin/users` (`[MISMATCH]` Spring `Page<UserResponse>`, `page` bắt đầu từ `1`, `limit`, `is_active` dạng chuỗi `"1"`/`"0"`)
  - `GET /api/v1/admin/users/{id}`, `POST /api/v1/admin/persons` (`person_id: int64`), `POST /api/v1/admin/users` (`person_id`, `role_id` `int64`, `is_active: boolean`), `POST /api/v1/admin/patients`, `POST /api/v1/admin/staff` (chọn `branch_id` từ F23), `PUT /api/v1/admin/users/{id}` (`is_active` chuỗi)
- Quản trị người dùng `[MISSING]` (2):
  - `DELETE /api/v1/admin/users/{id}`, `POST /api/v1/admin/users/assign` (`user_id`, `branch_id`, `department_id`, `room_id`)
- RBAC có trên BE (5):
  - `PUT /api/v1/permissions/{id}`, `DELETE /api/v1/permissions/{id}`, `POST /api/v1/roles/{role_id}/permissions` (`permission_ids: string[]` thay toàn bộ tập quyền), `GET /api/v1/roles/{role_id}/permissions` (JWT bất kỳ đọc được quyền theo role để mobile điều hướng), `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}`
- RBAC `[MISSING]` (4):
  - `POST /api/v1/roles`, `GET /api/v1/roles` (dựng cây vai trò từ `parent_role_id`), `POST /api/v1/permissions`, `GET /api/v1/permissions`

Chốt rõ:
- Cấu hình nguồn `EXPO_PUBLIC_ADMIN_RBAC_SOURCE` kế thừa `EXPO_PUBLIC_AUTH_SOURCE` (`remote | mock | off`):
  - Bản **`remote`** gọi HTTP thật cho đúng **12 endpoint có trên BE** (không fallback sang mock khi lỗi), và trả `unsupported` với **0 HTTP call** cho **6 endpoint `[MISSING]`** (`DELETE /admin/users/{id}`, `POST /admin/users/assign`, `POST/GET /roles`, `POST/GET /permissions`).
  - Bản **`mock`** hỗ trợ đủ **18 thao tác** cùng nguồn (bao gồm phân trang `page=1/2/3`, `limit=1` trên `GET /admin/users`, cây vai trò từ `parent_role_id`, và liên kết `branch_id` với F23).
- Luồng tạo tuần tự **Tạo người (`POST /admin/persons`) → Tạo tài khoản (`POST /admin/users`) → Tạo hồ sơ con (`patients`/`staff`) → Phân công (`assign` QA) → Gán tập quyền (`POST /roles/{id}/permissions`)**:
  - **Giữ lại `person_id` khi bước tạo người thành công nhưng bước tạo tài khoản gặp lỗi** → retry chỉ gọi lại `POST /admin/users` dùng `person_id` đã cấp, **không tạo lại người**.
  - `POST /api/v1/roles/{role_id}/permissions` gửi toàn bộ `permission_ids` không trùng và **thay toàn bộ tập quyền**; tải lại xác nhận quyền bị bỏ đã biến mất.
- Validate client trả đúng thông điệp **`"Kiểm tra hồ sơ người và vai trò."`** với **0 mutation** (kiểm `person_id`, `role_id` hợp lệ, quyền chọn không trùng, SĐT/tên/username/password hợp lệ).
- Phân quyền & Offline:
  - **`admin`**: toàn quyền quản trị người dùng + RBAC (tham chiếu Web Admin, gọn trên mobile).
  - **Người dùng đã đăng nhập khác (`benh_nhan`, `bac_si`, `dieu_duong`)**: chỉ được **đọc quyền của vai trò mình** (`GET /api/v1/roles/{role_id}/permissions`), **chặn mọi thao tác quản trị** (`403/3102`) cả trên UI, repository lẫn deep link `drmayday://admin-rbac`.
  - **Offline (§5):** **Không giữ danh sách quản trị sau logout**; thay quyền và điều chuyển **chỉ thực hiện online** (chặn ngay khi offline); cache mã hóa AES-256-GCM tách tài khoản/vai trò/nguồn (5m/24h trong phiên hợp lệ), chống double-submit `slow`, đối soát `offline-after` bằng `GET`, dọn sạch RAM và cache khi logout offline.

Trả Markdown có mục tiêu, điểm vào (Trang chủ, deep link `drmayday://admin-rbac`), phụ thuộc (F01, F23), bảng 18 thao tác và các task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, kèm file và điều kiện xong. Ghi riêng kế hoạch tự động, backend và iPhone/Android thật. Dừng rồi chờ duyệt. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F24-admin-users-rbac.md` đã duyệt và triển khai riêng F24. Chạy kiểm tra và export nếu khả dụng, ghi đúng một dòng F24 vào `CHECKPOINTS.md` (không chèn dòng trống). Tách bằng chứng tự động/mock, backend và thiết bị thật, ghi các hạng mục còn chờ. Dừng để điều phối viên kiểm tra.
