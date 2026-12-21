# Phạm vi triển khai

[Nguồn và ký hiệu](frontend-specification.md) · Đơn vị đếm là một mục tiêu tương tác có thể nghiệm thu. Gộp bước bắt buộc cùng giao dịch, đếm một lần khi dùng chung. Không đếm các nút đóng, quay lại hoặc API quản trị độc lập.

| Phân loại | Số | Quyết định |
| --- | --- | --- |
| SUPPORTED | 35 | Triển khai (28 trong F01–39; 7 trong F40–63 sẵn sàng từ backend `69d5562`) |
| PARTIALLY_SUPPORTED | 18 | Triển khai phần độc lập (7 trong F01–39; 11 trong F40–63 sẵn sàng từ backend `69d5562` / FE cục bộ) |
| CLIENT_ONLY | 4 | Xử lý tại thiết bị |
| BLOCKED | 3 | Hoãn phần nộp server vì thiếu điều kiện (F44–45 chờ seed template MAN; F60 chờ quyền BS) |
| UNSUPPORTED | 2 | Hoãn vì thiếu khả năng (F59 lịch hẹn/trạng thái đến; F61 AI ảnh) |
| UNVERIFIED | 1 | Chờ xác minh (F62 wildcard A66) |

39 mục nền (F01–39) thuộc phạm vi P1–P72. Ngoài ra, sau khi đồng bộ backend `69d5562` và đối chiếu bộ câu hỏi đã có trong 2 tài liệu DOCX, **18 mục trong F40–63** (7 SUPPORTED + 11 PARTIALLY_SUPPORTED) đã có thể mở rộng triển khai theo đợt tiếp theo (xem chi tiết phần làm được và phần còn thiếu trong [sổ chênh lệch](gap-analysis.md)). Không tự bật 6 mục còn `BLOCKED`/`UNSUPPORTED`/`UNVERIFIED` trước khi đủ điều kiện. K là trạng thái trước định danh. N và B dùng chung A, V, Q, G theo quyền. H và W dùng chung dữ liệu lịch sử. J và W dùng chung chi tiết chu kỳ.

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
| [F40](api-mapping.md#f40) | P2 M5 U | N | Bước 2–3 | Phân nhóm dự kiến (<6w / ≥6w, tạo hồ sơ CAP/MAN) | PARTIALLY_SUPPORTED |
| [F41](api-mapping.md#f41) | P3 I§V M6 | N | Bước 3 | Đánh giá nguy cơ, 4 dị nguyên, cảnh báo sơ bộ & CSYT gần nhất | PARTIALLY_SUPPORTED |
| [F42](api-mapping.md#f42) | P A M7–8 | N | A0–5 | Tư vấn mức độ & khai diễn biến cấp (`CAP_TU_KHAI`) | PARTIALLY_SUPPORTED |
| [F43](api-mapping.md#f43) | P A M8 | N | A6–9 | Nhiễm trùng, điều trị, tiền sử bản thân và gia đình (`CAP_TU_KHAI`) | SUPPORTED |
| [F44](api-mapping.md#f44) | P B H M10–12 | N | B1–4 | Khai chẩn đoán cũ, biểu hiện, sẩn và phù (FE dựng được UI, thiếu template MAN) | BLOCKED |
| [F45](api-mapping.md#f45) | P B H | N | B5–8 | Đợt trước, thuốc, tiền sử (FE dựng được UI, thiếu template MAN & FK thuốc cũ) | BLOCKED |
| [F46](api-mapping.md#f46) | P B U M15 | N | B9–10 | Tuân thủ, đáp ứng B.9 (đủ API) & ảnh trước tái khám B.10 (thiếu khóa `exam_id`) | PARTIALLY_SUPPORTED |
| [F47](api-mapping.md#f47) | P phụ lục B U M16 | N+B | Nhật ký phù | AAS7 (`A135–137`, chờ đối chiếu bản dịch trước phát hành) | SUPPORTED |
| [F48](api-mapping.md#f48) | P phụ lục H B | N+B | Thang đo | Điểm tổng UCT/AECT/DLQI/CU-Q2oL & hoạt động bệnh (BS đủ API; BN chưa có bộ câu) | PARTIALLY_SUPPORTED |
| [F49](api-mapping.md#f49) | T7 U M9 | N+B | Nhắc lịch | Hộp thư thông báo + sự kiện lâm sàng + nhắc cục bộ FE (chưa có remote push FCM) | PARTIALLY_SUPPORTED |
| [F50](api-mapping.md#f50) | B A1 V | B | Tiếp nhận | Tra cứu BN (`doctor/patients`) & tạo hồ sơ đầu tiên (chưa có filter Khám mới/Tái khám) | PARTIALLY_SUPPORTED |
| [F51](api-mapping.md#f51) | B A1 V I | B | Hành chính | Xem đủ hành chính & BHYT ở BS (chưa đồng bộ HIS & chưa sửa BM-10) | PARTIALLY_SUPPORTED |
| [F52](api-mapping.md#f52) | B U | B | B1–9 | Trạng thái nháp/hoàn tất phiên khám (`V5`) (chưa có lưu nháp đa bước toàn bệnh án) | PARTIALLY_SUPPORTED |
| [F53](api-mapping.md#f53) | B V | B | B2–3 | Sửa dị nguyên, nhiễm trùng CAP, đợt cũ MAN và tiền sử (thiếu bảng thuốc cũ `KT7`) | PARTIALLY_SUPPORTED |
| [F54](api-mapping.md#f54) | B V | B | B2.4 | Thêm, sửa, xóa dòng test CIndU (`A119/121–123`) | SUPPORTED |
| [F55](api-mapping.md#f55) | B V | B | B3–4 | Khám theo thể CAP/MAN (`A65/77/80`) & tổng thang đo (`/activity-assessments`, `/proms`) | SUPPORTED |
| [F56](api-mapping.md#f56) | B V | B | B3 | Bảng tổn thương lặp (`A58/62–63/67/73–74/133`) | SUPPORTED |
| [F57](api-mapping.md#f57) | B U | N+B | B5 | Xem và ghi xét nghiệm CLS (`A92–93`, đã sửa ownership BN `bf14389`) | SUPPORTED |
| [F58](api-mapping.md#f58) | B V U | B | B6 A0 | Chẩn đoán xác định (`A69/76/79`, thiếu bảng chẩn đoán tái khám nhiều dòng `KT9`) | PARTIALLY_SUPPORTED |
| [F59](api-mapping.md#f59) | B C | B | C | Quản lý lịch hẹn và trạng thái đến khám | UNSUPPORTED |
| [F60](api-mapping.md#f60) | B D U | B | D | Chụp, gắn và xóa ảnh trong đợt thay bệnh nhân | BLOCKED |
| [F61](api-mapping.md#f61) | B D U I IV | N+B | G | Phân loại ảnh tự động và tách sẩn/phù | UNSUPPORTED |
| [F62](api-mapping.md#f62) | B C | B | C | Tải trực tiếp danh sách lượt theo hồ sơ | UNVERIFIED |
| [F63](api-mapping.md#f63) | U P0 | N+B | Lịch sử đỏ | Đọc lại các phiên báo động đỏ (`A55`, đã xác minh guard & lọc chủ sở hữu) | SUPPORTED |

### Giới hạn sản phẩm

U và P/B xác định hai không gian nghiệp vụ. Không tạo cây ADMIN, điều dưỡng, quản trị quyền, cơ sở, danh mục, chuyển chi nhánh hoặc công cụ xóa hồ sơ. Không mở vòng đời chu kỳ thủ công chỉ vì có A84/A90. Không biến ngưỡng 6 tuần thành chẩn đoán. Chưa có mobile source triển khai để kế thừa. Các điều kiện phát hành ở [yêu cầu thiết bị](mobile-requirements.md).
