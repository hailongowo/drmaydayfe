# Prompt phiên agy CLI F20 · Nhật ký đợt tổn thương (`lesion-tracking`)

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng quy trình trong `PROMPTS.md` và dùng stack hiện có. Phiên này chỉ xử lý F20 `lesion-tracking`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/lesion-tracking.spec.md`. Khảo sát phần tích hợp F07 (`medical-records`), F08 (`encounters` · Tab D ảnh theo dõi), F19 (`attachments`), cache, phiên và các adapter mẫu QA opt-in (F14/F15/F16/F19). Kiểm tra backend xác nhận chưa có controller cho `/api/v1/lesion-episodes`, `/api/v1/lesion-locations`, `/api/v1/lesion-photos` và `/api/v1/lesion-photos/{id}/analysis`, đồng thời kiểm tra SQL/entity (`LesionEpisode`, `LesionLocation`, `LesionPhoto`) và `ErrorCode` (`7001`–`7009`, `6005`, `3106`, `4001`).

Liệt kê method/path, phân loại (`MISSING`), nguồn và mapper cho đủ **14 thao tác**:
- Đợt tổn thương (5): `POST/GET /api/v1/lesion-episodes`, `GET/PUT/DELETE /api/v1/lesion-episodes/{id}`
- Vị trí tổn thương (4): `POST/GET /api/v1/lesion-locations`, `PUT/DELETE /api/v1/lesion-locations/{id}`
- Ảnh tổn thương & AI (5): `POST/GET /api/v1/lesion-photos`, `PUT/DELETE /api/v1/lesion-photos/{id}`, `GET /api/v1/lesion-photos/{id}/analysis`

Chốt rõ:
- Chế độ **QA opt-in** (`EXPO_PUBLIC_LESION_TRACKING_QA=1` cùng Auth/F07/F19 mock; bản `remote` tắt và trả `unsupported` với **0 HTTP call**, không fallback sang mock).
- Quy tắc nhập liệu & lỗi: tên đợt bắt buộc (`7004`), `hoan_canh_xuat_hien === 'Khác'` bắt buộc `hoan_canh_xuat_hien_khac`, `ho_so_man_id` phải là hồ sơ `MAN` (`2003` nếu `CAP`); vị trí bắt buộc `vi_tri_co_the` (`7005`); ảnh cần `attachment_id` (đã upload từ F19), `thoi_diem_chup` và **ít nhất 1 trong `episode_id` / `location_id`** (`7008`), `moc_tien_trien` trong `start | peak | normal` (`7006`), các điểm NRS `0–10` (`7007`), `so_luong_not_san >= 0`. Vi phạm validate client trả đúng thông điệp `"Chọn đợt hoặc vị trí và kiểm tra điểm."` với **0 mutation**.
- Ràng buộc xóa & AI: chặn xóa đợt còn vị trí/ảnh (`409/7009`), chặn xóa vị trí còn ảnh con (`409/7009`), xóa bản ghi ảnh tổn thương (`DELETE /lesion-photos/{id}`) giữ vòng đời riêng của tệp gốc trong F19; **không bỏ liên kết ảnh khi AI chưa có kết quả** (`status` đang `pending`/`processing` hoặc `null`, giữ nguyên ảnh và cho làm mới/kiểm tra kết quả AI).
- So sánh ảnh theo 3 mốc thời gian **`start` / `peak` / `normal`** (sắp theo `thoi_diem_chup`), giữ tách biệt hoàn toàn với trục góc chụp nghiên cứu của F19.
- Phân quyền `benh_nhan` (chỉ đợt/vị trí/ảnh của chính mình, `accountId !== personId`, không truyền `patient_id` trên `GET /lesion-episodes`), `bac_si` theo hồ sơ được phân công, `admin`, chặn hoàn toàn `dieu_duong` kể cả deep link `drmayday://lesion-tracking`.
- Cache mã hóa AES-256-GCM (5m/24h) tách tài khoản/vai trò/nguồn, chống double-submit `slow`, đối soát `offline-after` bằng `GET`, dọn sạch RAM và cache khi logout offline.

Trả Markdown có mục tiêu, điểm vào (F07, F08 Tab D, F19, Trang chủ, deep link `drmayday://lesion-tracking`), phụ thuộc, bảng 14 thao tác và các task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, kèm file và điều kiện xong. Ghi riêng kế hoạch tự động, backend và iPhone/Android thật. Dừng rồi chờ duyệt. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F20-lesion-tracking.md` đã duyệt và triển khai riêng F20. Chạy kiểm tra và export nếu khả dụng, ghi đúng một dòng F20 vào `CHECKPOINTS.md` (không chèn dòng trống). Tách bằng chứng tự động/mock, backend và thiết bị thật, ghi các hạng mục còn chờ. Dừng để điều phối viên kiểm tra.
