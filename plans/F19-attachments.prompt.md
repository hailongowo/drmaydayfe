# Prompt phiên agy CLI F19 · Kho ảnh và đính kèm câu trả lời

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng quy trình trong `PROMPTS.md` và dùng stack hiện có. Phiên này chỉ xử lý F19 `attachments`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/attachments.spec.md`. Khảo sát phần tích hợp F05 (`patient-intake`), F07 (`medical-records`), F08 (`encounters` · Tab D & B.10 ảnh tái khám), F11 (`exam-findings` · STT 31/41), F22 (`dynamic-forms`), cache, phiên và các adapter mẫu (đặc biệt cách làm QA opt-in như F14/F15/F16 khi 100% endpoint `[MISSING]`). Kiểm tra backend xác nhận chưa có controller cho `/api/v1/attachments` và `/api/v1/answer-images`, đồng thời kiểm tra SQL/entity liên quan (nếu có) và bảng `ErrorCode` (`6001`, `6003`, `6005`, `6007`, `3106`, `4001`).

Liệt kê method/path, phân loại (`MISSING`), nguồn và mapper cho đủ 6 thao tác:
- `POST /api/v1/attachments` (`multipart/form-data`: `file`, `record_id`, `phan_loai_muc_dich?`, `mo_ta_tep?` → `201/1001`)
- `GET /api/v1/attachments?record_id=...` (chủ từ JWT, không truyền `account_id`/`user_id` để tránh IDOR)
- `DELETE /api/v1/attachments/{id}` (xóa tệp gốc, chặn `409/6007` khi đang bị tham chiếu)
- `POST /api/v1/answer-images` (`{ answer_id, attachment_id, option_value }`)
- `GET /api/v1/answer-images/{answer_id}`
- `DELETE /api/v1/answer-images/{id}` (gỡ liên kết khỏi câu trả lời, **không xóa tệp gốc**)

Chốt rõ hành vi QA opt-in (`EXPO_PUBLIC_ATTACHMENTS_QA=1` cùng Auth/F07 mock; bản `remote` tắt và trả `unsupported` với **0 HTTP call**), quy tắc chọn tối đa **10 ảnh/lô** (11 ảnh → chặn trả `"Chọn tệp hợp lệ và đúng bệnh án."` với 0 mutation), tải theo lô với phục hồi từng tệp lỗi (ví dụ 3 ảnh có 1 lỗi → giữ ID của 2 ảnh đã tải thành công, chỉ tải lại tệp lỗi), gỡ ảnh khỏi một câu trả lời không xóa tệp gốc nên câu trả lời khác vẫn mở được ảnh đó, lưu ảnh tạm trong app-private storage (hoặc kho tạm mã hóa trong phiên) và xóa sạch sau khi xác nhận hoặc khi logout offline. Giữ tách biệt trục góc chụp nghiên cứu (toàn/trung/cận) với trục thời gian của F20 (`start`/`peak`/`normal`). Kiểm quyền bệnh nhân (chỉ hồ sơ của mình, `accountId !== personId`), bác sĩ theo phân công, admin, và chặn `dieu_duong` kể cả deep link `drmayday://attachments`.

Trả Markdown có mục tiêu, điểm vào (từ F07, F08 Tab D/B.10, F05/F22 và deep link), phụ thuộc, bảng 6 thao tác và các task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, kèm file và điều kiện xong. Ca kiểm tra bao phủ lô 10/11 ảnh, lỗi từng tệp 3 ảnh có 1 lỗi, mất mạng sau file thứ 2 giữ 2 ID đã xong, gỡ liên kết giữ nguyên tệp gốc ở câu khác, xóa tệp đang tham chiếu `409/6007`, lỗi `6001`/`6003`/`6005`, quyền `accountId !== personId`, `slow` double-submit, `offline-after` đối soát, cache & logout offline. Ghi riêng kế hoạch tự động, backend và iPhone/Android thật (gồm quyền camera/thư viện). Dừng rồi chờ duyệt. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F19-attachments.md` đã duyệt và triển khai riêng F19. Chạy kiểm tra và export nếu khả dụng, ghi đúng một dòng F19 vào `CHECKPOINTS.md`. Tách bằng chứng tự động/mock, backend và thiết bị thật, ghi các hạng mục còn chờ. Dừng để điều phối viên kiểm tra.
