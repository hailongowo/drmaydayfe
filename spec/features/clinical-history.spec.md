# F09 · Bệnh sử · clinical-history

## 1. Metadata & Traceability

**Vai trò:** Bệnh nhân khai, bác sĩ duyệt. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F07.

BA bác sĩ §3.1–3.4, XLSX 58–61 trong [danh mục nguồn](../00-overview.md). Controller liên quan: MedicalRecordController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

Tiền sử cá nhân/gia đình, hoàn cảnh dị ứng, nhiễm trùng, đợt trước, bảng thuốc đã dùng và quyền sửa dữ liệu điền trước.

Bệnh sử → đợt trước → thuốc đã dùng → tiền sử bản thân/gia đình → xem lại.

Chuyển từ Có sang Không phải xóa mô tả điều kiện trước khi gửi. Nhiễm trùng CAP và đợt trước MAN dùng đúng subtype.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Mô tả theo cờ cha, số đợt không âm; giữ khác biệt Không và Không rõ | Bổ sung mô tả hoặc sửa số đợt. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 103 | tung_co_dot_tuong_tu | Trước đợt bệnh hiện tại đã từng có đợt mày đay/phù mạch tương tự | Một lựa chọn | Có; Không; Không rõ | App bệnh nhân (BS sửa được) |
| 104 | tuoi_khoi_phat | — tuổi khởi phát (nếu có) | Số | — | App bệnh nhân (BS sửa được) |
| 105 | so_dot_truoc | — số đợt trước | Số | — | App bệnh nhân (BS sửa được) |
| 106 | kieu_dien_bien | — kiểu diễn tiến | Một lựa chọn | Liên tục, hầu như không có giai đoạn hết triệu chứng; Từng đợt, giữa các đợt hết hoàn toàn; Không rõ | App bệnh nhân (BS sửa được) |
| 107 | bieu_hien_dot_truoc | — biểu hiện | Nhiều lựa chọn | Sẩn phù; Phù mạch; Sẩn phù + phù mạch | App bệnh nhân (BS sửa được) |
| 108 | da_tung_nhap_vien | Đã từng phải khám cấp cứu hoặc nhập viện vì mày đay/phù mạch | Một lựa chọn | Có; Không; Không rõ | App bệnh nhân (BS sửa được) |
| 109 | so_lan_nhap_vien | — nếu có, số lần | Số | — | App bệnh nhân (BS sửa được) |
| 110 | thoi_gian_tu_dot_gan_nhat | — thời gian từ đợt gần nhất đến đợt hiện tại | Văn bản | — | App bệnh nhân (BS sửa được) |
| 111 | dien_bien_cac_dot_truoc | — diễn biến các đợt trước (mô tả) | Văn bản dài | — | App bệnh nhân (BS sửa được) |
| 112 | da_dieu_tri_truoc_kham | Đã điều trị mày đay/phù mạch trước lần khám này | Một lựa chọn | Có; Không; Không rõ | — |
| 113 | dieu_tri_truoc_do | Bảng thuốc đã dùng trước khám (bảng lặp) | Bảng lặp | Cột: Tên thuốc / Liều dùng / Thời gian dùng / Tuân thủ (Đều/Không đều/Không rõ) / Đáp ứng điều trị (Hoàn toàn/Một phần/Không đáp ứng/Không rõ) (nhiều dòng, mặc định 3 dòng, có "+ Thêm dòng") | — |
| 114 | tien_su_co_dia | Tiền sử bản thân mắc bệnh lý cơ địa | Một lựa chọn | Có (ghi rõ); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 115 | tien_su_co_dia_ghi_ro | — ghi rõ (gợi ý: Viêm da cơ địa / Hen / Viêm mũi dị ứng / Khác) | Văn bản | — | App bệnh nhân (BS sửa được) |
| 116 | tien_su_tuyen_giap | Tiền sử bệnh lý tuyến giáp | Một lựa chọn | Có (ghi rõ tên); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 117 | tien_su_tuyen_giap_ghi_ro | — ghi rõ tên | Văn bản | — | App bệnh nhân (BS sửa được) |
| 118 | tien_su_tu_mien | Tiền sử bệnh tự miễn | Một lựa chọn | Có (ghi rõ tên); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 119 | tien_su_tu_mien_ghi_ro | — ghi rõ tên | Văn bản | — | App bệnh nhân (BS sửa được) |
| 120 | tien_su_di_ung | Tiền sử dị ứng | Một lựa chọn | Có (ghi rõ); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 121 | tien_su_di_ung_ghi_ro | — ghi rõ, tách theo: ☐ Thuốc (ghi rõ) / ☐ Thức ăn (ghi rõ) / ☐ Dị nguyên khác (ghi rõ) | Văn bản | — | App bệnh nhân (BS sửa được) |
| 122 | tien_su_phan_ve | Tiền sử phản vệ | Một lựa chọn | Có (ghi rõ tên); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 123 | tien_su_phan_ve_ghi_ro | — ghi rõ tên | Văn bản | — | App bệnh nhân (BS sửa được) |
| 124 | tien_su_viem_nhiem_man | Tiền sử viêm nhiễm mạn tính | Một lựa chọn | Có (ghi rõ); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 125 | tien_su_viem_nhiem_man_ghi_ro | — ghi rõ | Văn bản | — | App bệnh nhân (BS sửa được) |
| 126 | tien_su_benh_khac | Tiền sử bệnh lý khác | Một lựa chọn | Có (ghi rõ tên); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 127 | tien_su_benh_khac_ghi_ro | — ghi rõ tên | Văn bản | — | App bệnh nhân (BS sửa được) |
| 128 | tien_su_gia_dinh | Gia đình có người mắc các bệnh lý liên quan | Một lựa chọn | Có (ghi rõ: thành viên – bệnh lý – diễn biến bệnh); Không; Không rõ | App bệnh nhân (BS sửa được) |
| 129 | tien_su_gia_dinh_ghi_ro | — ghi rõ: thành viên – bệnh lý – diễn biến bệnh | Văn bản dài | — | App bệnh nhân (BS sửa được) |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | xem lại. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Bổ sung mô tả hoặc sửa số đợt. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache từng nhóm theo hồ sơ, không ghi đè nhóm khác khi cập nhật. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDICAL_RECORDS_UPSERT_SELF_HISTORY · [MISMATCH]

PUT `/api/v1/medical-records/{record_id}/self-history` · Excel dòng 58. Đưa record_id từ body vào path. Cơ địa/dị ứng dùng CO, KHONG, KHONG_RO và cờ thành phần; Excel mô tả boolean + ghi rõ. Không gộp KHONG_RO với false. Upsert phân biệt 200/201.

Wire: [MISMATCH] `PUT /medical-records/{record_id}/self-history` · `UpsertSelfHistoryRequest` → `SelfHistoryResponse`, 200/201 · ADMIN,BAC_SI · [MedicalRecordController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/MedicalRecordController.java).

```json
{
  "body": {
    "tien_su_co_dia": "KHONG"
  },
  "path": {
    "record_id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": 61,
      "ma_tien_su_ban_than": 1,
      "tien_su_co_dia": "KHONG"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Missing required parameter
- 2003: Invalid parameter value (vi phạm ràng buộc flag true nhưng thiếu ghi_ro hoặc ngược lại)
- 4001: Medical record not found
```

### MEDICAL_RECORDS_UPSERT_ALLERGY_CONTEXT · [MISSING]

PUT `/api/v1/allergy-context` · Excel dòng 59. Upsert theo record_id. Mock giữ riêng thời gian phơi nhiễm, nhóm thức ăn, thuốc và tiền sử dị ứng; bắt buộc ghi rõ theo lựa chọn cha. Schema J59/K59, lỗi M59.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
- Content-Type: application/json [O]

Body:
- record_id: string [O] (= ma_ho_so)
- thuc_an_nghi_ngo: string [X]
- thuc_an_thoi_gian: numeric ≥0 (phút/giờ) [X]
- thuc_an_tung_bi: boolean [X]
- thuc_an_loai_tien_su: string [X] ('Khong' | 'Phan ve' | 'Di ung')
- thuc_an_tien_su_ghi_ro: string [X] (bắt buộc khi thuc_an_tung_bi=true)
- thuoc_nghi_ngo: string [X]
- thuoc_thoi_gian: numeric ≥0 [X]
- thuoc_tung_bi: boolean [X]
- thuoc_loai_tien_su: string [X] ('Khong' | 'Phan ve' | 'Di ung')
- thuoc_tien_su_ghi_ro: string [X] (bắt buộc khi thuoc_tung_bi=true)
- con_trung_nghi_ngo: string [X]
- con_trung_thoi_gian: numeric ≥0 [X]
- con_trung_tung_bi: boolean [X]
- con_trung_loai_tien_su: string [X] ('Khong' | 'Phan ve' | 'Di ung')
- con_trung_tien_su_ghi_ro: string [X] (bắt buộc khi con_trung_tung_bi=true)
- khac_nghi_ngo: string [X]
- khac_thoi_gian: numeric ≥0 [X]
- khac_tung_bi: boolean [X]
- khac_loai_tien_su: string [X] ('Khong' | 'Phan ve' | 'Di ung')
- khac_tien_su_ghi_ro: string [X] (bắt buộc khi khac_tung_bi=true)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: record_id, ma_hoan_canh_khoi_phat, thuc_an_nghi_ngo, thuc_an_thoi_gian, thuc_an_tung_bi, thuc_an_loai_tien_su, thuc_an_tien_su_ghi_ro, thuoc_nghi_ngo, thuoc_thoi_gian, thuoc_tung_bi, thuoc_loai_tien_su, thuoc_tien_su_ghi_ro, con_trung_nghi_ngo, con_trung_thoi_gian, con_trung_tung_bi, con_trung_loai_tien_su, con_trung_tien_su_ghi_ro, khac_nghi_ngo, khac_thoi_gian, khac_tung_bi, khac_loai_tien_su, khac_tien_su_ghi_ro
```

```json
{
  "body": {
    "record_id": "61",
    "thuc_an_nghi_ngo": "Ghi nhận QA"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": "61",
      "ma_hoan_canh_khoi_phat": "1",
      "thuc_an_nghi_ngo": "Ghi nhận QA",
      "thuc_an_thoi_gian": null,
      "thuc_an_tung_bi": null,
      "thuc_an_loai_tien_su": null,
      "thuc_an_tien_su_ghi_ro": null,
      "thuoc_nghi_ngo": null,
      "thuoc_thoi_gian": null,
      "thuoc_tung_bi": null,
      "thuoc_loai_tien_su": null,
      "thuoc_tien_su_ghi_ro": null,
      "con_trung_nghi_ngo": null,
      "con_trung_thoi_gian": null,
      "con_trung_tung_bi": null,
      "con_trung_loai_tien_su": null,
      "con_trung_tien_su_ghi_ro": null,
      "khac_nghi_ngo": null,
      "khac_thoi_gian": null,
      "khac_tung_bi": null,
      "khac_loai_tien_su": null,
      "khac_tien_su_ghi_ro": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Missing required parameter
- 2003: Invalid parameter value (thời gian âm; tung_bi=true nhưng thiếu tien_su_ghi_ro)
- 4001: Medical record not found
```

### MEDICAL_RECORDS_UPSERT_PREVIOUS_EPISODES · [MISSING]

PUT `/api/v1/previous-episodes` · Excel dòng 60. Đợt bệnh trước thuộc MAN. Thử record_id của CAP → 4008; giữ bảng thuốc trước khám và số lần không âm. Schema J60/K60, lỗi M60.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
- Content-Type: application/json [O]

Body:
- record_id: string [O] (= ma_ho_so, yêu cầu loai_benh_an='MAN')
- tung_co_dot_tuong_tu: boolean [X]
- tuoi_khoi_phat: int ≥0 [X]
- so_dot_truoc: int ≥0 [X]
- kieu_dien_bien: string [X] ('Lien tuc, hau nhu khong co giai doan het trieu chung' | 'Tung dot, giua cac dot het hoan toan' | 'Khong ro')
- bieu_hien_dot_truoc: string [X] ('San phu' | 'Phu mach' | 'San phu + phu mach' | 'Khac')
- da_tung_nhap_vien: boolean [X]
- so_lan_nhap_vien: int ≥0 [X]
- thoi_gian_tu_dot_gan_nhat: numeric ≥0 (tháng/năm) [X]
- dien_bien_cac_dot_truoc: string [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: record_id, ma_tien_su, tung_co_dot_tuong_tu, tuoi_khoi_phat, so_dot_truoc, kieu_dien_bien, bieu_hien_dot_truoc, da_tung_nhap_vien, so_lan_nhap_vien, thoi_gian_tu_dot_gan_nhat, dien_bien_cac_dot_truoc
```

```json
{
  "body": {
    "record_id": "61",
    "so_dot_truoc": 1
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": "61",
      "ma_tien_su": "1",
      "so_dot_truoc": 1,
      "tung_co_dot_tuong_tu": null,
      "tuoi_khoi_phat": null,
      "kieu_dien_bien": null,
      "bieu_hien_dot_truoc": null,
      "da_tung_nhap_vien": null,
      "so_lan_nhap_vien": null,
      "thoi_gian_tu_dot_gan_nhat": null,
      "dien_bien_cac_dot_truoc": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found / 409 Conflict
- 1000: OK
- 2001: Missing required parameter
- 2003: Invalid parameter value (tuổi âm, số đợt âm, số lần nhập viện âm)
- 4001: Medical record not found
- 4008: Record type mismatch (hồ sơ không phải MẠN TÍNH - MAN)
```

### MEDICAL_RECORDS_UPSERT_INFECTION_STATUS · [MISSING]

PUT `/api/v1/infection-status` · Excel dòng 61. Tình trạng nhiễm trùng thuộc CAP. Giữ từng cờ theo hệ cơ quan cùng thời gian/khoảng cách; từ chối hồ sơ MAN. Schema J61/K61, lỗi M61.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
- Content-Type: application/json [O]

Body:
- record_id: string [O] (= ma_ho_so, yêu cầu loai_benh_an='CAP')
- ho_hap_ho / ho_hap_dau_hong / ho_hap_hat_hoi / ho_hap_so_mui: boolean [X]
- ho_hap_thoi_gian: numeric ≥0 (ngày) [X]
- ho_hap_khoang_cach: numeric ≥0 (ngày) [X]
- tiet_nieu_tieu_rat / tiet_nieu_tieu_buot: boolean [X]
- tiet_nieu_thoi_gian: numeric ≥0 [X]
- tiet_nieu_khoang_cach: numeric ≥0 [X]
- da_mun / da_nhot: boolean [X]
- da_thoi_gian: numeric ≥0 [X]
- da_khoang_cach: numeric ≥0 [X]
- khac_ghi_ro: string [X] (bắt buộc không rỗng nếu truyền)
- khac_thoi_gian: numeric ≥0 [X]
- khac_khoang_cach: numeric ≥0 [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: record_id, ma_tinh_trang_nhiem_trung, ho_hap_ho, ho_hap_dau_hong, ho_hap_hat_hoi, ho_hap_so_mui, ho_hap_thoi_gian, ho_hap_khoang_cach, tiet_nieu_tieu_rat, tiet_nieu_tieu_buot, tiet_nieu_thoi_gian, tiet_nieu_khoang_cach, da_mun, da_nhot, da_thoi_gian, da_khoang_cach, khac_ghi_ro, khac_thoi_gian, khac_khoang_cach
```

```json
{
  "body": {
    "record_id": "61",
    "ho_hap_thoi_gian": 1
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": "61",
      "ma_tinh_trang_nhiem_trung": "1",
      "ho_hap_thoi_gian": 1,
      "ho_hap_ho": null,
      "ho_hap_dau_hong": null,
      "ho_hap_hat_hoi": null,
      "ho_hap_so_mui": null,
      "ho_hap_khoang_cach": null,
      "tiet_nieu_tieu_rat": null,
      "tiet_nieu_tieu_buot": null,
      "tiet_nieu_thoi_gian": null,
      "tiet_nieu_khoang_cach": null,
      "da_mun": null,
      "da_nhot": null,
      "da_thoi_gian": null,
      "da_khoang_cach": null,
      "khac_ghi_ro": null,
      "khac_thoi_gian": null,
      "khac_khoang_cach": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found / 409 Conflict
- 1000: OK
- 2001: Missing required parameter
- 2003: Invalid parameter value (thời gian/khoảng cách âm; khac_ghi_ro rỗng)
- 4001: Medical record not found
- 4008: Record type mismatch (hồ sơ không phải CẤP TÍNH - CAP)
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [SelfHistoryResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/SelfHistoryResponse.java) | `record_id: int64`, `ma_tien_su_ban_than: int64`, `tien_su_co_dia: string`, `co_dia_viem_da_co_dia: boolean`, `co_dia_hen: boolean`, `co_dia_viem_mui_di_ung: boolean`, `co_dia_khac: boolean`, `co_dia_khac_ghi_ro: string`, `tien_su_tuyen_giap: boolean`, `tien_su_tuyen_giap_ghi_ro: string`, `tien_su_tu_mien: boolean`, `tien_su_tu_mien_ghi_ro: string`, `tien_su_di_ung: string`, `di_ung_thuoc: boolean`, `di_ung_thuoc_ghi_ro: string`, `di_ung_thuc_an: boolean`, `di_ung_thuc_an_ghi_ro: string`, `di_ung_di_nguyen_khac: boolean`, `di_ung_di_nguyen_khac_ghi_ro: string`, `tien_su_phan_ve: boolean`, `tien_su_phan_ve_ghi_ro: string`, `tien_su_viem_nhiem_man: boolean`, `tien_su_viem_nhiem_man_ghi_ro: string`, `tien_su_benh_khac: boolean`, `tien_su_benh_khac_ghi_ro: string` |
| [UpsertSelfHistoryRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/UpsertSelfHistoryRequest.java) | `tien_su_co_dia: string`, `co_dia_viem_da_co_dia: boolean`, `co_dia_hen: boolean`, `co_dia_viem_mui_di_ung: boolean`, `co_dia_khac: boolean`, `co_dia_khac_ghi_ro: string`, `tien_su_tuyen_giap: boolean`, `tien_su_tuyen_giap_ghi_ro: string`, `tien_su_tu_mien: boolean`, `tien_su_tu_mien_ghi_ro: string`, `tien_su_di_ung: string`, `di_ung_thuoc: boolean`, `di_ung_thuoc_ghi_ro: string`, `di_ung_thuc_an: boolean`, `di_ung_thuc_an_ghi_ro: string`, `di_ung_di_nguyen_khac: boolean`, `di_ung_di_nguyen_khac_ghi_ro: string`, `tien_su_phan_ve: boolean`, `tien_su_phan_ve_ghi_ro: string`, `tien_su_viem_nhiem_man: boolean`, `tien_su_viem_nhiem_man_ghi_ro: string`, `tien_su_benh_khac: boolean`, `tien_su_benh_khac_ghi_ro: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["clinical-history"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Bổ sung mô tả hoặc sửa số đợt."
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

Cache từng nhóm theo hồ sơ, không ghi đè nhóm khác khi cập nhật. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Chuyển từ Có sang Không phải xóa mô tả điều kiện trước khi gửi. Nhiễm trùng CAP và đợt trước MAN dùng đúng subtype. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bệnh nhân khai, bác sĩ duyệt, hoàn tất đường đi “Bệnh sử → đợt trước → thuốc đã dùng → tiền sử bản thân/gia đình → xem lại”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Mô tả theo cờ cha, số đợt không âm; giữ khác biệt Không và Không rõ” → thấy “Bổ sung mô tả hoặc sửa số đợt.” và không phát mutation.
- [ ] Chuyển từ Có sang Không phải xóa mô tả điều kiện trước khi gửi. Nhiễm trùng CAP và đợt trước MAN dùng đúng subtype.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Chọn KHONG_RO ở tiền sử cơ địa, lưu và mở lại vẫn là Không rõ. Chọn Có và Khác phải nhập mô tả.
- [ ] Mở một hồ sơ MAN và một CAP liên tiếp, dữ liệu đợt trước và nhiễm trùng không trộn giữa hai hồ sơ.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
