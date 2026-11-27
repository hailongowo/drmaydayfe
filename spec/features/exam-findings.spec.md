# F11 · Phiên · exam-findings

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F08.

BA bác sĩ §2.1–2.3, XLSX 66–67 trong [danh mục nguồn](../00-overview.md). Controller liên quan: ExamFindingsController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

Biểu hiện cấp theo cơ quan, biểu hiện mạn theo sẩn phù/phù mạch và điều kiện mở trường phụ.

Phiên → Khám thực thể → form CAP theo cơ quan hoặc MAN theo sẩn/phù → lưu.

Đổi phiên phải đổi subtype trước khi hiển thị form. Xử lý 403 do lệch role ở BE.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Số lần nôn ≥0; vị trí phù khác cần ghi rõ khi được chọn | Kiểm tra trường phụ của biểu hiện đang chọn. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 30 | hien_tai_co_san_phu | Hiện tại có sẩn phù | Một lựa chọn | Có; Không | App bệnh nhân (BS sửa được) |
| 31 | anh_san_phu | Ảnh sẩn phù (Có/Không) | Tệp/Ảnh | — | App bệnh nhân (BS sửa được) |
| 32 | hoan_canh_xuat_hien_san_phu | 1. Hoàn cảnh xuất hiện sẩn phù | Một lựa chọn | Một cách ngẫu nhiên; Khi có yếu tố kích thích: gãi/chà xát/lau khô người bằng khăn tắm; Khi có yếu tố kích thích: ngâm/tắm nước nóng, tập thể dục, ăn đồ cay nóng, xúc động; Khi có yếu tố kích thích: mang vật nặng, đi bộ/ngồi lâu, tì đè, mặc đồ chật; Khi có yếu tố kích thích: tiếp xúc vật cụ thể (ghi rõ); Khi có yếu tố kích thích: không khí/đồ vật/đồ uống/nước lạnh; Khi có yếu tố kích thích: không khí/đồ vật/đồ uống/nước nóng; Khi có yếu tố kích thích: liên quan đến rung; Khi có yếu tố kích thích: phơi nhiễm ánh sáng; Khi có yếu tố kích thích: phơi nhiễm nước bất kỳ nhiệt độ; Khi có yếu tố kích thích: khác (ghi rõ); Cả hai: ngẫu nhiên và khi có yếu tố kích thích | App bệnh nhân (BS sửa được) |
| 33 | uu_the_san_phu_va_phu_mach | Nếu chọn "cả hai", trường hợp nào chiếm ưu thế hơn? | Nhiều lựa chọn | Một cách ngẫu nhiên (kèm số tuần); Khi có yếu tố kích thích (kèm số tuần); Hai trường hợp tương đương; Không rõ | App bệnh nhân (BS sửa được) |
| 34 | dac_diem_san_phu_khong_dung_thuoc | 2A. Đặc điểm tổn thương khi KHÔNG dùng thuốc | Bảng lặp | Cột: Dạng tổn thương (Hình vòng/đứt đoạn/bản đồ/tròn/chấm/halo/dải/Khác-ghi rõ) / Kích thước (≤5mm / >5mm) / Thời gian tồn tại (1=<1h…6=Không rõ) / Thời điểm xuất hiện (1=Sáng…6=Không cố định) (nhiều dòng, 1 dòng / dạng tổn thương được chọn) | App bệnh nhân (BS sửa được) |
| 35 | dac_diem_san_phu_co_dung_thuoc | 2B. Đặc điểm tổn thương khi CÓ dùng thuốc | Bảng lặp | Cột: Dạng tổn thương (như trên) / Kích thước / Thời gian tồn tại / Thời điểm xuất hiện (nhiều dòng) | App bệnh nhân (BS sửa được) |
| 36 | vi_tri_san_phu | 3. Vị trí sẩn phù | Một lựa chọn | Khắp cơ thể/bất kỳ vị trí nào; Vị trí đặc biệt (ghi rõ); Không rõ | App bệnh nhân (BS sửa được) |
| 37 | yeu_to_lam_nang_sa_phu | 4. Yếu tố làm nặng sẩn phù | Một lựa chọn | Không có; Stress; Chu kỳ kinh nguyệt; Nhiễm trùng; NSAIDs; Thức ăn (ghi rõ); Thuốc khác (ghi rõ); Khác (ghi rõ) | App bệnh nhân (BS sửa được) |
| 39 | trong_dot_co_phu_mach | Trong đợt bệnh này có phù mạch | Một lựa chọn | Có; Không | App bệnh nhân (BS sửa được) |
| 40 | hien_tai_co_phu_mach | Hiện tại có phù mạch | Một lựa chọn | Có; Không | App bệnh nhân (BS sửa được) |
| 41 | anh_phu_mach | Ảnh phù mạch (Có/Không) | Tệp/Ảnh | — | App bệnh nhân (BS sửa được) |
| 42 | hoan_canh_xuat_hien_phu_mach | 1. Hoàn cảnh xuất hiện phù mạch | Một lựa chọn | Một cách ngẫu nhiên; Sau khi có yếu tố kích thích: áp lực/tì đè (đi bộ/đứng/ngồi lâu, bê vật nặng, quần áo chật); Sau khi có yếu tố kích thích: sau ngủ dậy; Sau khi có yếu tố kích thích: lạnh (không khí/đồ vật/đồ uống/nước lạnh); Sau khi có yếu tố kích thích: khác (ghi rõ); Sau khi dùng thuốc: NSAIDs; Sau khi dùng thuốc: thuốc ức chế men chuyển; Sau khi dùng thuốc: Opioids; Sau khi dùng thuốc: khác (ghi rõ) | App bệnh nhân (BS sửa được) |
| 43 | vi_tri_phu_mach | 2. Vị trí phù mạch + bên phù mạch | Nhiều lựa chọn | Mi mắt; Lưỡi; Môi; Các phần khác của mặt; Thanh quản; Bàn tay; Bàn chân; Sinh dục; Vị trí khác (ghi rõ); Một bên; Hai bên | App bệnh nhân (BS sửa được) |
| 44 | tan_suat_va_muc_do_nang_phu_mach | 3. Tần suất và mức độ nặng (số lần phù mạch đợt này + số lần phải đến viện) | Số | — | App bệnh nhân (BS sửa được) |
| 45 | thoi_gian_ton_tai_phu_mach | 4. Thời gian tồn tại trung bình (bảng: Không dùng thuốc / Dùng thuốc) | Bảng lặp | Cột: <1 giờ / 1-6 giờ / 6-12 giờ / 12-24 giờ / 24-48 giờ / 48-72 giờ / >72 giờ / Khác (2 dòng cố định: "Không dùng thuốc" và "Dùng thuốc" — mỗi dòng chọn 1 khoảng thời gian tương ứng) | App bệnh nhân (BS sửa được) |
| 46 | moi_lien_quan_san_phu_va_phu_mach | 5. Mối liên quan sẩn phù - phù mạch (triệu chứng nào trước + khoảng cách xuất hiện sau) | Nhiều lựa chọn | Sẩn phù; Phù mạch; Đồng thời sẩn phù và phù mạch; Trong vòng 3 tháng; 4-12 tháng; Sau 1 năm; Không rõ | App bệnh nhân (BS sửa được) |
| 47 | phu_mach_1_tuan_gan_day | 6. Trong 1 tuần gần đây có phù mạch | Một lựa chọn | Có; Không | App bệnh nhân (BS sửa được) |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | lưu. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra trường phụ của biểu hiện đang chọn. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Nháp theo exam_id và CAP/MAN. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDICAL_RECORDS_UPSERT_ACUTE_EXAM_FINDINGS · [MISMATCH]

PUT `/api/v1/acute-exam-findings` · Excel dòng 66. Quyền Excel là bác sĩ/admin; controller dùng DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `UpsertAcuteExamFindingsRequest` → `AcuteExamFindingsResponse`, 200 · DOCTOR,ADMIN · [ExamFindingsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/ExamFindingsController.java).

```json
{
  "body": {
    "exam_id": "83",
    "co_san_phu": false
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "exam_id": "83",
      "loai_benh_an": "CAP",
      "co_san_phu": false
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found / 409 Conflict
- 1000: OK
- 2001: Missing required parameter (exam_id)
- 2003: Invalid parameter value (so_lan_non < 0)
- 5008: Exam not found
- 4008: Record/Exam type mismatch (phiên khám không phải loại CAP)
```

### MEDICAL_RECORDS_UPSERT_CHRONIC_EXAM_FINDINGS · [MISMATCH]

PUT `/api/v1/chronic-exam-findings` · Excel dòng 67. Quyền Excel là bác sĩ/admin; controller dùng DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `UpsertChronicExamFindingsRequest` → `ChronicExamFindingsResponse`, 200 · DOCTOR,ADMIN · [ExamFindingsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/ExamFindingsController.java).

```json
{
  "body": {
    "exam_id": "82",
    "hien_tai_co_san_phu": false
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "exam_id": "82",
      "loai_benh_an": "MAN",
      "hien_tai_co_san_phu": false
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found / 409 Conflict
- 1000: OK
- 2001: Missing required parameter (exam_id)
- 2003: Invalid parameter value (diem_aas7 ngoài khoảng 0..105; phu_vi_tri_khac=true thiếu ghi_ro)
- 5008: Exam not found
- 4008: Record/Exam type mismatch (phiên khám không phải loại MAN)
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [AcuteExamFindingsResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/AcuteExamFindingsResponse.java) | `exam_id: string`, `loai_benh_an: string`, `co_san_phu: boolean`, `co_anh_san_phu: boolean`, `trieu_chung_da_niem_mac: boolean`, `trieu_chung_da_ghi_ro: string`, `trieu_chung_ho_hap: boolean`, `trieu_chung_ho_hap_ghi_ro: string`, `trieu_chung_tuan_hoan: boolean`, `trieu_chung_tuan_hoan_ghi_ro: string`, `trieu_chung_tieu_hoa: boolean`, `trieu_chung_tieu_hoa_ghi_ro: string`, `so_lan_non: int`, `trieu_chung_khac: string` |
| [ChronicExamFindingsResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/ChronicExamFindingsResponse.java) | `exam_id: string`, `loai_benh_an: string`, `hien_tai_co_san_phu: boolean`, `co_anh_san_phu: boolean`, `uu_the_ngau_nhien: boolean`, `thoi_gian_ton_tai_san_phu: string`, `trong_dot_co_phu_mach: boolean`, `hien_tai_co_phu_mach: boolean`, `co_anh_phu_mach: boolean`, `phu_vi_tri_mat: boolean`, `phu_vi_tri_moi: boolean`, `phu_vi_tri_luoi: boolean`, `phu_vi_tri_thanh_quan: boolean`, `phu_vi_tri_ban_tay_chan: boolean`, `phu_vi_tri_bo_phan_sinh_duc: boolean`, `phu_vi_tri_khac: boolean`, `phu_vi_tri_khac_ghi_ro: string`, `thoi_gian_ton_tai_phu_mach: string`, `diem_aas7: int`, `chan_doan_tai_kham: string` |
| [UpsertAcuteExamFindingsRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/UpsertAcuteExamFindingsRequest.java) | `exam_id: string`, `co_san_phu: boolean`, `co_anh_san_phu: boolean`, `trieu_chung_da_niem_mac: boolean`, `trieu_chung_da_ghi_ro: string`, `trieu_chung_ho_hap: boolean`, `trieu_chung_ho_hap_ghi_ro: string`, `trieu_chung_tuan_hoan: boolean`, `trieu_chung_tuan_hoan_ghi_ro: string`, `trieu_chung_tieu_hoa: boolean`, `trieu_chung_tieu_hoa_ghi_ro: string`, `so_lan_non: int`, `trieu_chung_khac: string` |
| [UpsertChronicExamFindingsRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/UpsertChronicExamFindingsRequest.java) | `exam_id: string`, `hien_tai_co_san_phu: boolean`, `co_anh_san_phu: boolean`, `uu_the_ngau_nhien: boolean`, `thoi_gian_ton_tai_san_phu: string`, `trong_dot_co_phu_mach: boolean`, `hien_tai_co_phu_mach: boolean`, `co_anh_phu_mach: boolean`, `phu_vi_tri_mat: boolean`, `phu_vi_tri_moi: boolean`, `phu_vi_tri_luoi: boolean`, `phu_vi_tri_thanh_quan: boolean`, `phu_vi_tri_ban_tay_chan: boolean`, `phu_vi_tri_bo_phan_sinh_duc: boolean`, `phu_vi_tri_khac: boolean`, `phu_vi_tri_khac_ghi_ro: string`, `thoi_gian_ton_tai_phu_mach: string`, `diem_aas7: int`, `chan_doan_tai_kham: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["exam-findings"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra trường phụ của biểu hiện đang chọn."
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

Nháp theo exam_id và CAP/MAN. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Đổi phiên phải đổi subtype trước khi hiển thị form. Xử lý 403 do lệch role ở BE. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, hoàn tất đường đi “Phiên → Khám thực thể → form CAP theo cơ quan hoặc MAN theo sẩn/phù → lưu”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Số lần nôn ≥0; vị trí phù khác cần ghi rõ khi được chọn” → thấy “Kiểm tra trường phụ của biểu hiện đang chọn.” và không phát mutation.
- [ ] Đổi phiên phải đổi subtype trước khi hiển thị form. Xử lý 403 do lệch role ở BE.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Chọn phù vị trí khác ở phiên MAN phải mở ô mô tả; bỏ chọn làm sạch dữ liệu con.
- [ ] Mở bằng bac_si từ login thật, ghi nhận 403 ở BE hiện tại; dùng fixture hợp quyền để xác minh luồng UI độc lập.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
