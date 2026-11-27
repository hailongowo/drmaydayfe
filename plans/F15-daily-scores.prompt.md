# Prompt phiên Codex CLI F15 · Nhật ký điểm hằng ngày

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng quy trình lập plan, chờ duyệt, triển khai, kiểm tra và ghi checkpoint trong `PROMPTS.md`. Dùng stack Expo/React Native, TypeScript và công cụ kiểm thử hiện có. Phiên mới này dành riêng cho F15 `daily-scores`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/daily-scores.spec.md`. Kiểm tra code F07, các điểm vào trang chủ theo vai trò, controller/DTO/security và ràng buộc SQL. Đối chiếu từng API của spec, gồm phần nào chỉ có entity/repository hoặc hợp đồng đề xuất. Khảo sát code bằng các đoạn liên quan.

Kế hoạch cần có mục tiêu, điểm vào, phụ thuộc, bảng thao tác với method/path, phân loại, nguồn và mapper. Chốt cách xác định danh tính người bệnh, hồ sơ đủ điều kiện, danh tính bác sĩ được phép theo dõi và quyền đọc/ghi khi mở lại hoặc mở bằng route. Đề xuất luồng chu kỳ bảy ngày, mốc ngày địa phương cố định cho nháp, ba trường hợp ngày thiếu/điểm 0/ngày đã ghi, biên HSS/ISS, UAS7 khi đủ ngày, chống trùng và đối soát 409/5002 hoặc mất phản hồi sau ghi. Với AAS, xác minh có bản câu hỏi được duyệt hay chưa và mô tả cơ chế QA cho fixture hoặc chỉ đọc trong khi chờ duyệt. Giữ dữ liệu điểm tự khai tách khỏi kết luận lâm sàng, trình bày cách F16 có thể đọc dữ liệu F15 sau này.

Viết task theo thứ tự Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, nêu tệp và dấu hiệu hoàn thành. Bám acceptance criteria, gồm ca tự động và ca iPhone/Android thật, ngày đổi khi chạy nền, cold start offline, logout khỏi phiên và kiểm quyền theo tài khoản. Trả một kế hoạch Markdown gọn trong hội thoại rồi dừng. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F15-daily-scores.md` đã được điều phối viên duyệt và triển khai riêng F15. Chạy kiểm thử và export nếu khả dụng, cập nhật đúng một dòng F15 trong `CHECKPOINTS.md`. Báo riêng bằng chứng mock/tự động, backend và thiết bị thật, cùng hạng mục chờ. Dừng để điều phối viên kiểm tra trước khi chuyển sang feature tiếp theo.
