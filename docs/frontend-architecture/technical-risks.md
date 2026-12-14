# Rủi ro và điều kiện quyết định

Trạng thái 14/12/2026. Đây là sổ kiểm soát, không phải backlog chức năng mới. [Gap nghiệp vụ và KT1–10](../frontend-specification/gap-analysis.md) tiếp tục có hiệu lực.

|Mức và mốc|Rủi ro, tác động|Chủ thể xác nhận và bằng chứng cần có|
|---|---|---|
|Cao · trước P11|Có biên bản P11 và kiểm lại Expo Go trên AVD. Bản Go trên cửa hàng có thể khác theo vùng|Mobile xác nhận template đúng SDK 58, Node và npm, Go tương thích trên AVD, kiểm lại hai máy thật ở P72. Nếu thiếu thì ghi chặn nghiệm thu G, không hạ SDK|
|Cao · P12|React 19.3, Router 58 và renderer có thể lệch peer hoặc API cũ|Mobile đối chiếu package phát hành, manifest, npm ls, test render, protected route và kiểm trên AVD. Không dùng force|
|Cao · P23|Java và schema QA đã chạy qua localhost. Chưa xác nhận TLS đích. Địa chỉ loopback hoặc port ký sai làm mất ảnh|Vận hành cung cấp origin test, DB đã init, tài khoản N/B và dữ liệu MAN/CAP có quan hệ. Chứng minh A54 và tải URL nguyên vẹn trước P626|
|Cao · P31–33, P614|KT3 đã kiểm UserInfo, role_name, thời hạn và định danh A03/A05 trên Java QA cả N và B. Chưa kiểm ExamHistoryResponse của A70|Backend và mobile đối chiếu JSON khử định danh A03/05/70. Thiếu thì khóa phần phụ thuộc. Không suy role theo tên hiển thị|
|Nghiêm trọng · P43|A54 APP_GD1_V1 và Bước 0 khác nhãn, câu 2 và cảnh báo. Go không chứng minh cài mới mất mạng|Dùng nguyên gói A54 hợp lệ khi online, giữ 115 đã duyệt. Bước 0 dự phòng không gửi. Giữ cảnh báo đang mở, không chuyển đáp án giữa hai gói. M01 đã nghiệm thu trên Expo Go với xác nhận của người dùng cho hai ca trình gọi. Kiểm lại ở P72|
|Nghiêm trọng · P43|G03 còn mở. A56 trùng UUID trả 200 sau khi ghi, phiên ẩn danh thiếu bằng chứng chủ|Chỉ gửi một lần với UUID mới, nhận 201/1000 đã kiểm. Không đối soát bằng POST. Chặn chuyển tiếp khi chưa rõ, giữ cảnh báo. Chủ hợp đồng cần xác nhận cách đối soát an toàn|
|Cao · P51|Thay đổi luồng vào A có thể bỏ sót nhánh N|P43 và AC F14 cả N/B đã nghiệm thu. Giữ guard và kiểm lại khi đổi luồng. G04, M01 bắt buộc qua P71, P72 và trước phát hành|
|Cao · P51|A12 và phản hồi A13 chỉ trả năm hoặc null. GET đầu sau timeout PUT đã trả dữ liệu cũ trước khi Java ghi xong. Sau timeout không thể đối soát ngày và tháng kể cả khi năm trùng|Không điền ngày từ năm. Chỉ gửi ngày lịch được chọn. Khi mất phản hồi, loại bản cũ, chỉ đọc A12 và báo chưa xác nhận. Yêu cầu tải lại trước khi sửa tiếp. Không thể bảo đảm thời điểm ghi xong bằng GET. Không tự gửi lại PUT. [Bằng chứng](../../mobile/README.md#kiểm-chứng-p51)|
|Cao · P602, P606|KT6 SMS thật cần dịch vụ. F13 và che đa nhiệm có rủi ro lộ dữ liệu khi đổi chủ, crash hoặc đổi khóa|Vận hành xác nhận SMS trên số thử ở P72, mobile kiểm M03–04 trên AVD rồi trên cả hai máy thật ở P72 và lỗi kho. Lỗi bảo vệ thì khóa đọc. Không lưu plaintext|
|Vừa · P607, P610–612|KT4 thiếu MAN có thể là lỗi. G22 khác size. KT5 thiếu trường A69. KT7 mô hình hạn chế|Kiểm phản hồi thật, phân biệt lỗi và chưa có chu kỳ. A71 dùng mặc định, A75 chỉ phần cho phép. Không tự xóa mô tả cũ, không ép Không rõ thành false|
|Cao · P617–625|KT10 không xóa bằng null. G27 bỏ trường cơ quan. G29 không có exam_id. KT8 thiếu quy đổi điều trị|Kiểm đọc lại dữ liệu đã sửa, chặn thay đổi cần xóa. Giữ phạm vi chỉ số cho phép và đơn theo record. Không tự phân tầng|
|Cao · P626–629|KT2, KT6 và hành vi camera OEM có thể phá liên kết hoặc làm biến đổi ảnh|Kiểm khóa cha, MIME thực, 5 MiB, màu, hướng, quyền, URL hết hạn và lỗi một phần. Chưa xác minh định dạng thì không hứa hỗ trợ. Thiếu liên kết dừng hiển thị|
|Nghiêm trọng · P72|T7 push thiếu API và Android Go không hỗ trợ remote push. KT1, KT9 cùng F40–63 ngoài scope|Chủ sản phẩm ghi ngoại lệ nghiệm thu. Không công bố đạt đủ T1–7, không tạo task mở lại hoặc tự chuyển runtime|

Không có blocker nghiệp vụ ngăn soạn cấu hình P11. Trước khi viết từng slice cần có nguồn hợp đồng, quyền và điều kiện của chính slice. Không để một dịch vụ chưa sẵn sàng chặn các nhánh độc lập. Không xem rủi ro đã xử lý khi chưa có bằng chứng.
