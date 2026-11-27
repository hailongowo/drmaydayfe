# F04 · Sàng lọc công khai · patient-triage

## 1. Metadata & Traceability

**Vai trò:** Khách → bệnh nhân. **Ưu tiên đề xuất:** P0. **Phụ thuộc:** F01,F03.

Luồng bước 0–3, mockup tr. 3–6 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các nghiệp vụ chỉ có ở PDF/BA dùng hợp đồng đề xuất tại §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [1.pdf](<../../docs/1.pdf>).

## 2. Scope & User Flows

Bước 0 công khai, dừng khi có báo động đỏ. Bước 1 định danh, bước 2 chọn nhánh theo 6 tuần, bước 3 khai dị nguyên/nguy cơ dùng chung.

Sàng lọc công khai → cảnh báo và dừng hoặc định danh → thời gian bệnh → yếu tố nguy cơ → nhánh A/B.

Một cờ dương tính phải hiện cảnh báo ngay cả lúc mất mạng. Đúng sáu tuần vào nhánh mạn. Nội dung bước 3 theo phiên bản được duyệt.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Bốn cờ sàng lọc phải có giá trị; chỉ phân nhánh khi biết thời gian | Chọn các dấu hiệu hoặc xác nhận không có dấu hiệu. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 28 | thoi_gian_khoi_phat_tuan | Thời gian từ khi khởi phát bệnh (tuần) | Số | — | App bệnh nhân (BS sửa được) |
| 29 | bieu_hien_qua_trinh_benh | Biểu hiện trong quá trình bệnh | Một lựa chọn | Chỉ sẩn phù; Chỉ phù mạch; Sẩn phù + phù mạch | App bệnh nhân (BS sửa được) |

**Câu hỏi theo Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx.** Giữ nhãn BAMAN_SL/MOI để phân biệt nội dung cần duyệt.

- Khó thở, thở khò khè hoặc cảm giác nghẹn họng. · checkbox · APP · Lấy nguyên văn từ APP người bệnh.docx - Giai đoạn 1.

- Chóng mặt, xây xẩm mặt mày, tức ngực hoặc cảm thấy sắp ngất (nghi ngờ tụt huyết áp). · checkbox · APP · Lấy nguyên văn từ APP người bệnh.docx - Giai đoạn 1.

- Sưng nề nhanh ở môi, lưỡi hoặc cổ họng. · checkbox · APP · Lấy nguyên văn từ APP người bệnh.docx - Giai đoạn 1.

- Đau bụng quặn hoặc nôn mửa liên tục. · checkbox · APP · Lấy nguyên văn từ APP người bệnh.docx - Giai đoạn 1.

- [Nếu có >=1 dấu hiệu trên] Bạn có muốn gọi cấp cứu ngay bây giờ không? · yes_no_button · MOI · Đề xuất mới theo yêu cầu người dùng: hỏi xác nhận trước khi kích hoạt gọi cấp cứu.

- [Nút bấm] GỌI CẤP CỨU 115 · action_button · MOI · Đề xuất mới: nút gọi trực tiếp tổng đài cấp cứu (115 tại VN) hoặc hotline bệnh viện - cần nhóm xác nhận số gọi và cơ chế kỹ thuật (deep link tel:).

- Mã bệnh nhân His của bạn là gì? (nếu đã từng khám tại viện) · text · BAMAN · Đã có trong mục A1, Giao diện Bệnh nhân - BA mạn chốt.docx.

- Họ và tên của bạn? · text · BAMAN · Tham chiếu mục A1.

- Năm sinh của bạn? · text · BAMAN · Tham chiếu mục A1.

- Giới tính của bạn? · single_choice (Nam / Nữ) · BAMAN · Tham chiếu mục A1.

- Số điện thoại liên hệ? · text · BAMAN · Tham chiếu mục A1.

- Chiều cao và cân nặng của bạn? · text · APP · Theo APP người bệnh.docx, Phần 1 (nhánh "đã chẩn đoán mạn tính").

- Nghề nghiệp của bạn là gì? · single_choice (Công nhân / Nông dân / Học sinh - Sinh viên / Cán bộ công chức / Khác) · BAMAN · Từ mục A1, Giao diện Bệnh nhân - BA mạn chốt.docx - giữ nguyên danh sách lựa chọn đã có trên app hiện tại. Các trường còn lại của A1 (họ tên, ngày sinh, giới tính đã hỏi ở trên, dân tộc, địa chỉ, BHYT, người nhà...) đều lấy tự động từ hệ thống đăng ký của bệnh viện (Link với His), không hỏi lại.

- Bạn bị nổi các sẩn đỏ ngứa (mày đay), hay sưng nề da/niêm mạc không ngứa (phù mạch), hay cả hai? (Có ảnh minh họa để nhận diện) · single_choice (Mày đay / Phù mạch / Cả hai) · APP · Lấy nguyên văn từ APP người bệnh.docx.

- Vui lòng tự chụp/tải ảnh tổn thương sẩn phù hoặc phù mạch của bạn lên app. · photo_upload · APP · Lấy nguyên văn từ APP người bệnh.docx.

- Tình trạng nổi mày đay/phù mạch của bạn đã kéo dài trên 6 tuần chưa? · yes_no · APP · Câu hỏi phân nhánh chính - lấy nguyên văn từ APP người bệnh.docx.

- Mỗi nốt sẩn phù đơn lẻ thường biến mất trong bao lâu? (Dưới 1 giờ / 1-24 giờ / Trên 24 giờ) · single_choice (Dưới 1 giờ / 1-24 giờ / Trên 24 giờ) · APP · Lấy nguyên văn từ APP người bệnh.docx.

- Vui lòng chụp ảnh mới hoặc tải ảnh tổn thương da hiện tại để đối chiếu với ảnh trước đó của bạn (nếu hệ thống đã lưu). · photo_upload · MOI · Đề xuất mới theo yêu cầu người dùng ("đối chiếu ảnh tổn thương"). APP người bệnh.docx chỉ có bước tải ảnh mới, chưa có cơ chế lưu/so sánh ảnh qua các lần; cần xác nhận hạ tầng lưu trữ ảnh theo thời gian.

- Gần đây bạn có nghi ngờ phản ứng với loại thức ăn nào không? Nếu có, ghi rõ tên và thời gian từ lúc tiếp xúc đến lúc khởi phát triệu chứng. · text · BACAP · Từ bảng "Hoàn cảnh xuất hiện bệnh và tiền sử dị ứng" (mục 3.1), Bệnh án mày đay cấp.

- Gần đây bạn có dùng loại thuốc nào mà nghi ngờ gây phản ứng không? Nếu có, ghi rõ tên thuốc và thời gian từ lúc dùng đến lúc khởi phát. · text · BACAP · Từ bảng 3.1, Bệnh án mày đay cấp.

- Gần đây bạn có bị côn trùng đốt/chích không? Nếu có, ghi rõ loại và thời gian từ lúc bị đốt đến lúc khởi phát. · text · BACAP · Từ bảng 3.1, Bệnh án mày đay cấp.

- Bạn có nghi ngờ yếu tố nào khác (mỹ phẩm, hoá chất, phấn hoa,...) liên quan đến đợt này không? · text · BACAP · Từ bảng 3.1, Bệnh án mày đay cấp.

- Với (các) yếu tố bạn vừa nêu ở trên, bạn đã từng bị phản ứng tương tự trước đây chưa? · single_choice (Có / Không / Không rõ) · BACAP · Từ bảng 3.1, Bệnh án mày đay cấp.

- Bạn có tiền sử phản vệ hoặc dị ứng với bất kỳ tác nhân nào trước đây không? Nếu có, ghi rõ là phản vệ hay dị ứng và với tác nhân gì. · single_choice (Không / Phản vệ (ghi rõ) / Dị ứng (ghi rõ)) · BACAP · Từ bảng 3.1, Bệnh án mày đay cấp - thông tin quan trọng để cảnh báo nguy cơ tái phát phản vệ.

- Bạn có đang mắc (hoặc từng được chẩn đoán) bệnh nào sau đây không? Hen phế quản / Bệnh phổi tắc nghẽn mạn tính / Viêm mũi dị ứng / Bệnh tim mạch / Tiền sử ngất-choáng tái diễn / Rối loạn tế bào mast / Viêm da cơ địa / Không có. · multi_choice · BACAP · Tổng hợp từ cột "Tiền sử/bệnh nền liên quan" trong các bảng Da/Hô hấp/Tuần hoàn, Bệnh án mày đay cấp - dùng làm yếu tố nguy cơ đánh giá mức độ nguy hiểm.

- [Hệ thống tự động đánh giá] Nếu có tiền sử phản vệ, hoặc bệnh nền tim mạch/hô hấp nặng, hoặc triệu chứng lan rộng nhanh -> hiển thị cảnh báo "CÁC DẤU HIỆU CỦA BẠN CÓ YẾU TỐ NGUY CƠ CAO - NÊN ĐẾN CƠ SỞ Y TẾ / NHẬP VIỆN ĐỂ ĐƯỢC ĐÁNH GIÁ NGAY". · system_output · Auto · Logic cảnh báo cần bác sĩ/nhóm thiết kế xác nhận ngưỡng cụ thể (ví dụ: số lượng yếu tố nguy cơ, mức độ triệu chứng).

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | nhánh A/B. Hiện giá trị server đã xác nhận. |
| Empty | Hiện form trống với focus ở trường đầu. |
| Error | Chọn các dấu hiệu hoặc xác nhận không có dấu hiệu. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Bộ câu hỏi bước 0 đóng gói local, không phụ thuộc token. Không ghi PII trong phiên ẩn danh. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### [MISSING] POST `/api/v1/screenings/red-flags`

Hợp đồng mock đề xuất. Body `{ma_phien_ung_dung: string, phien_ban_bo_cau_hoi: string, co_kho_tho_kho_khe_nghen_hong: boolean, co_chong_mat_tuc_nguc_sap_ngat: boolean, co_sung_moi_luoi_co_hong: boolean, co_dau_bung_non_lien_tuc: boolean}`. Kiểu data `{ma_luot_sang_loc: integer, co_nguy_co_phan_ve: boolean}`. 

```json
{
  "body": {
    "ma_phien_ung_dung": "cb5da6bc-707c-4f58-9f74-b63ccae6e113",
    "phien_ban_bo_cau_hoi": "APP_GD1_V1",
    "co_kho_tho_kho_khe_nghen_hong": false,
    "co_chong_mat_tuc_nguc_sap_ngat": false,
    "co_sung_moi_luoi_co_hong": false,
    "co_dau_bung_non_lien_tuc": false
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "ma_luot_sang_loc": 1,
      "co_nguy_co_phan_ve": false
    }
  }
}
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["patient-triage"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Chọn các dấu hiệu hoặc xác nhận không có dấu hiệu."
  },
  "401": {
    "code": "3002",
    "message": "Phiên hết hạn"
  },
  "403": {
    "code": "3106",
    "message": "Không có quyền"
  },
  "404": {
    "code": "2006",
    "message": "Không tìm thấy tài nguyên"
  },
  "500": {
    "code": "9999",
    "message": "Lỗi hệ thống nội bộ"
  }
}
```


## 5. Offline & Local Storage Behavior

Bộ câu hỏi bước 0 đóng gói local, không phụ thuộc token. Không ghi PII trong phiên ẩn danh. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Một cờ dương tính phải hiện cảnh báo ngay cả lúc mất mạng. Đúng sáu tuần vào nhánh mạn. Nội dung bước 3 theo phiên bản được duyệt. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Khách → bệnh nhân, hoàn tất đường đi “Sàng lọc công khai → cảnh báo và dừng hoặc định danh → thời gian bệnh → yếu tố nguy cơ → nhánh A/B”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Bốn cờ sàng lọc phải có giá trị; chỉ phân nhánh khi biết thời gian” → thấy “Chọn các dấu hiệu hoặc xác nhận không có dấu hiệu.” và không phát mutation.
- [ ] Một cờ dương tính phải hiện cảnh báo ngay cả lúc mất mạng. Đúng sáu tuần vào nhánh mạn. Nội dung bước 3 theo phiên bản được duyệt.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Từng cờ đỏ độc lập dẫn tới cảnh báo, dừng trước định danh. Hủy hộp thoại gọi phải giữ màn cảnh báo.
- [ ] Tắt mạng trước cold start. Hoàn tất bước 0 dưới 30 giây; với cả bốn cờ âm tính mới chuyển sang định danh.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
