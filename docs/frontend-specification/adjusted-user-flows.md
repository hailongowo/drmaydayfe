# Luồng đã điều chỉnh

[Nguồn](frontend-specification.md) · [Quyết định theo F](feature-scope.md) · Ký hiệu màn theo [inventory](screen-inventory.md). Sơ đồ mô tả đường đi nghiệp vụ, mọi màn con đều có đường về theo [navigation](navigation-specification.md).

## Trước định danh · P0–1, U, M3–4, F01–09

```mermaid
flowchart TD
  Start["Mở ứng dụng"] -->|Tình huống cấp hoặc người bệnh| T
  Start -->|Nhân viên ngoài tình huống cấp| L
  T["T · Bốn dấu hiệu"] -->|Có| Risk["Cảnh báo tức thời"]
  Risk --> Confirm{"Xác nhận gọi?"}
  Confirm -->|Có| Dial["Mở trình gọi, giữ số"]
  Confirm -->|Không| Stay["Giữ cảnh báo và liên hệ"]
  Dial --> Stay
  Stay -->|Xem lại| T
  T -->|Không có| Send["Gửi phiên với UUID"]
  Send -->|Nguy cơ hoặc bất nhất| Risk
  Send -->|Âm tính| Session{"Có phiên hợp lệ?"}
  Session -->|Không| L["L · Đăng nhập"]
  L --> R["R · Tạo tài khoản"]
  R --> L
  L --> F["F · Khôi phục"]
  F --> L
  L -->|Thành công| Gate["Đối chiếu vai trò"]
  Session -->|Có| Gate
  Gate -->|N có phiên cần gắn| Attach["Gắn phiên ẩn danh của mình"]
  Gate -->|B| D["D · Bệnh án"]
  Gate -->|Khác| L
  Gate -->|N đã gắn| J
  Attach --> J["J · Nhật ký"]
```

Chọn nguy cơ không tự chuyển L khi từ chối gọi. Cho xem lại câu trả lời và tiếp cận liên hệ. Cờ xác nhận khác cờ nhấn. Gửi A56 khi đủ cờ, không trì hoãn trình gọi. Nếu A56 chưa rõ kết quả, giữ UUID, không phát sinh phiên trùng. Không tự gửi lại đến khi chốt G03. Mất mạng và chọn âm tính cho xem bản lưu A theo F13, vẫn có đường trở về T. Không lưu kết quả sàng lọc giả. Với B dùng lối đăng nhập nhân viên trong tình huống thông thường, không gắn câu trả lời của người khác.

## Người bệnh · P, H, M9–17, U, F13–21 và F29–34

```mermaid
flowchart TD
  J["J · Nhật ký"] --> OK{"A87 đủ điều kiện?"}
  OK -->|Không| Past["Xem chu kỳ cũ hoặc hồ sơ"]
  OK -->|Có| Today{"Đã có điểm?"}
  Today -->|Chưa| New["E · Ghi mới"]
  Today -->|Có và khớp ID| Edit["E · Sửa hôm nay"]
  New -->|A85| J
  Edit -->|A91| J
  J --> H["H · Lịch sử"]
  H --> V["V · Ngày hẹn và lời dặn"]
  H --> Q["Q · Đơn theo hồ sơ"]
  H -->|MAN| G["G · Ảnh"]
  J -->|Có mã MAN| G
  G -->|Đợt và vị trí của mình| C["C · Xem trước và tải"]
  C -->|Gắn thành công| G
  C -->|Gắn lỗi| Retry["Kiểm tra liên kết và thử riêng A105"]
  Retry --> G
  J --> A["A · Hồ sơ và thoát"]
  Past --> A
```

Người mới chưa có bệnh án vẫn hoàn tất định danh và bổ sung A. Không yêu cầu tự tạo hồ sơ hay chu kỳ. Khi thiếu cả hai, J và H giải thích dữ liệu chưa có, cho làm mới và tới A. Không dựng bước 2 riêng khi bước 3 và việc nộp A/B chưa khả dụng. Giữ điều kiện thiết kế dưới 6 tuần, đúng 6 tuần và trên 6 tuần cho kiểm thử khi mở lại G40–46. Không gắn kết quả tự khai vào chẩn đoán bác sĩ.

## Bác sĩ · B, V, U, F18 và F21–39

```mermaid
flowchart TD
  D["D · Lọc hồ sơ hiện có"] --> W["W · Mã và loại hồ sơ"]
  W --> Admin["A nội bộ · Chuyển tuyến"]
  W --> Med["B nội bộ · Chuyên môn"]
  W -->|MAN| G["G · Xem ảnh"]
  W --> Follow["C nội bộ · Tái khám"]
  Follow --> V["V · Chi tiết lượt"]
  Med --> X["X · Tạo lượt"]
  X --> V
  V -->|Sửa| X
  V --> Y["Y · Thêm lần đo"]
  Y --> V
  V -->|MAN đúng bác sĩ| O["O · Thông tin phiên test"]
  O --> V
  Med --> Q["Q · Đơn theo hồ sơ"]
  Q --> Z["Z · Lập hoặc sửa đơn"]
  Z --> Q
  D --> A["A · Tài khoản"]
```

W giữ thứ tự A, B, D, C khi có ảnh MAN. Chọn D mở G theo ngữ cảnh, quay về đúng thẻ. B chỉ mở nhóm có dữ liệu hoặc thao tác hợp lệ. Có thể tạo lượt đầu cho hồ sơ sẵn có chưa có lượt. Không bắt nhập các mục đang hoãn, không gắn nhãn đã hoàn tất bệnh án. Khi không tìm thấy hồ sơ cho xóa lọc, tải lại hoặc về tài khoản.

ADMIN và điều dưỡng chỉ xuất hiện trong hợp đồng. Không có luồng mobile được giao cho hai nhóm này, không chuyển sang cây B theo quyền gần giống.
