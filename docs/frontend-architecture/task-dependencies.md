# Phụ thuộc triển khai

Cạnh đi từ điều kiện sang task tiêu thụ. [Phiếu](implementation-plan.md) xếp topo, cạnh liền là điều kiện bắt đầu, cạnh đứt là điều kiện nghiệm thu. Các cạnh đi ra từ P51 yêu cầu phiếu đã nghiệm thu. Mã P kèm hai chữ số cho nền móng, P6xx cho feature.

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
  P42 --> P51
  P43 -.->|Nghiệm thu| P51
  G04["G04 · Gói và đích thử được duyệt"] --> M01["M01 · Đạt trên AVD qua Expo Go"]
  M01 -.-> P43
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
  P72["P72 · QA cuối trên Android thật và iPhone thật"]
  P43 --> P71
  P71 --> P72
  P72 --> Release["Xét phát hành"]
```

## Điều kiện chuyển bước

|Mốc|Điều kiện|Hiện tại|
|---|---|---|
|Phát triển P51|P42 và [kiểm tra kỹ thuật](testing-strategy.md#kiểm-soát-p51) đạt|Đã triển khai [F14](../../mobile/README.md#kiểm-chứng-p51), kiểm hai đường vào trên AVD|
|Nghiệm thu P43|G04, M01 trên AVD, luồng T → L và khôi phục đúng quyền, toàn bộ AC P43|Đạt theo [biên bản](../../mobile/README.md#kiểm-chứng-p43)|
|Nghiệm thu P51|P43 đạt, F14 qua cả N và B, Q trên host và G trên AVD|Đạt trong phạm vi F14|
|P601–629|Giữ từng cạnh nghiệp vụ|Các phiếu phụ thuộc trực tiếp vào P51 đủ điều kiện bắt đầu|
|P71 và P72|P71 cần 13 đầu cuối cùng P43 đạt. P72 cần P71 và kiểm lại toàn bộ AC trên Android thật và iPhone thật. Chỉ P72 cần máy thật. Cả hai giữ G04 và M01|Chưa mở|
|Phát hành|P71 và P72 đạt, đủ AC, G04 và M01 còn hiệu lực, không còn rủi ro chặn phát hành|Bị chặn|

## Lịch làm việc

- Chuỗi bắt buộc qua P11 → P12 → P21 → P22. Sau P12 có thể làm P41 song song API. Sau P22 tách P23 và P31 → P32, hợp ở P33. P42 cần cả P41 và P33. Sau P42 có thể phát triển P51 trong khi P43 chờ nghiệm thu M01 và toàn luồng bệnh nhân.
- Sau nghiệm thu P51 giao riêng P601/602/603, P604 và P605, P607, P610. Chia file theo module, một người chịu trách nhiệm hợp nhất layout và màn A. P606 đợi cả hai nhóm phụ. P608–609 không cần W.
- P611 mở P612, P613 khi J sẵn sàng và P614. Sau P614 có thể chạy song song chi tiết lượt, đơn và ảnh nếu J đã sẵn sàng. P615 mở nhánh X, Y, O qua P619. P622 độc lập P623–624. P627 độc lập P628–629.
- Một chuỗi dài về số bước là P51 → P610 → P611 → P614 → P621 → P623 → P624 → P625 → P71 → P72. Không ước lượng lịch theo độ dài khi chưa có thời gian từng việc. P71 đợi tất cả đầu cuối của phase 6, P72 đợi P71. Không dùng chung tài khoản ghi khi chạy song song.
