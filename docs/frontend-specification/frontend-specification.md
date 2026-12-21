# DrMayDay · Đặc tả triển khai React Native cho Android và iOS

Bản rà soát ngày 21/12/2026 (đồng bộ mã nguồn backend `anhhoangtrung05/DrMayDayBackend` nhánh `main` commit `69d5562`, đối chiếu [API Design - IT4788 - IT1 CT3.xlsx](../API%20Design%20-%20IT4788%20-%20IT1%20CT3.xlsx) và [Danh sách chức năng sản phẩm](../Copy%20of%20Danh%20s%C3%A1ch%20ch%E1%BB%A9c%20n%C4%83ng%20c%E1%BA%A7n%20c%C3%B3%20c%E1%BB%A7a%20s%E1%BA%A3n%20ph%E1%BA%A9m.xlsx)). **18 màn hình** trong đợt nền F01–39 (đã triển khai) và **18 chức năng mở rộng** trong F40–63 nay đã đủ khả năng backend (`69d5562`) hoặc làm được ngay ở frontend. Trong **63 chức năng**, **57** đã có phần triển khai được (35 SUPPORTED, 18 PARTIALLY_SUPPORTED, 4 CLIENT_ONLY) và chỉ còn **6** mục bị chặn/chưa hỗ trợ/chưa xác minh (3 BLOCKED, 2 UNSUPPORTED, 1 UNVERIFIED). Chưa thể nghiệm thu trọn bộ tiêu chí vì chưa có remote push FCM thực tế, thiếu API gỡ token khi đăng xuất và giới hạn Expo Go Android cho remote push.

| Trạng thái | Số chức năng |
| --- | --- |
| SUPPORTED | 35 |
| PARTIALLY_SUPPORTED | 18 |
| CLIENT_ONLY | 4 |
| BLOCKED | 3 |
| UNSUPPORTED | 2 |
| UNVERIFIED | 1 |

## Cách sử dụng

Đối chiếu [kho SVG DrMayDay](../assets/svg/README.md) với [quy tắc hiển thị](mobile-requirements.md) khi chọn biểu tượng và hình minh họa.

1. Đọc [phạm vi](feature-scope.md) và [luồng thay đổi](adjusted-user-flows.md). Một F là một mục tiêu, dùng chung mã giữa các vai trò. Không tự bật mục hoãn.
2. Từ [màn hình và AC](screen-inventory.md), tra [điều hướng](navigation-specification.md), [quyền](permission-matrix.md) và [ánh xạ hành động](api-mapping.md). Theo liên kết A tới [137 hợp đồng](api-capability-matrix.md) và tên thao tác gốc.
3. Áp dụng [thành phần](component-inventory.md) và [yêu cầu thiết bị](mobile-requirements.md). Kiểm [chênh lệch và điều kiện mở lại](gap-analysis.md) trước khi giao việc. G cùng số F chỉ phần bị giới hạn.

## Nguồn và mức xác nhận

- **A01–137** theo [API Specification](../../backend/API_SPECIFICATION.md), nguồn quyết định phương thức, quyền, dữ liệu và thao tác. Kiểm tra tĩnh khớp 137 cặp phương thức và đường dẫn chính trong [features](../../backend/src/main/java/com/example/drmayday/features/) (bao gồm A135–137 phân hệ 15 Nhật ký AAS7 mới cập nhật). Lưu ý: bản đồng bộ mã nguồn backend ngày 21/12/2026 (`69d5562`) còn có 32 endpoint mới (tổng 169 endpoint + 1 alias = 170 dòng trong [API Design - IT4788 - IT1 CT3.xlsx](../API%20Design%20-%20IT4788%20-%20IT1%20CT3.xlsx)), các thay đổi trên A71/A92/A94/A95 và các trường mới (`avatar_url`, `template_id`, `exam.status`, `his_code` placeholder) chưa được cập nhật vào `backend/API_SPECIFICATION.md`; danh sách đối chiếu nằm tại cuối [ma trận API](api-capability-matrix.md#bổ-sung-từ-mã-nguồn-backend-chưa-có-trong-api_specificationmd-commit-69d5562) và [KT11](gap-analysis.md#đối-chiếu-kỹ-thuật-bổ-sung). Phần Nguồn của từng thao tác dẫn tới controller, service, DTO và test liên quan. Kiểm tra thêm [SecurityConfig](../../backend/src/main/java/com/example/drmayday/features/security/SecurityConfig.java) và [BaseResponse](../../backend/src/main/java/com/example/drmayday/common/dto/BaseResponse.java). Mã nguồn bổ sung ràng buộc chi tiết tại F khi đặc tả không ghi rõ. Mâu thuẫn được giới hạn trong G hoặc KT, không đổi hợp đồng.
- **U** là [DrMayDay Mobile UI](../DrMayDay-Mobile-UI.html), chuẩn trình bày và tương tác. **T1–7** là [tiêu chí thiết bị](../tieuchi.txt).
- **P** là [luồng cập nhật](../Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx), số sau P là bước, A/B là nhánh hoặc phụ lục theo ghi chú. **H** là [bệnh án bệnh nhân](../Giao_dien_Benh_nhan_BA_man_chot.docx). **M** kèm số trang là [mockup](../Mobile_app_mockup_slide_deck%202.pptx.pdf).
- **B** ở cột nguồn là [thiết kế bác sĩ](../Thiet_ke_giao_dien_Bac_si_BA_man_chot.docx) theo thẻ và mục. **V** là [bảng biến bác sĩ](../Bang_bien_Bac_si_v2.docx). **I** là [từ điển dữ liệu v2](../DATA_DICTIONARY_SPECIFICATION_v2.0.pdf). Mô hình nghiên cứu và biến mong muốn không tự tạo quyền ghi.
- Ở cột vai trò, K là trước xác thực, N bệnh nhân, B bác sĩ. ID màn một chữ có nghĩa theo bảng route. Nhãn A/B/D/C nội bộ W là thẻ bệnh án.
- **Xác nhận** trong tài liệu là bằng chứng tĩnh từ nguồn trên. **Suy luận** gồm liên kết khóa giữa các response, phụ thuộc và giới hạn phần dùng độc lập. **Đề xuất** gồm tên route, cấu trúc stack, component, xử lý cache, quy tắc UX chi tiết và ca thử dẫn từ U, T và luồng ghi trên từng màn. **Chưa xác minh** gồm các mục UNVERIFIED, triển khai môi trường thật, SMS, thiết bị, dịch vụ ảnh và phê duyệt chuyên môn. Không tuyên bố đã chạy backend hay nghiệm thu thiết bị.

## Hợp đồng dùng chung

Dùng lớp gọi API chung, tách kiểm tra envelope, xác thực và ánh xạ DTO khỏi hiển thị. Đọc code dưới dạng chuỗi. Chỉ thành công khi HTTP phù hợp và code = "1000", riêng A102 nhận nội dung trực tiếp. message là thông tin bổ sung. Void cho phép thiếu data. Danh sách rỗng HTTP 200 là trạng thái rỗng. Thiếu data bắt buộc, sai kiểu hoặc sai khóa thì báo không đủ dữ liệu và không chuyển trạng thái. Không đưa Object chưa xác định lên màn hình. Không tự cấp mã bệnh nhân hay chuyển trạng thái bằng mock.

|Mã và HTTP theo bảng lỗi API|Phản hồi trên mọi màn theo U|
|---|---|
|1001 · 400/405|Ánh xạ data.field_errors[].field và reason về ô, mở nhóm, đọc lỗi đầu, giữ trường còn lại. Sai phương thức là lỗi tích hợp.|
|1002 · 401|Dùng F07 một lần, chỉ phát lại GET khi phiên và vai trò còn đúng. Nếu mất xác thực về L.|
|1003 · 403|Dừng, thu hồi hiển thị, về cha. Không thử bằng vai trò khác.|
|1004 · 404|Mục không còn hoặc không tìm thấy, tải lại cha. Không chuyển lỗi thành danh sách rỗng.|
|1005 · 409|Tải bản mới để đối chiếu, không ghi đè hoặc gửi lại mù.|
|1006 · 429|Dừng gửi lặp, chỉ cho thử khi hết giới hạn đã biết.|
|1007 · 401|Báo sai thông tin chung, không tiết lộ tài khoản. Không refresh vòng lặp.|
|1008 · 400/401|Mã khôi phục sai hoặc hết hạn cho xin mới. Refresh lỗi thì kết thúc phiên.|
|1009 · 413, 1010 · 415|Chọn tệp nhỏ hơn hoặc đúng loại. Không sửa ảnh âm thầm.|
|1011 · 503, 1012 · 500|Giữ nội dung hợp lệ, cho thử tại bước lỗi. Chỉ dùng data.trace_id nếu có để đối soát, không lộ stack hay dữ liệu riêng.|

Nguồn A mục Mã lỗi tổng hợp. reason gồm required, invalid_type, invalid_format, out_of_range, too_long, not_allowed, invalid_value. Mã lạ hoặc timeout không chứng minh thất bại ghi. Đọc lại tài nguyên trước khi thử tiếp. Với thao tác không thể đối soát, báo chưa xác định kết quả, không tự lặp. Không lấy chuỗi message làm điều kiện nghiệp vụ.

## Kiểm tra nhất quán

137 mục thuộc 15 phân hệ, 49 GET, 31 POST, 41 PUT và 16 DELETE. Mỗi F gắn vai trò, nguồn và bước. Mỗi route có hành động trong phạm vi và AC. Các thao tác hoãn không có đường vào. Phiên bản này chỉ giao tài liệu, không sửa backend, ứng dụng hay luồng gốc.
