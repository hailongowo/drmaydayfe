# Prompt phiên agy CLI F23 · Chi nhánh, khoa và phòng khám (`topology`)

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng quy trình trong `PROMPTS.md` và dùng stack hiện có. Phiên này chỉ xử lý F23 `topology`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/topology.spec.md`. Khảo sát phần tích hợp F01 (`auth/session`), F03 (`profile` có hiển thị chi nhánh), cache, phiên và các adapter mẫu có cả `remote` + `mock` (như F17/F18). Đọc `BranchController`, `RoomController`, toàn bộ DTO (`CreateBranchRequest`, `EditBranchRequest`, `BranchResponse`, `CreateRoomRequest`, `EditRoomRequest`, `RoomResponse`), service (`BranchServiceImpl`, `RoomServiceImpl`), entity, security và `ErrorCode` (`2102`, `2105`, `2107`, `2003`, `2006`, `3102`) để xác minh hợp đồng thật.

Liệt kê method/path, phân loại (`MATCH`/`MISMATCH`/`MISSING`), nguồn và mapper cho đủ **15 thao tác**:
- Chi nhánh (5 — có trên BE): `POST/GET /api/v1/branches`, `GET/PUT/DELETE /api/v1/branches/{id}`
- Phòng khám (5 — có trên BE): `POST/GET /api/v1/rooms` (lọc query `branch_id`), `GET/PUT/DELETE /api/v1/rooms/{id}`
- Khoa (5 — `[MISSING]`): `POST/GET /api/v1/departments`, `GET/PUT/DELETE /api/v1/departments/{id}`

Chốt rõ:
- Cấu hình nguồn `EXPO_PUBLIC_TOPOLOGY_SOURCE` kế thừa `EXPO_PUBLIC_AUTH_SOURCE` (`remote | mock | off`):
  - Bản **`remote`** gọi thật 10 endpoint `/api/v1/branches*` và `/api/v1/rooms*` (không fallback sang mock khi lỗi), và trả `unsupported` với **0 HTTP call** cho 5 endpoint `/api/v1/departments*` (`[MISSING]`). **Không suy ra khoa từ `branch_id`**.
  - Bản **`mock`** hỗ trợ đủ 15 thao tác cùng nguồn (cây Chi nhánh → Khoa → Phòng, kèm quản trị gọn CRUD cho `admin` tham chiếu Web Admin).
- Quy tắc nhập liệu & lỗi: tên và địa chỉ chi nhánh bắt buộc; phòng cần `branch_id` thuộc chi nhánh đang hoạt động; đổi chi nhánh trong form lọc/chọn nơi khám phải **làm sạch phòng cũ**; vi phạm validate client trả đúng thông điệp `"Nhập tên và chọn chi nhánh đang hoạt động."` với **0 mutation**.
- Ràng buộc xóa phụ thuộc: chặn xóa chi nhánh cuối cùng (`2107`) hoặc chi nhánh còn phụ thuộc (`2102`), chặn xóa phòng đã có phiên khám (`2105`); sau lỗi danh sách và cache xác nhận giữ nguyên.
- Phân quyền: mọi tài khoản đã xác thực (`benh_nhan`, `bac_si`, `dieu_duong`, `admin`) đều **đọc** và lọc/chọn nơi khám; chỉ **`admin`** có quyền tạo/sửa/xóa (chặn vai trò khác với `403/3102`); `401` khóa phiên.
- Cache mã hóa AES-256-GCM tách theo `(environment, source, accountId, role)` và filter `branch_id` (TTL 5m/24h), chống double-submit `slow`, đối soát `offline-after` bằng `GET`, dọn sạch RAM và cache khi logout offline, deep link `drmayday://topology`.

Trả Markdown có mục tiêu, điểm vào (Trang chủ, F03 Hồ sơ/chi nhánh nếu phù hợp, deep link `drmayday://topology`), phụ thuộc, bảng 15 thao tác và các task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, kèm file và điều kiện xong. Ghi riêng kế hoạch tự động, backend và iPhone/Android thật. Dừng rồi chờ duyệt. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F23-topology.md` đã duyệt và triển khai riêng F23. Chạy kiểm tra và export nếu khả dụng, ghi đúng một dòng F23 vào `CHECKPOINTS.md` (không chèn dòng trống). Tách bằng chứng tự động/mock, backend và thiết bị thật, ghi các hạng mục còn chờ. Dừng để điều phối viên kiểm tra.
