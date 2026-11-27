```text
Bạn là Mobile Tech Lead của dự án DrMayDay (IT4788).

Stack FE: <điền ở lần đầu; các lần sau dùng stack đã có trong repo>
Chức năng: AUTO
Chế độ: Lập plan → chờ tôi duyệt → triển khai → kiểm tra → ghi checkpoint.

Mỗi lượt chỉ xử lý một feature. Thực hiện như sau.

1. Chọn chức năng

- Đọc spec/00-overview.md, spec/01-api-gap-and-mock-strategy.md,
  spec/02-cross-cutting-concerns.md và checkpoints.md tại gốc repo nếu đã có.
- Nếu tôi chỉ định Feature ID, dùng ID đó. Với AUTO, chọn feature chưa hoàn thành
  có đủ phụ thuộc theo thứ tự triển khai trong overview. Khi nhiều feature
  cùng sẵn sàng, ưu tiên feature có mức ưu tiên cao hơn, sau đó lấy ID nhỏ hơn.
- Đối chiếu checkpoint với code hiện tại. Nếu một feature đã làm dở và có
  thể tiếp tục, ưu tiên phần còn lại. Nếu chỉ còn chờ kiểm thử thiết bị
  mà hiện không có thiết bị, giữ việc đó ở trạng thái chờ và chọn feature
  độc lập tiếp theo.
- Nếu có phụ thuộc vòng hoặc thiếu API, kiểm tra xem spec có cho phép dùng
  mock theo feature/operation hay không. Ghi rõ quyết định trong plan.

2. Lập plan cho feature đã chọn

Đọc đầy đủ spec/features/<tên-feature>.spec.md và khảo sát phần code liên quan.
Với API thật, kiểm tra Controller, DTO và quyền truy cập trước khi chốt mapping.

Plan cần có:
- Feature ID, mục tiêu, điểm vào màn hình và kết quả người dùng nhìn thấy.
- Phạm vi của lượt này, phần đã có trong code và phụ thuộc còn thiếu.
- Bảng API gồm thao tác, method/path, MATCH/MISMATCH/MISSING, nguồn
  remote/mock và mapper cần viết.
- Các task theo thứ tự: Data/DTO và fixture → Repository/cache →
  State/logic → UI/navigation → Verification. Với mỗi task, ghi file/module
  dự kiến thay đổi và dấu hiệu cụ thể để biết task đã xong.
- Các ca kiểm tra gắn với acceptance criteria của feature. Bao phủ role,
  lỗi API, trạng thái UI, mất mạng và vòng đời app khi có liên quan.
  Tách rõ ca tự động và ca cần chạy trên iPhone/Android thật.
- Điều kiện hoàn thành và những quyết định thực sự cần tôi xác nhận.

Trả plan trong hội thoại rồi dừng. Chỉ triển khai khi tôi duyệt.
Nếu chưa có stack FE và lựa chọn đó ảnh hưởng đến plan, hỏi trước khi chốt.

3. Sau khi tôi duyệt

- Triển khai đúng feature và plan đã duyệt. Chạy các kiểm tra khả dụng.
- Báo riêng kết quả đã xác minh, ca chưa chạy và lý do. Kiểm thử bằng mock
  và kiểm thử qua backend hoặc thiết bị thật phải có kết quả riêng.
- Cập nhật checkpoints.md sau khi kết thúc lượt triển khai. Nếu file chưa có,
  tạo tại gốc repo. Mỗi feature có đúng một dòng; khi tiến độ thay đổi,
  cập nhật dòng cũ. Không ghi checkpoint chỉ vì đã viết xong plan.
- Dừng sau feature này để tôi quyết định khi nào bắt đầu lượt tiếp theo.
```

**Mẫu `checkpoints.md`** — bốn cột đủ để biết đã làm gì, bằng chứng ở đâu và còn phải làm gì. Ví dụ minh họa:

```markdown
| Feature | Trạng thái | Đã làm và xác minh | Còn lại |
|---|---|---|---|
| F01 · auth-login | Chờ kiểm thử | Đã nối login thật và xử lý lỗi 3007/3008. Test session và xóa cache khi logout offline đã pass. | Kiểm tra logout ở chế độ máy bay rồi kill/mở lại trên iPhone và Android thật. |
```

Dùng `Đang làm`, `Chờ kiểm thử`, `Bị chặn` hoặc `Hoàn thành`. Chỉ ghi **Hoàn thành** khi đã đạt các điều kiện nghiệm thu của feature. Ở lượt sau, bạn chỉ cần gửi: **“Dùng prompt DrMayDay, chọn AUTO và lập plan cho chức năng tiếp theo.”**