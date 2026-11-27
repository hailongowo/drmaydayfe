# Prompt phiên Codex CLI F16 · Hoạt động bệnh và PROMs

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng `PROMPTS.md` và stack Expo/React Native, TypeScript hiện có. Phiên này chỉ xử lý F16 `activity-proms`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/activity-proms.spec.md`. Đối chiếu F08, F15, controller, DTO, security, entity và SQL. Trình bày bốn thao tác với method/path, phân loại, nguồn, quyền và mapper. Làm rõ cách xác thực tài khoản, phiên MAN, liên kết hồ sơ, vai trò ghi/đọc và định danh người đánh giá trong từng thao tác. Chọn điểm vào Tab B cho bác sĩ và màn chi tiết lần khám cho bệnh nhân có quyền.

Đối chiếu STT 38 và 98–102. Đề xuất cách lấy dữ liệu F15 đã xác nhận theo hồ sơ và chu kỳ, giữ riêng ngày thiếu/điểm 0 và nguồn tự khai, phân biệt ba nhóm dùng thuốc. Đối chiếu fixture F08 `81/82 → 61` với fixture F15 `63 → 1041` để đề xuất một đường QA hợp lệ có dữ liệu tham chiếu, giữ đúng quyền và các fixture đã nghiệm thu. Chỉ ra vị trí tính đủ bảy ngày và cách giữ điểm chuyên môn theo phiên. Xác minh tên HSS/ISS theo wire và định nghĩa, giới hạn UCT/AECT/DLQI/CU-Q2oL, cách hiển thị ACT legacy, loại câu hỏi giấy chờ duyệt và ý nghĩa response thiếu `5009`/`5010`. Chốt cách kiểm phạm vi hai phiên khác nhau, các điểm đã xác nhận và hồ sơ đổi chủ.

Trả một kế hoạch Markdown gọn có task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, tên tệp và điều kiện xong. Bao phủ lỗi, biên điểm, phép thử đủ/thiếu ngày, quyền bệnh nhân, mất phản hồi sau ghi, cache/logout offline, vòng đời và danh sách ca phải chạy iPhone/Android thật. Dừng sau plan. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F16-activity-proms.md` đã duyệt và triển khai riêng F16. Chạy kiểm thử và export, ghi đúng một dòng F16 trong `CHECKPOINTS.md`, báo riêng mock/tự động, backend và thiết bị thật. Dừng để điều phối viên kiểm tra.
