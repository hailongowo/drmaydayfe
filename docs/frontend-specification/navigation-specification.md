# Điều hướng React Native

[Nguồn](frontend-specification.md) · [Route, tham số và điều kiện](screen-inventory.md) · [Luồng từng nhóm](adjusted-user-flows.md)

Đề xuất dùng một stack gốc, thay cây theo phiên. Sơ đồ dùng ID route, các nút chữ dài chỉ là nhóm điều hướng. Không cần drawer. Tab nội bộ W tách khỏi thanh tab gốc.

```mermaid
flowchart TD
  Root --> Public
  Public --> T
  Public --> L
  L --> R
  L --> F
  Root --> PatientTabs
  PatientTabs --> J
  PatientTabs --> H
  PatientTabs --> A
  J --> E
  J --> U
  J --> I
  J --> G
  J --> N
  H --> V
  H --> P
  H --> Q
  H --> G
  V --> K
  G -->|N| C
  Root --> DoctorTabs
  DoctorTabs --> D
  DoctorTabs --> A
  D --> S
  D --> W
  D --> N
  S --> W
  W --> B
  W --> G
  W --> V
  W --> X
  W --> Q
  Q -->|B| Z
  V -->|B| X
  V -->|B| Y
  V -->|B| K
  V -->|B| M
  V -->|B| P
  V -->|B phụ trách MAN| O
```

- **Khởi động** theo P0 và U. Khi mở lại ứng dụng, đợi kho bảo mật xác minh phiên. Phiên B hợp lệ mở D. Phiên N hợp lệ đã lưu xác nhận A53 cho đúng chủ mở J. Phiên N cũ chưa có xác nhận, khách và phiên hết hạn về T. Lối cấp ưu tiên T. T có lối nhân viên riêng. Nếu tài khoản ở lối nhân viên là N và chưa sàng lọc thì quay về T trước khi mở dữ liệu. Đăng nhập hoặc khôi phục phiên hợp lệ dựng lại đúng cây, không để Back về mật khẩu. Kết thúc phiên về T.
- **Stack con** theo sơ đồ. N dùng Nhật ký, Lịch sử, Tài khoản. B dùng Bệnh án, Tài khoản. Mỗi tab giữ stack trong phiên. Chạm lại tab về đầu sau kiểm tra form bẩn. W ghi nhớ vị trí từng thẻ theo recordId. V, Q và G giữ ngữ cảnh cha của cây gọi. Đổi hồ sơ loại bỏ mọi con cũ.
- **Tham số** theo bảng màn. Dấu ? chỉ khóa tùy chọn. Dùng chuỗi ID chuẩn trong route, kiểm kiểu dương và phạm vi trước khi đổi sang integer theo A. Không truyền user, token, mật khẩu, URL ảnh, câu trả lời hoặc DTO trong params. Lấy chủ từ phiên và dữ liệu cha còn hiệu lực. Thiếu cha thì về J/H hoặc D, không đoán ID.
- **Lớp phủ** gồm cảnh báo và xác nhận gọi trên T, chỉnh từng phần A/W, tạo đợt và vị trí trên G, xem ảnh, xác nhận bỏ thay đổi, xác nhận thay bảng Z. Không có route ẩn cho chức năng hoãn.
- **Quay lại** đóng bàn phím, lớp trên cùng, rồi pop stack. F từ bước mã về nhập số. Back ở xác nhận gọi giữ cảnh báo. Android Back ở tab phụ về tab mặc định rồi theo hệ điều hành. iOS vuốt cạnh và nút tiêu đề cùng kiểm tra thay đổi chưa lưu. Đang gửi không kích hoạt lại giao dịch khi thoát. Tạo X thay bằng V, sửa X/Y/O trở lại V đã có, Z về Q, E về J, C về G.
- **Phiên và quyền** theo F07 và ma trận quyền. Không nhận liên kết vào hồ sơ từ ngoài, kể cả push. Chỉ mở trình gọi sau xác nhận bằng số đã duyệt. Khi quay lại từ camera hay trình gọi phải kiểm tra phiên trước khi hiện dữ liệu riêng.
