# Kế hoạch F24 · Quản trị người dùng và phân quyền RBAC (`admin-users-rbac`)

**Duyệt triển khai ngày 2026-11-27**  
agy CLI · Gemini 4 Neon (Medium) · phiên `dc7399e9-e23e-4620-ab3e-fb8f3d21b4b9` · [Prompt F24](F24-admin-users-rbac.prompt.md).

- Duyệt lưu `roleId?: number` tùy chọn trong `StoredSession` (F01) lấy từ `LoginResponse.user_info.role_id` (fallback bảng seed `admin=1, bac_si=2, dieu_duong=3, benh_nhan=4` cho phiên cũ) để gọi đúng `GET /api/v1/roles/{role_id}/permissions`, giữ nguyên hành vi đăng nhập/logout hiện tại của F01.
- Duyệt phân quyền & phạm vi hiển thị: chỉ `admin` mở được route `'admin-rbac'` và deep link `drmayday://admin-rbac`; các vai trò khác (`benh_nhan`, `bac_si`, `dieu_duong`) bị chặn hoàn toàn route/deep link và chỉ hiển thị thẻ chỉ-đọc `"Quyền vai trò của tôi"` trên Trang chủ gọi `GET /api/v1/roles/{ownRoleId}/permissions` (chặn `403/3102` với mọi `role_id` khác và mọi thao tác quản trị).
- Duyệt liên kết trực tiếp F23 (`TopologyRepository` cùng nguồn `remote | mock`) để chọn chi nhánh đang hoạt động cho `POST /api/v1/admin/staff` và cây `Chi nhánh → Khoa → Phòng` cho `POST /api/v1/admin/users/assign` (`mock`).
- Duyệt cấu hình `EXPO_PUBLIC_ADMIN_RBAC_SOURCE` kế thừa `EXPO_PUBLIC_AUTH_SOURCE` (`remote | mock | off`): `remote` gọi HTTP thật cho đúng **12 endpoint có trên BE** (không fallback sang mock khi lỗi, chuẩn hóa đúng kiểu `int64` vs chuỗi `is_active` và 2 định dạng datetime BE) và trả `unsupported` với **0 HTTP call** cho **6 endpoint `[MISSING]`**; `mock` hỗ trợ đủ **18 thao tác** cùng phân trang `page=1/2/3`, `limit=1` và cây vai trò theo `parent_role_id`.
- Duyệt luồng tạo tuần tự giữ `person_id` khi bước tạo tài khoản gặp lỗi (retry chỉ gọi `POST /admin/users`, không tạo lại người), `POST /roles/{role_id}/permissions` thay toàn bộ tập quyền + tự tải lại xác nhận, validate client trả `"Kiểm tra hồ sơ người và vai trò."` (0 mutation), chặn thay quyền & điều chuyển khi offline, cache AES-256-GCM slot `'admin-rbac'` (5m/24h trong phiên), khóa double-submit `slow`, đối soát `offline-after` bằng `GET`, dọn sạch RAM và cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, Expo export iOS/Android cho QA (`mobile/dist/f24-qa`) và remote (`mobile/dist/f24-remote`), cập nhật đúng 1 dòng `F24 · admin-users-rbac` (`Chờ kiểm thử`) vào `CHECKPOINTS.md` (không chèn dòng trống).

---

## 1. Mục tiêu, điểm vào & đối chiếu Backend

- **Feature ID:** `F24 · admin-users-rbac` (Ưu tiên P2, phụ thuộc `F01`, `F23`).
- **Điểm vào màn hình:** Trang chủ (`App.tsx`: nút `"Quản trị người dùng & RBAC"` cho `admin`; thẻ chỉ-đọc `"Quyền vai trò của tôi"` cho `benh_nhan`/`bac_si`/`dieu_duong`) và deep link `drmayday://admin-rbac` (chỉ `admin`).
- **Đối chiếu Backend:** Đủ 12/18 endpoint trên `AdminUserController`, `PermissionController`, `RolePermissionController`; 6 endpoint `[MISSING]` (`DELETE /admin/users/{id}`, `POST /admin/users/assign`, `POST/GET /roles`, `POST/GET /permissions`). Lưu ý `UserResponse`/`EditUserRequest` dùng `is_active` dạng chuỗi `"1"`/`"0"` trong khi `CreateUserRequest`/`CreatedUserResponse` dùng `boolean` và `int64`.

## 2. Bảng 18 thao tác API

- **Quản trị người dùng có trên BE (7):** `GET /api/v1/admin/users` (`[MISMATCH]` Spring `Page<UserResponse>`, `page` từ `1`), `GET /api/v1/admin/users/{id}`, `POST /api/v1/admin/persons`, `POST /api/v1/admin/users`, `POST /api/v1/admin/patients`, `POST /api/v1/admin/staff`, `PUT /api/v1/admin/users/{id}`.
- **Quản trị người dùng `[MISSING]` (2):** `DELETE /api/v1/admin/users/{id}`, `POST /api/v1/admin/users/assign` — `remote` trả `unsupported` (0 HTTP), `mock` hỗ trợ.
- **RBAC có trên BE (5):** `PUT /api/v1/permissions/{id}`, `DELETE /api/v1/permissions/{id}`, `POST /api/v1/roles/{role_id}/permissions` (thay toàn bộ `permission_ids`), `GET /api/v1/roles/{role_id}/permissions` (JWT, FE khóa non-admin chỉ đọc `ownRoleId`), `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}`.
- **RBAC `[MISSING]` (4):** `POST/GET /api/v1/roles` (cây từ `parent_role_id`), `POST/GET /api/v1/permissions` — `remote` trả `unsupported` (0 HTTP), `mock` hỗ trợ.

## 3. Thứ tự triển khai theo 5 giai đoạn

1. **Data/DTO & Fixture** — `mobile/src/admin-rbac/{contracts,mock,remote}.ts`: 18 thao tác, `adminRbacValidationMessage = "Kiểm tra hồ sơ người và vai trò."`, `buildRoleTree`, `MockAdminRbacSource` (seed phân trang `page=1/2/3`, `limit=1`, `user-create-fail`), `RemoteAdminRbacSource` (12 API thật + 6 API `[MISSING]` trả `unsupported` 0 HTTP).
2. **Repository & Cache mã hóa** — `mobile/src/admin-rbac/{cache,repository}.ts`, `profile/nativeCache.ts`, `auth/{sessionStore,session}.ts`, `nativeSession.ts`, `.env.example`: slot `'admin-rbac'` AES-256-GCM (5m/24h), `roleId?: number` tùy chọn trong `StoredSession`, đối soát `offline-after` bằng `GET`, dọn sạch khi logout offline.
3. **State & Logic vòng đời** — `mobile/src/admin-rbac/state.ts`: 5 trạng thái UI, wizard 5 bước giữ `person_id` khi retry, chặn mutation khi offline, chống double-submit `slow`, generation guard, `stop()` xóa sạch RAM.
4. **UI & Điều hướng** — `mobile/src/admin-rbac/AdminRbacScreen.tsx`, `App.tsx`.
5. **Verification & Checkpoint** — `mobile/tests/admin-rbac.test.mjs`, `npm.cmd run check`, Expo export `f24-qa` & `f24-remote`, cập nhật đúng 1 dòng `F24 · admin-users-rbac` vào `CHECKPOINTS.md`.
