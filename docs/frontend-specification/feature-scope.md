# Phạm vi triển khai

[Nguồn và ký hiệu](frontend-specification.md) · Đơn vị đếm là một mục tiêu tương tác có thể nghiệm thu. Gộp bước bắt buộc cùng giao dịch, đếm một lần khi dùng chung. Không đếm các nút đóng, quay lại hoặc API quản trị độc lập.

| Phân loại | Số | Quyết định |
| --- | --- | --- |
| SUPPORTED | 28 | Triển khai |
| PARTIALLY_SUPPORTED | 7 | Chỉ phần độc lập ghi ở mapping |
| UNSUPPORTED | 11 | Hoãn vì thiếu khả năng |
| CLIENT_ONLY | 4 | Xử lý tại thiết bị |
| UNVERIFIED | 8 | Chờ xác minh |
| BLOCKED | 5 | Hoãn vì thiếu điều kiện |

39 mục có phần triển khai. 24 mục không được tạo route hay nút. Một mục P có thể có phần hoãn trong [sổ chênh lệch](gap-analysis.md). K là trạng thái trước định danh. N và B dùng chung A, V, Q, G theo quyền. H và W dùng chung dữ liệu lịch sử. J và W dùng chung chi tiết chu kỳ.

| Mã | Nguồn | Vai trò | Màn hoặc bước nguồn | Mục tiêu | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| [F01](api-mapping.md#f01) | P0 U | K | T | Mở sàng lọc | SUPPORTED |
| [F02](api-mapping.md#f02) | P0 U M3 | K | T | Chọn dấu hiệu hoặc không có | CLIENT_ONLY |
| [F03](api-mapping.md#f03) | P0 U | K | T | Gửi phiên mới | PARTIALLY_SUPPORTED |
| [F04](api-mapping.md#f04) | U P0 | K | T | Xác nhận và mở trình gọi | PARTIALLY_SUPPORTED |
| [F05](api-mapping.md#f05) | U P0 | N | L | Gắn phiên vừa nhập | SUPPORTED |
| [F06](api-mapping.md#f06) | U P1 T3–4 | K | L | Đăng nhập | SUPPORTED |
| [F07](api-mapping.md#f07) | U Lỗi T3 | N+B | A | Khôi phục hoặc hết hạn | SUPPORTED |
| [F08](api-mapping.md#f08) | P1 H A1 | K | R | Đăng ký | SUPPORTED |
| [F09](api-mapping.md#f09) | U Lỗi | K | F | Xin mã và đặt lại | SUPPORTED |
| [F10](api-mapping.md#f10) | U Đăng nhập | N+B | A | Đổi mật khẩu | SUPPORTED |
| [F11](api-mapping.md#f11) | T5 U | N+B | A | Đăng xuất trực tuyến | SUPPORTED |
| [F12](api-mapping.md#f12) | T5 U | N+B | A | Thoát khi ngoại tuyến | CLIENT_ONLY |
| [F13](api-mapping.md#f13) | T6 U | N+B | A | Đọc bản lưu hồ sơ | CLIENT_ONLY |
| [F14](api-mapping.md#f14) | P1 H A1 U | N+B | A | Xem và sửa cá nhân | SUPPORTED |
| [F15](api-mapping.md#f15) | P1 H A1 | N | A | Bổ sung hành chính | SUPPORTED |
| [F16](api-mapping.md#f16) | U Hồ sơ | B | A | Xem đơn vị của tôi | SUPPORTED |
| [F17](api-mapping.md#f17) | U P phụ lục A M16 | N | J | Kiểm tra hôm nay | SUPPORTED |
| [F18](api-mapping.md#f18) | P phụ lục A B C | N+B | J W | Xem chu kỳ cũ | SUPPORTED |
| [F19](api-mapping.md#f19) | U P phụ lục A M16 | N | E | Tạo điểm | SUPPORTED |
| [F20](api-mapping.md#f20) | U P phụ lục A M16 | N | E | Sửa hôm nay | SUPPORTED |
| [F21](api-mapping.md#f21) | U B C | N+B | H W | Mở lịch sử | SUPPORTED |
| [F22](api-mapping.md#f22) | B A0 U | B | D | Lọc và phân trang | PARTIALLY_SUPPORTED |
| [F23](api-mapping.md#f23) | B A0–2 V | B | W | Xem và cập nhật chuyển tuyến | PARTIALLY_SUPPORTED |
| [F24](api-mapping.md#f24) | B C B8–9 U | N+B | V | Đọc lần khám | SUPPORTED |
| [F25](api-mapping.md#f25) | B C B4/8/9 | B | X | Tạo lượt | SUPPORTED |
| [F26](api-mapping.md#f26) | B B4/8/9 | B | X | Sửa lượt và hẹn | SUPPORTED |
| [F27](api-mapping.md#f27) | B B4 V 4 | B | V Y | Đọc và thêm lần đo | PARTIALLY_SUPPORTED |
| [F28](api-mapping.md#f28) | B B2.4 V | B | V | Xem nghiệm pháp | SUPPORTED |
| [F29](api-mapping.md#f29) | B B7/C U | N+B | Q | Đọc đơn | PARTIALLY_SUPPORTED |
| [F30](api-mapping.md#f30) | U B D P B3 | N+B | G | Mở album | SUPPORTED |
| [F31](api-mapping.md#f31) | U Ảnh | N | G | Tạo đợt và vị trí | SUPPORTED |
| [F32](api-mapping.md#f32) | U Ảnh I IV | N | C | Tải và gắn ảnh | SUPPORTED |
| [F33](api-mapping.md#f33) | U B D | N+B | G | Lọc và so sánh | CLIENT_ONLY |
| [F34](api-mapping.md#f34) | B B7 | N+B | Q | Xem chỉ dẫn ngừng thuốc | SUPPORTED |
| [F35](api-mapping.md#f35) | B B7 V | B | Z | Lập đơn | SUPPORTED |
| [F36](api-mapping.md#f36) | B B7 | B | Z | Sửa đơn | SUPPORTED |
| [F37](api-mapping.md#f37) | B B7 V | B | Z | Thay bảng ngừng thuốc | SUPPORTED |
| [F38](api-mapping.md#f38) | B B2.4 | B | O | Ghi thông tin phiên test | SUPPORTED |
| [F39](api-mapping.md#f39) | B B3 V | B | W | Cập nhật tiền sử gia đình | PARTIALLY_SUPPORTED |
| [F40](api-mapping.md#f40) | P2 M5 U | N | Bước 2–3 | Phân nhóm dự kiến | BLOCKED |
| [F41](api-mapping.md#f41) | P3 I§V M6 | N | Bước 3 | Đánh giá nguy cơ và dị nguyên | BLOCKED |
| [F42](api-mapping.md#f42) | P A M7–8 | N | A0–5 | Tư vấn và khai diễn biến cấp | UNSUPPORTED |
| [F43](api-mapping.md#f43) | P A M8 | N | A6–9 | Nhiễm trùng, điều trị, tiền sử bản thân và gia đình | UNSUPPORTED |
| [F44](api-mapping.md#f44) | P B H M10–12 | N | B1–4 | Khai chẩn đoán cũ, biểu hiện, sẩn và phù | UNSUPPORTED |
| [F45](api-mapping.md#f45) | P B H | N | B5–8 | Đợt trước, thuốc, tiền sử | UNSUPPORTED |
| [F46](api-mapping.md#f46) | P B U M15 | N | B9–10 | Tuân thủ, đáp ứng và ảnh trước tái khám | BLOCKED |
| [F47](api-mapping.md#f47) | P phụ lục B U M16 | N+B | Nhật ký phù | AAS7 | UNSUPPORTED |
| [F48](api-mapping.md#f48) | P phụ lục H B | N+B | Thang đo | UCT, AECT, DLQI, CU-Q2oL tự điền | UNSUPPORTED |
| [F49](api-mapping.md#f49) | T7 U M9 | N+B | Nhắc lịch | Thông báo đẩy | UNSUPPORTED |
| [F50](api-mapping.md#f50) | B A1 V | B | Tiếp nhận | Tra cứu và tạo hồ sơ đầu tiên | BLOCKED |
| [F51](api-mapping.md#f51) | B A1 V I | B | Hành chính | Đồng bộ HIS và BM-10 | UNSUPPORTED |
| [F52](api-mapping.md#f52) | B U | B | B1–9 | Lưu nháp đa bước và hoàn tất bệnh án | UNSUPPORTED |
| [F53](api-mapping.md#f53) | B V | B | B2–3 | Sửa dị nguyên, nhiễm trùng CAP, đợt cũ MAN và tiền sử | UNVERIFIED |
| [F54](api-mapping.md#f54) | B V | B | B2.4 | Thêm, sửa, xóa dòng test | UNVERIFIED |
| [F55](api-mapping.md#f55) | B V | B | B3–4 | Khám theo thể và tổng thang đo | UNVERIFIED |
| [F56](api-mapping.md#f56) | B V | B | B3 | Bảng tổn thương lặp | UNVERIFIED |
| [F57](api-mapping.md#f57) | B U | N+B | B5 | Xem và ghi xét nghiệm | UNVERIFIED |
| [F58](api-mapping.md#f58) | B V U | B | B6 A0 | Chẩn đoán và cập nhật đầu bệnh án | UNVERIFIED |
| [F59](api-mapping.md#f59) | B C | B | C | Quản lý lịch hẹn và trạng thái đến khám | UNSUPPORTED |
| [F60](api-mapping.md#f60) | B D U | B | D | Chụp, gắn và xóa ảnh trong đợt thay bệnh nhân | BLOCKED |
| [F61](api-mapping.md#f61) | B D U I IV | N+B | G | Phân loại ảnh tự động và tách sẩn/phù | UNSUPPORTED |
| [F62](api-mapping.md#f62) | B C | B | C | Tải trực tiếp danh sách lượt theo hồ sơ | UNVERIFIED |
| [F63](api-mapping.md#f63) | U P0 | N+B | Lịch sử đỏ | Đọc lại các phiên đỏ | UNVERIFIED |

### Giới hạn sản phẩm

U và P/B xác định hai không gian nghiệp vụ. Không tạo cây ADMIN, điều dưỡng, quản trị quyền, cơ sở, danh mục, chuyển chi nhánh hoặc công cụ xóa hồ sơ. Không mở vòng đời chu kỳ thủ công chỉ vì có A84/A90. Không biến ngưỡng 6 tuần thành chẩn đoán. Chưa có mobile source triển khai để kế thừa. Các điều kiện phát hành ở [yêu cầu thiết bị](mobile-requirements.md).
