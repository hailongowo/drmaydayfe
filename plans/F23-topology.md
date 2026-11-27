# Kế hoạch F23 · Chi nhánh, khoa và phòng khám (`topology`)

**Duyệt triển khai ngày 2026-11-27**  
agy CLI · Gemini 4 Neon (Medium) · phiên `5b29c929-250f-434e-b4d1-e781aa0508db` · [Prompt F23](F23-topology.prompt.md).

- Duyệt bổ sung nút lối tắt `"Xem chi nhánh & phòng khám"` trong thẻ `Thông tin nhân viên` (`bac_si`/`dieu_duong`) của F03 `ProfileScreen.tsx` để mở thẳng F23 lọc sẵn theo `branch_id` hiện tại (giữ nguyên `branch_id` chỉ đọc trên F03, không đổi logic lưu F03).
- Duyệt giữ trường tùy chọn `department_id` trên dữ liệu phòng ở riêng lớp `mock`/domain để dựng đúng cây 3 tầng `Chi nhánh → Khoa → Phòng` trên `mock`, trong khi `remote` bám đúng `RoomResponse` thật và trả `unsupported` với **0 HTTP call** cho 5 API `/api/v1/departments*` (**không suy ra khoa từ `branch_id`**).
- Duyệt cấu hình `EXPO_PUBLIC_TOPOLOGY_SOURCE` kế thừa `EXPO_PUBLIC_AUTH_SOURCE` (`remote | mock | off`), gọi thật 10 endpoint `/api/v1/branches*` và `/api/v1/rooms*` ở `remote` (không fallback sang mock khi lỗi), validate client trả `"Nhập tên và chọn chi nhánh đang hoạt động."` (0 mutation), đổi chi nhánh tự làm sạch phòng cũ (và khoa cũ ở `mock`), xử lý đủ ràng buộc phụ thuộc (`2107` chi nhánh cuối, `2102` còn phụ thuộc, `2105` phòng có phiên khám, `2106` chi nhánh ngừng hoạt động, `2104` trùng tên), giữ nguyên danh sách & cache sau lỗi.
- Duyệt phân quyền: mọi vai trò đã xác thực đọc/lọc/chọn nơi khám, chỉ `admin` ghi (`403/3102` với vai trò khác), `401` khóa phiên; cache mã hóa AES-256-GCM slot `'topology'` tách theo `(environment, source, accountId, role)` và filter `branch_id` (5m/24h), khóa double-submit `slow`, đối soát `offline-after` bằng `GET`, dọn sạch RAM và cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, Expo export iOS/Android cho QA (`mobile/dist/f23-qa`) và remote (`mobile/dist/f23-remote`), cập nhật đúng 1 dòng `F23 · topology` (`Chờ kiểm thử`) vào `CHECKPOINTS.md` (không chèn dòng trống).

---

## 1. Mục tiêu, điểm vào & đối chiếu Backend

- **Feature ID:** `F23 · topology` (Ưu tiên P2, phụ thuộc `F01`, tích hợp tùy chọn `F03`).
- **Điểm vào màn hình:** Trang chủ (`App.tsx`) cho mọi vai trò hợp lệ, F03 `ProfileScreen.tsx` (thẻ nhân viên lọc sẵn `branch_id`), và deep link `drmayday://topology` (hỗ trợ `?branchId=<id>`).
- **Đối chiếu Backend:** Đủ 10/10 endpoint cho Chi nhánh (`BranchController`) và Phòng khám (`RoomController`), bảo vệ `ADMIN` cho ghi và `JWT` cho đọc; 5 endpoint Khoa (`/api/v1/departments*`) là `[MISSING]`.

## 2. Bảng 15 thao tác API & Mapper

- **Chi nhánh (5 · `[MATCH]`):** `POST/GET /api/v1/branches`, `GET/PUT/DELETE /api/v1/branches/{id}` — `remote` gọi HTTP thật, `mock` hỗ trợ đầy đủ (`2107` trước `2102`).
- **Phòng khám (5 · `[MATCH]`):** `POST/GET /api/v1/rooms` (query `branch_id`), `GET/PUT/DELETE /api/v1/rooms/{id}` — `branch_id` chuỗi JSON trên request, `remote` gọi HTTP thật, chặn `2105`/`2106`/`2104`.
- **Khoa (5 · `[MISSING]`):** `POST/GET /api/v1/departments`, `GET/PUT/DELETE /api/v1/departments/{id}` — `mock` chạy cùng nguồn; **`remote` trả `unsupported` (0 HTTP)**.

## 3. Thứ tự triển khai theo 5 giai đoạn

1. **Data/DTO & Fixture** — `mobile/src/topology/{contracts,mock,remote}.ts`: domain models, `topologyValidationMessage = "Nhập tên và chọn chi nhánh đang hoạt động."`, `MockTopologySource` (seed chi nhánh hoạt động, có phụ thuộc, trống, tạm ngưng `status: false`, phòng có phiên khám `2105` & phòng trống, khoa theo chi nhánh), `RemoteTopologySource` (10 API thật + 5 API `/departments*` trả `unsupported` 0 HTTP).
2. **Repository & Cache mã hóa** — `mobile/src/topology/{cache,repository}.ts`, `profile/nativeCache.ts`, `auth/{sessionStore,session}.ts`, `nativeSession.ts`: `encryptedCacheStorage('topology')` (AES-256-GCM, 5m/24h, tách filter `branch_id`), `reconcilePendingMutation` chỉ bằng `GET`, dọn sạch khi logout offline.
3. **State & Logic vòng đời** — `mobile/src/topology/state.ts`: 5 trạng thái UI, SWR, `selectBranch` tự làm sạch phòng/khoa cũ, CRUD `admin`, chống double-submit `slow`, generation guard, đối soát `offline-after`, `stop()` xóa sạch RAM.
4. **UI & Điều hướng** — `mobile/src/topology/TopologyScreen.tsx`, `ProfileScreen.tsx`, `App.tsx`, `.env.example`.
5. **Verification & Checkpoint** — `mobile/tests/topology.test.mjs`, `npm.cmd run check`, Expo export `f23-qa` & `f23-remote`, cập nhật đúng 1 dòng `F23 · topology` vào `CHECKPOINTS.md`.
