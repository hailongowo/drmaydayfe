# Prompt phiên Codex CLI F14 · Nghiệm pháp kích thích

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Dùng quy trình trong `PROMPTS.md` với stack React Native/Expo và TypeScript hiện tại. Chức năng duy nhất của phiên này là F14 `provocation-tests`. Agent điều phối sẽ duyệt kế hoạch và gửi lại quyết định trong cùng phiên.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền `spec/00-overview.md`, `spec/01-api-gap-and-mock-strategy.md`, `spec/02-cross-cutting-concerns.md` và toàn bộ `spec/features/provocation-tests.spec.md`. Đối chiếu F08 và F12 trong code, khảo sát các mẫu wiring, session, cache, mock và kiểm thử hiện có. Kiểm tra controller, DTO, security và SQL để phân loại đủ 10 thao tác. Chỉ đề xuất QA opt-in cho thao tác thiếu và ghi cách xử lý của bản remote. Bảo toàn công việc đã có trong workspace.

Kế hoạch phải có mục tiêu, điểm vào, quyền theo từng thao tác và điều kiện hoàn thành. Liệt kê method/path, phân loại, nguồn và mapper theo mẫu. Nêu rõ cách truyền và xác thực phiên MAN từ F08, dữ liệu chẩn đoán dùng từ F12, kiểm quyền bác sĩ phụ trách, phạm vi quản trị danh mục và quyền được kiểm lại khi mở trực tiếp. Đối chiếu STT 49–97 với hợp đồng mock còn thiếu trường để đề xuất cách giữ thời gian ngừng thuốc, ngưỡng và đơn vị theo loại, ba điểm NRS và tên phương pháp khác. Phân biệt trường ghi nhận với hướng dẫn thực hiện hoặc khuyến nghị điều trị. Nêu rõ giả định và quyết định còn thiếu nguồn.

Trình bày các task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification. Với mỗi task, ghi file dự kiến và dấu hiệu xong. Chỉ ra kiểm thử tự động cho phân quyền, MAN/CAP, đổi loại và đơn vị, biên NRS, thay đổi cờ ngừng thuốc, rỗng/lỗi dịch vụ, chống gửi hai lần, mất phản hồi sau ghi, cache offline và logout. Ghi riêng kiểm thử trên iPhone/Android thật, gồm xoay màn hình, foreground, cold start và route cũ. Trả kế hoạch Markdown rồi dừng để chờ duyệt. Chưa sửa file hoặc ghi checkpoint.

## Lượt sau khi được duyệt

Đọc kế hoạch đã duyệt trong `plans/F14-provocation-tests.md` và chỉ triển khai F14. Chạy các kiểm tra khả dụng, ghi riêng kết quả tự động/mock, backend và thiết bị thật. Cập nhật đúng một dòng F14 trong `CHECKPOINTS.md` theo bằng chứng. Báo file thay đổi, kết quả kiểm tra và các hạng mục còn chờ. Dừng để điều phối viên kiểm tra trước khi mở phiên cho feature kế tiếp.
