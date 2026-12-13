# Rủi ro và điều kiện quyết định

Trạng thái 14/12/2026. Đây là sổ kiểm soát, không phải backlog chức năng mới. [Gap nghiệp vụ và KT1–10](../frontend-specification/gap-analysis.md) tiếp tục có hiệu lực.

|Mức và mốc|Rủi ro, tác động|Chủ thể xác nhận và bằng chứng cần có|
|---|---|---|
|Cao · trước P11|Chưa kiểm thiết bị và registry tại môi trường làm việc. Bản Go trên cửa hàng có thể khác theo vùng|Mobile xác nhận template đúng SDK 58, Node và npm, Go tương thích trên hai máy. Nếu thiếu thì ghi chặn nghiệm thu G, không hạ SDK|
|Cao · P12|React 19.3, Router 58 và renderer có thể lệch peer hoặc API cũ|Mobile đối chiếu package phát hành, manifest, npm ls, test render, protected route và kiểm cả hai máy. Không dùng force|
|Cao · P23|Chưa chạy Java, schema, LAN và TLS. Địa chỉ loopback hoặc port ký sai làm mất ảnh|Vận hành cung cấp origin test, DB đã init, tài khoản N/B và dữ liệu MAN/CAP có quan hệ. Chứng minh A54 và tải URL nguyên vẹn trước P626|
|Cao · P31–33, P614|KT3 chưa kiểm UserInfo, role_name, thời hạn, định danh và ExamHistoryResponse trên wire|Backend và mobile đối chiếu JSON khử định danh A03/05/70. Thiếu thì khóa phần phụ thuộc. Không suy role theo tên hiển thị|
|Nghiêm trọng · P43|G04 thiếu nội dung, phiên bản gói offline và đích gọi đã phê duyệt. Giá trị mặc định yml không phải phê duyệt. Go không chứng minh cài mới mất mạng|Đơn vị chuyên môn duyệt đủ bốn khóa, lời, số thật và quy trình thử số an toàn. Không phát hành T hoặc xác nhận M01 khi thiếu. Không mở đường vòng đăng nhập N|
|Cao · P43|G03 có thể trả 200 khi cập nhật cùng UUID, kết quả gửi không rõ|Chỉ nhận 201 cho phiên mới. Giữ UUID, chặn phát lại, không bỏ cảnh báo. Chủ hợp đồng xác nhận trước khi đổi hành vi|
|Cao · P602, P606|KT6 SMS thật cần dịch vụ. F13 và che đa nhiệm có rủi ro lộ dữ liệu khi đổi chủ, crash hoặc đổi khóa|Vận hành xác nhận SMS trên số thử, mobile kiểm M03–04 cả hai máy và lỗi kho. Lỗi bảo vệ thì khóa đọc. Không lưu plaintext|
|Vừa · P607, P610–612|KT4 thiếu MAN có thể là lỗi. G22 khác size. KT5 thiếu trường A69. KT7 mô hình hạn chế|Kiểm phản hồi thật, phân biệt lỗi và chưa có chu kỳ. A71 dùng mặc định, A75 chỉ phần cho phép. Không tự xóa mô tả cũ, không ép Không rõ thành false|
|Cao · P617–625|KT10 không xóa bằng null. G27 bỏ trường cơ quan. G29 không có exam_id. KT8 thiếu quy đổi điều trị|Kiểm đọc lại dữ liệu đã sửa, chặn thay đổi cần xóa. Giữ phạm vi chỉ số cho phép và đơn theo record. Không tự phân tầng|
|Cao · P626–629|KT2, KT6 và hành vi camera OEM có thể phá liên kết hoặc làm biến đổi ảnh|Kiểm khóa cha, MIME thực, 5 MiB, màu, hướng, quyền, URL hết hạn và lỗi một phần. Chưa xác minh định dạng thì không hứa hỗ trợ. Thiếu liên kết dừng hiển thị|
|Nghiêm trọng · P72|T7 push thiếu API và Android Go không hỗ trợ remote push. KT1, KT9 cùng F40–63 ngoài scope|Chủ sản phẩm ghi ngoại lệ nghiệm thu. Không công bố đạt đủ T1–7, không tạo task mở lại hoặc tự chuyển runtime|

Không có blocker nghiệp vụ ngăn soạn cấu hình P11. Trước khi viết từng slice cần có nguồn hợp đồng, quyền và điều kiện của chính slice. Không để một dịch vụ chưa sẵn sàng chặn các nhánh độc lập. Không xem rủi ro đã xử lý khi chưa có bằng chứng.
