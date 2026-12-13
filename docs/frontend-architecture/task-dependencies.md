# Phụ thuộc triển khai

Cạnh đi từ điều kiện sang task tiêu thụ. [Phiếu](implementation-plan.md) xếp topo, mọi cạnh vào đều bắt buộc. Mã P kèm hai chữ số cho nền móng, P6xx cho feature.

```mermaid
flowchart TD
  P11["P11 · Khởi tạo mobile"]
  P12["P12 · Công cụ và kiểm tra tự động"]
  P11 --> P12
  P21["P21 · Cấu hình và hợp đồng"]
  P12 --> P21
  P22["P22 · Transport và cache"]
  P21 --> P22
  P23["P23 · Kết nối Java thật"]
  P22 --> P23
  P31["P31 · Kho phiên và phục hồi"]
  P22 --> P31
  P32["P32 · Cây route và kiểm quyền"]
  P31 --> P32
  P33["P33 · Đăng nhập và thoát"]
  P23 --> P33
  P32 --> P33
  P41["P41 · Token và bố cục"]
  P12 --> P41
  P42["P42 · Control và danh sách"]
  P41 --> P42
  P33 --> P42
  P43["P43 · Cổng sàng lọc và gắn phiên"]
  P42 --> P43
  P51["P51 · Xem và sửa hồ sơ cá nhân"]
  P43 --> P51
  P601["P601 · Đăng ký bệnh nhân"]
  P51 --> P601
  P602["P602 · Khôi phục mật khẩu"]
  P51 --> P602
  P603["P603 · Đổi mật khẩu"]
  P51 --> P603
  P604["P604 · Hành chính bệnh nhân"]
  P51 --> P604
  P605["P605 · Đơn vị bác sĩ"]
  P51 --> P605
  P606["P606 · Hồ sơ ngoại tuyến"]
  P604 --> P606
  P605 --> P606
  P607["P607 · Điều kiện nhật ký"]
  P51 --> P607
  P608["P608 · Ghi điểm mới"]
  P607 --> P608
  P609["P609 · Sửa hôm nay"]
  P608 --> P609
  P610["P610 · Danh sách bệnh án"]
  P51 --> P610
  P611["P611 · Không gian bệnh án"]
  P610 --> P611
  P612["P612 · Tiền sử gia đình"]
  P611 --> P612
  P613["P613 · Chu kỳ cũ"]
  P607 --> P613
  P611 --> P613
  P614["P614 · Lịch sử khám"]
  P611 --> P614
  P615["P615 · Chi tiết lần khám"]
  P614 --> P615
  P616["P616 · Tạo lượt"]
  P615 --> P616
  P617["P617 · Sửa lượt và ngày hẹn"]
  P616 --> P617
  P618["P618 · Lần đo"]
  P615 --> P618
  P619["P619 · Đọc nghiệm pháp"]
  P615 --> P619
  P620["P620 · Thông tin phiên test"]
  P619 --> P620
  P621["P621 · Danh sách đơn"]
  P614 --> P621
  P622["P622 · Đọc chỉ dẫn"]
  P621 --> P622
  P623["P623 · Lập đơn"]
  P621 --> P623
  P624["P624 · Sửa đơn"]
  P623 --> P624
  P625["P625 · Thay chỉ dẫn"]
  P622 --> P625
  P624 --> P625
  P626["P626 · Đọc album"]
  P607 --> P626
  P614 --> P626
  P627["P627 · So sánh ảnh"]
  P626 --> P627
  P628["P628 · Đợt và vị trí"]
  P626 --> P628
  P629["P629 · Chọn, tải và gắn ảnh"]
  P628 --> P629
  P71["P71 · Hồi quy tích hợp hai vai trò"]
  P601 --> P71
  P602 --> P71
  P603 --> P71
  P606 --> P71
  P609 --> P71
  P612 --> P71
  P613 --> P71
  P617 --> P71
  P618 --> P71
  P620 --> P71
  P625 --> P71
  P627 --> P71
  P629 --> P71
  P72["P72 · Nghiệm thu thiết bị"]
  P71 --> P72
```

## Lịch làm việc

- Chuỗi bắt buộc qua P11 → P12 → P21 → P22. Sau P12 có thể làm P41 song song API. Sau P22 tách P23 và P31 → P32, hợp ở P33. P42 cần cả P41 và P33. P43 cần gói duyệt để qua M01. P51 là mốc kiểm chứng.
- Sau P51 giao riêng P601/602/603, P604 và P605, P607, P610. Chia file theo module, một người chịu trách nhiệm hợp nhất layout và màn A. P606 đợi cả hai nhóm phụ. P608–609 không cần W.
- P611 mở P612, P613 khi J sẵn sàng và P614. Sau P614 có thể chạy song song chi tiết lượt, đơn và ảnh nếu J đã sẵn sàng. P615 mở nhánh X, Y, O qua P619. P622 độc lập P623–624. P627 độc lập P628–629.
- Một chuỗi dài về số bước là P51 → P610 → P611 → P614 → P621 → P623 → P624 → P625 → P71 → P72. Không ước lượng lịch theo độ dài khi chưa có thời gian từng việc. P71 đợi tất cả đầu cuối của phase 6, P72 đợi P71. Không dùng chung tài khoản ghi khi chạy song song.
