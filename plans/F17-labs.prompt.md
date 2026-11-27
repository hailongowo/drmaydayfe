# Prompt phiên agy CLI F17 · Xét nghiệm

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng quy trình trong `PROMPTS.md` và dùng stack hiện có. Phiên này chỉ xử lý F17 `labs`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/labs.spec.md`. Khảo sát phần tích hợp F08, F21, cache, phiên và các adapter mẫu. Đọc `LabResultController`, các DTO, service, security và SQL để xác minh hợp đồng thật. Liệt kê method/path, phân loại, nguồn và mapper cho từng thao tác. Chốt ID phiên với ID hồ sơ, CAP/MAN, `Long`, upsert lần đầu/lần sau, trạng thái `8103/8104/8105`, hành vi khi đổi ASST từ dương tính sang trạng thái khác và những trường backend có thể bỏ qua hoặc giữ lại. Chỉ định nhiều hạng mục dùng QA mock khi API thiếu. Đề xuất hành vi remote rõ ràng theo từng operation và bằng chứng xác minh.

Đối chiếu STT 137–156, giữ trường HIS và giá trị tính sẵn chỉ đọc, giữ đúng đơn vị và phân biệt trống với 0. Xác định vai trò ghi và quyền sở hữu khi bệnh nhân đọc kết quả qua F08 hoặc thông báo kết quả F21. Kiểm guard với `accountId !== personId`, phiên khác chủ, đích đã xóa và phiên hết hạn. F08 hiện chỉ bật ở QA mock. Khảo sát lịch sử phiên F07 làm điểm vào remote khả dụng và chỉ định rõ nguồn bằng chứng quyền thật; khi backend có chênh lệch định danh hoặc thiếu lookup, ghi hành vi app và phần chờ backend. Nêu cách đọc kết quả để đối soát mất phản hồi và chống chỉ định hai lần.

Trả Markdown có mục tiêu, điểm vào, phụ thuộc, bảng thao tác và các task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, kèm file và điều kiện xong. Ca kiểm tra bao phủ CAP/MAN, mẫu hợp lệ/lỗi, HIS chỉ đọc, ca push mock, dữ liệu cache, quyền, mất mạng và vòng đời. Ghi riêng kế hoạch tự động, backend và iPhone/Android thật. Dừng rồi chờ duyệt. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F17-labs.md` đã duyệt và triển khai riêng F17. Chạy kiểm tra và export nếu khả dụng, ghi đúng một dòng F17 vào `CHECKPOINTS.md`. Tách bằng chứng tự động/mock, backend và thiết bị thật, ghi các hạng mục còn chờ. Dừng để điều phối viên kiểm tra.
