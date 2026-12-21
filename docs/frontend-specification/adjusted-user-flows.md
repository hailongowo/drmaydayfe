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

## Luồng mở rộng sẵn sàng sau backend `69d5562` (đợt tiếp theo, ngoài F01–39 nền)

Sau khi đồng bộ backend `69d5562` và đối chiếu 2 tài liệu DOCX + Excel sản phẩm, các nhánh luồng Bệnh nhân và Bác sĩ mở rộng được tích hợp như sau:

### Bệnh nhân mở rộng · F14 (Avatar), F31–32 (Sửa/xóa ảnh), F40–43, F46–49, F57, F63

```mermaid
flowchart TD
  A["A · Hồ sơ"] -->|Đổi/xóa avatar| AV["AV01–03 · Ảnh đại diện"]
  J["J · Nhật ký"] -->|Tự khai mới| I["I · Bước 2–3 & CAP_TU_KHAI (FB01–05, AI01–03)"]
  J -->|Nhật ký phù mạch| U["U · AAS7 (A135–137)"]
  J -->|Hộp thư| N["N · Thông báo (N01–04)"]
  H["H · Lịch sử"] -->|Trước tái khám| P["P · Báo cáo B.9 (B01–02)"]
  H -->|Lịch sử báo động đỏ| RedH["A55 · Phiên đỏ đã ghi"]
  V["V · Chi tiết lượt"] -->|Xem CLS & Thang đo| K["K · CLS/Hoạt động/PROMs (A92, CL01, CL03)"]
  G["G · Album ảnh"] -->|Sửa/xóa đợt, vị trí, ảnh| GEdit["A100, A106–112"]
```

- **Tự khai cấp (`F40–43`)**: Bước 2 rẽ nhánh `< 6 tuần` / `≥ 6 tuần`; Bước 3 đánh giá nguy cơ, tìm CSYT gần nhất bằng GPS/Maps, đính ảnh câu trả lời (`AI01–03`). Nhánh A tải mẫu `FB01` (`CAP_TU_KHAI`), tạo hồ sơ `FB02`, đọc lại đáp án `FB03` và tự lưu từng phần `FB04`; xem hồ sơ của mình qua `A71`.
- **B.9 trước tái khám (`F46`) & Nhật ký AAS7 (`F47`)**: Nộp/sửa báo cáo B.9 qua `B01–02` (tự khóa khi `locked = true`); ghi/sửa nhật ký phù mạch hằng ngày qua `A135–137`.
- **Hộp thư thông báo & Nhắc cục bộ (`F49`)**: Đọc/đánh dấu đã đọc/xóa qua `N01–03`, đăng ký device token qua `N04` khi có token hợp lệ, kết hợp lịch nhắc cục bộ `expo-notifications`.
- **Ảnh đại diện (`F14`) & Quản lý ảnh/đợt (`F31–32`)**: Tải/xóa avatar (`AV01–03`); sửa/xóa đợt, vị trí, ảnh tổn thương và tệp không còn dùng (`A100`, `A106–112`).

### Bác sĩ mở rộng · F14 (Avatar), F46–58, F63

```mermaid
flowchart TD
  D["D · Bệnh án"] -->|Tra cứu BN| S["S · Danh bạ BN (DP01–02)"]
  S -->|Tạo hồ sơ đầu tiên| CreateRec["A61 / FB02"]
  CreateRec --> W["W · Không gian bệnh án"]
  D --> W
  D -->|Hộp thư| N["N · Thông báo (N01–04)"]
  W -->|Chi tiết, tự khai, bối cảnh & chẩn đoán| B["B · Hồ sơ chuyên sâu (A69, FB03, AI02, A76/78/79/81/82/83)"]
  W -->|Lịch sử đỏ & AAS7| RedAas["A55, A136"]
  V["V · Chi tiết lượt"] -->|Khám CAP/MAN, CLS, Thang đo| K["K · Lâm sàng (A77/80, A92–93, CL01–04)"]
  V -->|Bảng tổn thương| M["M · Tổn thương lặp (A133, A67, A58/74/63)"]
  V -->|Đọc B.9 BN nộp| P["P · Báo cáo B.9 (B01)"]
  O["O · Phiên test CIndU"] -->|Kết quả chi tiết| StimRes["A119, A121–123"]
```

- **Tiếp nhận & Hồ sơ hành chính (`F50–51`)**: Tra cứu danh bạ `DP01`, xem hành chính + BHYT + chỉ số gần nhất qua `DP02`, tạo hồ sơ CAP/MAN qua `A61` (hoặc `FB02`).
- **Khám chuyên sâu & Chẩn đoán (`F52–58`)**: Đọc chi tiết bệnh án (`A69`) và câu trả lời tự khai của BN (`FB03`, `AI02`); cập nhật bối cảnh dị ứng/nhiễm trùng/đợt cũ/tiền sử (`A78/81/82/83`), khám CAP/MAN (`A77/80`), bảng tổn thương lặp (`A133`, `A67`, `A58/74/63`), dòng kết quả test CIndU (`A119`, `A121–123`), kết quả CLS (`A92–93`), bảng hoạt động bệnh & PROMs (`CL01–04`), chẩn đoán xác định (`A76/79`) và trạng thái phiên khám `draft`/`completed` (`A60/72`).
- **Lập đơn gắn phiên khám (`F35`, `F29`)**: Gửi `exam_id` bắt buộc trên `A94` và lọc theo `exam_id` trên `A95`.
- **Phần vẫn chờ (chưa mở luồng nộp server)**: Bộ 56 câu mạn tính B.1–B.8 (`F44–45`, chờ seed template `MAN` và `KT7`), B.10 gắn ảnh theo `exam_id`, BN tự điền từng câu UCT/AECT/DLQI/CU-Q2oL, và remote push FCM thật.
