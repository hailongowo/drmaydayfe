# Prompt phiên agy CLI F18 · Đơn thuốc và hướng dẫn ngừng thuốc

Bạn là Mobile Tech Lead của DrMayDay (IT4788). Áp dụng quy trình trong `PROMPTS.md` và dùng stack hiện có. Phiên này chỉ xử lý F18 `prescriptions`.

## Lượt đầu · chỉ lập kế hoạch

Đọc `PROMPTS.md`, `CHECKPOINTS.md`, ba tài liệu nền trong `spec/` và toàn bộ `spec/features/prescriptions.spec.md`. Khảo sát phần tích hợp F07, F08, F17, F21, cache, phiên và các adapter mẫu. Đọc `PrescriptionController`, toàn bộ DTO liên quan (`CreatePrescriptionRequest`, `UpdatePrescriptionRequest`, `PrescriptionItemRequest`, `PrescriptionResponse`, `UpsertStopMedicationRequest`, `StopInstructionRequest`, `StopMedicationResponse`), service, entity, security và SQL để xác minh hợp đồng thật.

Liệt kê method/path, phân loại (`MATCH`/`MISMATCH`/`MISSING`), nguồn và mapper cho đủ 10 thao tác: 5 thao tác đơn thuốc & chỉ dẫn ngừng có trên BE (`POST/GET/PUT /api/v1/prescriptions`, `PUT/GET /api/v1/prescriptions/stop-instructions`) và 5 thao tác danh mục thuốc `[MISSING]` (`POST/GET/PUT/DELETE /api/v1/medicines`, `GET /api/v1/medicines/{ma_thuoc}`). Chốt rõ kiểu `Long` vs `string`, quy tắc `ma_thuoc` XOR `ten_thuoc_bo_sung` (`8004`), danh sách `items` rỗng (`8001`), `ma_thuoc` không tồn tại (`8005`), hành vi thay toàn bộ `items` khi `PUT /prescriptions/{id}` gửi `items` vs giữ nguyên khi bỏ qua `items`, hành vi `instructions=[]` xóa toàn bộ hướng dẫn ngừng mà không làm mất danh sách thuốc, và mã lỗi `8201`/`8202` với `muc_dich = Khac`.

Đối chiếu STT 161–179 (nhóm điều trị, phác đồ theo nhóm, ghi chú điều trị, ngừng thuốc lần sau và bảng ngừng thuốc lặp), giữ `ma_thuoc` dạng chuỗi bảo toàn số 0 đầu. Xác định điểm vào ở cả `remote` (qua F07 Lịch sử phiên khám) và `mock` (qua F08 Tab B/bệnh nhân, F21 thông báo `prescription`, deep link `drmayday://prescriptions`). Kiểm quyền `bac_si`/`admin` ghi, `benh_nhan` chỉ đọc đơn của mình, chặn `dieu_duong`, `accountId !== personId`, phiên khác chủ, đích đã xóa và phiên hết hạn. Xác định rõ hành vi `remote` khi 5 API `/api/v1/medicines` còn `[MISSING]` (trả `unsupported` với 0 HTTP call, cho phép nhập `ma_thuoc` hoặc `ten_thuoc_bo_sung` thủ công), cùng cách chống double-submit và đối soát `offline-after` không tự gửi lại đơn thuốc.

Trả Markdown có mục tiêu, điểm vào, phụ thuộc, bảng thao tác và các task Data/DTO và fixture → Repository/cache → State/logic → UI/navigation → Verification, kèm file và điều kiện xong. Ca kiểm tra bao phủ tạo/sửa đơn, XOR `8004`, rỗng `8001`, `instructions=[]` giữ nguyên `items`, `8201`/`8202`, danh mục thuốc QA (gồm `409` khi xóa thuốc đang tham chiếu), push F21 `prescription`, quyền, cache, mất mạng và vòng đời. Ghi riêng kế hoạch tự động, backend và iPhone/Android thật. Dừng rồi chờ duyệt. Lượt này chỉ đọc workspace.

## Lượt sau khi được duyệt

Đọc `plans/F18-prescriptions.md` đã duyệt và triển khai riêng F18. Chạy kiểm tra và export nếu khả dụng, ghi đúng một dòng F18 vào `CHECKPOINTS.md`. Tách bằng chứng tự động/mock, backend và thiết bị thật, ghi các hạng mục còn chờ. Dừng để điều phối viên kiểm tra.
