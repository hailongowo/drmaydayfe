# Yêu cầu Android và iOS

[Nguồn](frontend-specification.md) · U Nguyên tắc, Hình ảnh và Kiểm thử · T1–7 · I IV · [Nghiệm thu từng màn](screen-inventory.md). Các lựa chọn kỹ thuật dưới đây là đề xuất cho React Native. Không ràng buộc thư viện.

## Trình bày dùng chung

- Dùng Be Vietnam Pro. Câu hỏi 22–24 đậm 700, nút 16 đậm 600, thân 16, chú thích tối thiểu 15, giãn dòng ≥1,45. Căn trái. Nền #FFFFFF, chữ và nội dung mạn #193937, chính #006E69, nền chọn #E1F7F2, nguy hiểm #B72936. Chữ trắng trên nền đậm. Tương phản chữ thường ≥4,5:1 và viền ≥3:1.
- Lưới 8, lề ngang 16–24, cách lựa chọn 8, nhóm 24. Thẻ chọn và nút chính cao ít nhất 52 pt iOS hoặc dp Android, chạm cả hàng. [Biểu tượng trong kho SVG](../assets/svg/README.md) dùng khung 24 × 24 nét tròn 1,8–2 kèm nhãn. Bỏ minh họa ở cảnh báo. Xưng “bạn” với N. Mỗi bước một nhiệm vụ.
- Tôn trọng tai thỏ, thanh trạng thái, vùng vuốt và điều hướng cạnh dưới. Không cộng inset hai lần. Giữ màu system bar đủ tương phản. Xoay ngang hoặc chia cửa sổ giữ lựa chọn, lỗi, cuộn và vị trí nhập. Thu hẹp về một cột, không ép chữ hay khóa hướng nếu chưa có yêu cầu.
- Khi có lỗi nhập, mở nhóm đang thu gọn để hiện ô sai đầu tiên. Không dùng màu làm tín hiệu duy nhất. Bàn phím số vẫn cho đóng trên iOS. Xử lý dấu phẩy thập phân thành số JSON, không đổi dấu thập phân bằng cách nối chữ số. Back theo [điều hướng](navigation-specification.md).

## Phiên, dữ liệu và kết nối

- F06–13. Token trong vùng lưu bí mật do hệ điều hành bảo vệ, dùng cơ chế dựa trên Keychain hoặc Keystore. Không ghi mật khẩu, SMS, ảnh, URL ký, thông tin bệnh nhân vào log, thông báo hay params. Khi nền che giao diện nhạy cảm trong đa nhiệm. Hủy preview khi đổi tài khoản. Khi quay lại kiểm hạn và vai trò, tải lại A87 khi ngày có thể đổi. Không yêu cầu chạy nền.
- Đề xuất chỉ cache bền phần hồ sơ A đã đọc thành công, mã hóa và phân vùng theo user_id, person_id và vai trò. Gắn thời điểm, xóa khi logout, đổi chủ, thu hồi quyền hoặc kết thúc phiên. Mất mạng không được dùng cache để tự xác thực. Sau kết nối lại đọc mới, không đẩy dữ liệu ghi cũ. Tách cấu hình công khai T khỏi cache người dùng.
- F01–04. Có gói cảnh báo được phê duyệt trên máy ngay lần cài đầu, kiểm phiên bản và đủ bốn khóa khi thay. Không phụ thuộc mạng để hiển thị số hoặc mở trình gọi. Không tự gọi, đọc nhật ký cuộc gọi hoặc suy đoán kết nối. Không thiết bị gọi được thì hiển thị số cho người dùng. Thiếu gói là điều kiện chặn phát hành luồng cấp.
- F30–33. Xin quyền camera đúng lúc, giải thích trước, ưu tiên bộ chọn ảnh hệ thống, không đòi quyền đọc cả thư viện. Từ chối cho chọn cách còn lại, quay lại hoặc mở cài đặt theo chủ ý. Chỉ đọc tệp đã chọn, xóa bản tạm của app sau khi xong. Không xin vị trí, danh bạ, SMS hay quyền thông báo trong phạm vi hiện tại.
- Giữ màu, tỷ lệ, hướng ảnh và tắt làm đẹp. Không bắt đủ ba góc ngoài quy trình nghiên cứu đã duyệt. Cho xem lớn và chụp lại. Không hứa kiểm mờ tự động. Không đưa ảnh vào bản sao ngoại tuyến. Dùng file_url nguyên vẹn đúng đích lưu trữ, không gắn Bearer vào URL ký. Không thử tải bằng đường dẫn tự ghép.
- F18/21/22/29/30. Danh sách ảo hóa theo khóa ổn định, giới hạn ảnh giải mã đồng thời, hủy truy vấn cũ, chống gửi hai trang trùng. Không tải trước toàn bộ ảnh hoặc mọi chi tiết lượt. API không phân trang chỉ ảo hóa phần hiển thị. Kết nối lại tự thử đọc còn cần, không lặp thao tác ghi chưa rõ kết quả.

## Kiểm thử trước phát hành

Đến hết P71 kiểm các ca liên quan trên Android Emulator qua Expo Go với backend Docker Desktop cục bộ. Ghi riêng phần chỉ kiểm được trên máy thật. Tại QA cuối P72 chạy lại toàn bộ ca trong phạm vi trên từng máy Android thật và iPhone thật. Mỗi lần chạy ghi model, hệ điều hành, bản app, môi trường, kết quả và bằng chứng đã che dữ liệu. Chưa chạy trong giai đoạn đặc tả.

|Ca|Thao tác và điều kiện đạt|Nguồn|
|---|---|---|
|M01|Tải ứng dụng trong Expo Go, sau đó ngắt kết nối API và mở T để kiểm tra Bước 0 dự phòng. Đọc đủ bốn câu, thao tác trong mục tiêu 30 giây, cảnh báo tức thời, gọi được khi có trình gọi, từ chối không báo đã gọi.|T1–2, P0, U|
|M02|Đăng nhập đúng, sai, để trống và role lạ. Không lộ tài khoản hoặc dữ liệu cây cũ.|T3–4, U|
|M03|Xem A, ngắt mạng và mở lại khi phiên còn hạn. Thấy ngày đồng bộ. Đăng xuất, khởi động lại, đăng nhập tài khoản khác, không còn dữ liệu cũ.|T5–6|
|M04|Hai GET cùng hết hạn chỉ đổi token một lần. Thu hồi quyền trong khi mở ảnh, quay lại không thấy ảnh cũ.|U Lỗi, F07|
|M05|Chấm 0, thiếu ngày, bấm lưu hai lần, ngắt mạng sau gửi. Chỉ một bản ghi và không biến thiếu thành 0.|U Nhật ký|
|M06|Từ chối camera, chọn ảnh, ngắt sau tải và trước gắn. Sau khôi phục không nhân đôi tệp hoặc liên kết.|U Hình ảnh|
|M07|Xoay dọc và ngang khi đang sửa biểu mẫu. Giữ dữ liệu nhập, lỗi và khả năng cuộn đến các nút thao tác.|U Kiểm thử|
|M08|Push cho phép và từ chối còn chặn nghiệm thu T7. Khi mở G49 cần kiểm tra phiên trước điều hướng và lời nhắc kín đáo.|T7, U|
|M09|Khi mở G40–46, thử dưới, bằng và trên 6 tuần rồi đổi biểu hiện. Bỏ câu đã ẩn và không lặp dữ liệu bước chung.|P2–3, U|
