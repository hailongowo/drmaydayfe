# F15 · Trang chủ · daily-scores

## 1. Metadata & Traceability

**Vai trò:** Bệnh nhân, bác sĩ theo dõi. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F07.

Luồng phụ lục A/B, 6.pdf, XLSX 75–83 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [6.pdf](<../../docs/6.pdf>).

## 2. Scope & User Flows

Điều kiện ghi điểm, chu kỳ 7 ngày, UAS và AAS theo ngày, lịch sử, trùng ngày và ngày thiếu.

Trang chủ → kiểm điều kiện → chu kỳ → ngày hiện tại → UAS/AAS → lịch sử.

Ngày thiếu là chưa ghi. Hai lần bấm gửi chỉ tạo một nhật ký. AAS chỉ dùng bảng câu hỏi được duyệt.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| HSS và ISS nguyên 0–3 mỗi mục, một lượt theo người/ngày, chu kỳ 7 ngày | Kiểm tra điểm và ngày đã ghi. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 48 | aas7_diem | Mức độ hoạt động bệnh - AAS7 (/105) | Số | — | Bác sĩ nhập |

**Câu hỏi theo Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx.** Giữ nhãn BAMAN_SL/MOI để phân biệt nội dung cần duyệt.

- Hôm nay, số lượng sẩn phù (nốt mẩn) bạn có là bao nhiêu? · single_choice (Không có (0đ) / Ít hơn 20 sẩn (1đ) / Từ 20-50 sẩn (2đ) / Hơn 50 sẩn hoặc hợp thành mảng lớn (3đ)) · BAMAN · Đã có sẵn trên app hiện tại (mục "Theo dõi UAS7"), tương ứng thành phần HSS7 (điểm sẩn phù).

- Hôm nay, mức độ ngứa của bạn như thế nào? · single_choice (Không ngứa (0đ) / Ngứa nhẹ, không khó chịu (1đ) / Ngứa nhiều, khó chịu nhưng không ảnh hưởng sinh hoạt/giấc ngủ (2đ) / Ngứa dữ dội, ảnh hưởng lớn (3đ)) · BAMAN · Đã có sẵn trên app hiện tại, tương ứng thành phần ISS7 (điểm ngứa). Tổng 2 điểm/ngày = điểm UAS ngày đó; cộng dồn 7 ngày = UAS7. Cần đối chiếu lại cách gọi tên/cách tính với bảng biến bác sĩ trước khi khoá.

- Trong 24 giờ qua, bạn có bị đợt sưng phù (phù mạch) nào không? · single_choice (Không / Có) · MOI · Đề xuất mới, cần bác sĩ xác nhận (xem cảnh báo ở trên).

- - Nếu có, đợt sưng phù đó xảy ra vào thời điểm nào trong ngày? · single_choice (Nửa đêm - 8 giờ sáng / 8 giờ sáng - 4 giờ chiều / 4 giờ chiều - nửa đêm) · MOI · Trường phụ. Đề xuất mới, cần bác sĩ xác nhận.

- Đợt sưng phù đó khiến bạn khó chịu về thể chất (đau, bỏng rát, ngứa) ở mức nào? · single_choice (Không khó chịu / Khó chịu nhẹ / Khó chịu vừa phải / Khó chịu nặng) · MOI · Đề xuất mới, cần bác sĩ xác nhận.

- Trong đợt sưng phù đó, bạn có thực hiện được các hoạt động hằng ngày bình thường không? · single_choice (Không hạn chế / Hạn chế nhẹ / Hạn chế nặng / Không thể hoạt động) · MOI · Đề xuất mới, cần bác sĩ xác nhận.

- Đợt sưng phù đó có ảnh hưởng xấu đến ngoại hình của bạn không? · single_choice (Không / Nhẹ / Trung bình / Nặng) · MOI · Đề xuất mới, cần bác sĩ xác nhận.

- Nhìn chung, bạn đánh giá mức độ nặng của đợt sưng phù này như thế nào? · single_choice (Không đáng kể / Nhẹ / Trung bình / Nặng) · MOI · Đề xuất mới, cần bác sĩ xác nhận.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | lịch sử. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra điểm và ngày đã ghi. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Lưu nháp theo ngày địa phương và chu kỳ, không tự gửi sang ngày mới. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### USA7_SCORE_GET_USA7SCORES_ELIGIBILITY · [MISSING]

GET `/api/v1/uas7-scores/eligibility` · Excel dòng 75. Lấy chủ từ JWT, trả is_eligible, chu kỳ/ngày hiện tại và trạng thái đã chấm. Fixture đủ điều kiện, chưa có hồ sơ và đã nộp. Schema J75/K75, lỗi M75.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: is_eligible (boolean), active_record_id (string|null), active_cycle_id (string|null), current_day_in_cycle (int|null), scored_today (boolean), today_score_id (string|null)
```

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "is_eligible": true,
      "active_record_id": "61",
      "active_cycle_id": "71",
      "current_day_in_cycle": 1,
      "scored_today": false,
      "today_score_id": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request
- 1000: OK
- 5004: Patient has no active medical record for UAS7
```

### USA7_SCORE_CREATE_USA7SCORES · [MISSING]

POST `/api/v1/uas7-scores` · Excel dòng 76. record_id, hss_score và iss_score (mỗi số 0–3); ngày mặc định theo nghiệp vụ. Mock chặn trùng ngày 409/5002. Schema J76/K76, lỗi M76.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- record_id: string [O] (= ma_ho_so_man)
- hss_score: int 0-3 [O]
- iss_score: int 0-3 [O]
- date: string YYYY-MM-DD [X] (mặc định hôm nay)
- trang_thai_dung_thuoc: string [X]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: uas7_id, record_id, cycle_id, hss_score, iss_score, total_score (0-6), ngay_cham_diem, ngay_thu_may_trong_chu_ky (1-7), trang_thai_ngay, trang_thai_dung_thuoc, created_at
```

```json
{
  "body": {
    "record_id": "61",
    "hss_score": 1,
    "iss_score": 2,
    "date": "2026-11-25"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "uas7_id": "1",
      "record_id": "61",
      "cycle_id": "71",
      "hss_score": 1,
      "iss_score": 2,
      "total_score": 3,
      "ngay_cham_diem": "2026-11-25",
      "ngay_thu_may_trong_chu_ky": 1,
      "trang_thai_ngay": "HOP_LE",
      "created_at": "2026-11-25T02:00:00Z",
      "trang_thai_dung_thuoc": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter
- 2003: Invalid parameter value
- 5002: UAS7 score record already exists for today
- 5003: ISS7 or HSS7 score out of range (0-3)
- 5004: Patient has no active medical record for UAS7
```

### USA7_SCORE_GET_USA7SCORES_PATIENT · [MISSING]

GET `/api/v1/uas7-scores/patient/{patient_id}` · Excel dòng 77. Lọc patient_id, from_date, to_date, cycle_id. Sắp ngày giảm dần và giữ khoảng ngày khuyết. Schema J77/K77, lỗi M77.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- patient_id: string [O]

Query:
- from_date: string YYYY-MM-DD [X]
- to_date: string YYYY-MM-DD [X]
- cycle_id: string [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: uas7_id, record_id, cycle_id, hss_score, iss_score, total_score, ngay_cham_diem, ngay_thu_may_trong_chu_ky, trang_thai_ngay, trang_thai_dung_thuoc, created_at
```

```json
{
  "path": {
    "patient_id": "52"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "uas7_id": "1",
        "record_id": "61",
        "cycle_id": "71",
        "hss_score": 1,
        "iss_score": 2,
        "total_score": 3,
        "ngay_cham_diem": "2026-11-25",
        "ngay_thu_may_trong_chu_ky": 1,
        "trang_thai_ngay": "HOP_LE",
        "created_at": "2026-11-25T02:00:00Z",
        "trang_thai_dung_thuoc": null
      }
    ]
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": []
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
- 3007: User account not found
```

### USA7_SCORE_CREATE_USA7_CYCLE · [MISSING]

POST `/api/v1/patients/{patient_id}/uas7-cycles` · Excel dòng 78. Nhập ngay_bat_dau, kết thúc sau sáu ngày. Chu kỳ hoạt động chồng nhau → 5006. Schema J78/K78, lỗi M78.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- patient_id: string [O]

Body:
- ngay_bat_dau: string YYYY-MM-DD [O]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: cycle_id, patient_id, ngay_bat_dau, ngay_ket_thuc (= ngay_bat_dau + 6), trang_thai_chu_ky, thoi_diem_tao
```

```json
{
  "body": {
    "ngay_bat_dau": "2026-11-25"
  },
  "path": {
    "patient_id": "52"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "cycle_id": "71",
      "patient_id": "52",
      "ngay_bat_dau": "2026-11-25",
      "ngay_ket_thuc": "2026-12-01",
      "trang_thai_chu_ky": "DANG_THEO_DOI",
      "thoi_diem_tao": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 404 Not Found / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter
- 2003: Invalid parameter value
- 3007: User account not found
- 5006: Overlapping active UAS7 cycle exists
```

### USA7_SCORE_GET_LIST_USA7_CYCLES · [MISSING]

GET `/api/v1/patients/{patient_id}/uas7-cycles` · Excel dòng 79. Danh sách chu kỳ đúng bệnh nhân và số ngày hợp lệ 0–7. Schema J79/K79, lỗi M79.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- patient_id: string [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: cycle_id, patient_id, ngay_bat_dau, ngay_ket_thuc, trang_thai_chu_ky, so_ngay_hop_le (0-7), thoi_diem_tao
```

```json
{
  "path": {
    "patient_id": "52"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "cycle_id": "71",
        "patient_id": "52",
        "ngay_bat_dau": "2026-11-25",
        "ngay_ket_thuc": "2026-12-01",
        "trang_thai_chu_ky": "DANG_THEO_DOI",
        "thoi_diem_tao": "2026-11-25T02:00:00Z",
        "so_ngay_hop_le": 1
      }
    ]
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": []
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
- 3007: User account not found
```

### USA7_SCORE_GET_USA7_CYCLE_DETAIL · [MISSING]

GET `/api/v1/uas7-cycles/{id}` · Excel dòng 80. Trả chu kỳ và logs; phân biệt chu kỳ trống với ID không tồn tại (5005). Schema J80/K80, lỗi M80.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: cycle_id, patient_id, ngay_bat_dau, ngay_ket_thuc, trang_thai_chu_ky, so_ngay_hop_le, thoi_diem_tao, logs: array [ uas7_id, ngay_cham_diem, ngay_thu_may_trong_chu_ky, hss_score, iss_score, total_score, trang_thai_ngay, trang_thai_dung_thuoc ]
```

```json
{
  "path": {
    "id": "71"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "cycle_id": "71",
      "patient_id": "52",
      "ngay_bat_dau": "2026-11-25",
      "ngay_ket_thuc": "2026-12-01",
      "trang_thai_chu_ky": "DANG_THEO_DOI",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "so_ngay_hop_le": 1,
      "logs": [
        {
          "uas7_id": "1",
          "ngay_cham_diem": "2026-11-25",
          "ngay_thu_may_trong_chu_ky": 1,
          "hss_score": 1,
          "iss_score": 2,
          "total_score": 3,
          "trang_thai_ngay": "HOP_LE"
        }
      ]
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
- 5005: UAS7 cycle not found
```

### USA7_SCORE_UPDATE_USA7_CYCLE_STATUS · [MISSING]

PUT `/api/v1/uas7-cycles/{id}` · Excel dòng 81. Kiểm chuyển DANG_THEO_DOI, HOAN_THANH, HUY. Từ chối chuyển sai bằng 5007. Schema J81/K81, lỗi M81.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O]

Body:
- trang_thai_chu_ky: string enum (DANG_THEO_DOI | HOAN_THANH | HUY) [O]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: cycle_id, patient_id, ngay_bat_dau, ngay_ket_thuc, trang_thai_chu_ky, so_ngay_hop_le, thoi_diem_cap_nhat
```

```json
{
  "body": {
    "trang_thai_chu_ky": "HOAN_THANH"
  },
  "path": {
    "id": "71"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "cycle_id": "71",
      "patient_id": "52",
      "ngay_bat_dau": "2026-11-25",
      "ngay_ket_thuc": "2026-12-01",
      "trang_thai_chu_ky": "HOAN_THANH",
      "thoi_diem_cap_nhat": "2026-12-01T09:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Missing required parameter
- 2003: Invalid parameter value
- 5005: UAS7 cycle not found
- 5007: Invalid UAS7 cycle status transition
```

### USA7_SCORE_CREATE_AAS_SCORE · [MISSING]

POST `/api/v1/aas7-scores` · Excel dòng 82. Ghi theo ngày và co_dot_sung_phu. Có đợt cần bốn điểm thành phần 0–3; tổ hợp sai → 5013. Đề xuất AAS còn cần duyệt. Schema J82/K82, lỗi M82.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- record_id: string [X] (= ma_ho_so_man, liên kết hồ sơ mạn nếu có)
- date: string YYYY-MM-DD [X] (= ngay_theo_doi, mặc định hôm nay)
- co_dot_sung_phu: boolean [O]
- thoi_diem_xuat_hien: string [X] (<=50 ký tự)
- muc_kho_chiu: int 0-3 [X]
- han_che_hoat_dong: int 0-3 [X]
- anh_huong_ngoai_hinh: int 0-3 [X]
- do_nang_tong_the: int 0-3 [X]
(Ràng buộc: co_dot_sung_phu=true ⇒ 4 điểm bắt buộc; =false ⇒ 4 điểm phải bỏ trống)
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: aas_id, record_id, patient_id, ngay_theo_doi, co_dot_sung_phu, thoi_diem_xuat_hien, muc_kho_chiu, han_che_hoat_dong, anh_huong_ngoai_hinh, do_nang_tong_the, diem_aas_ngay (0-12), thoi_diem_cap_nhat
```

```json
{
  "body": {
    "record_id": "61",
    "date": "2026-11-25",
    "co_dot_sung_phu": false
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "aas_id": "1",
      "record_id": "61",
      "patient_id": "52",
      "ngay_theo_doi": "2026-11-25",
      "co_dot_sung_phu": false,
      "diem_aas_ngay": 0,
      "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z",
      "thoi_diem_xuat_hien": null,
      "muc_kho_chiu": null,
      "han_che_hoat_dong": null,
      "anh_huong_ngoai_hinh": null,
      "do_nang_tong_the": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter
- 2003: Invalid parameter value
- 5011: AAS diary already exists for this day
- 5012: AAS sub-scores out of range (0-3)
- 5013: Score fields inconsistent with co_dot_sung_phu
```

### USA7_SCORE_UPDATE_AAS_SCORE · [MISSING]

PUT `/api/v1/aas7-scores/{id}` · Excel dòng 83. Sửa một nhật ký; giữ nguyên ngày và chủ. Chọn không có đợt thì bỏ bốn điểm phụ theo schema. Schema J83/K83, lỗi M83.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_nhat_ky_aas)

Body:
- co_dot_sung_phu: boolean [X]
- thoi_diem_xuat_hien: string [X]
- muc_kho_chiu: int 0-3 [X]
- han_che_hoat_dong: int 0-3 [X]
- anh_huong_ngoai_hinh: int 0-3 [X]
- do_nang_tong_the: int 0-3 [X]
(Không sửa ngay_theo_doi/patient_id; nếu co_dot_sung_phu=false ⇒ 4 điểm ép NULL)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: aas_id, record_id, patient_id, ngay_theo_doi, co_dot_sung_phu, thoi_diem_xuat_hien, muc_kho_chiu, han_che_hoat_dong, anh_huong_ngoai_hinh, do_nang_tong_the, diem_aas_ngay, thoi_diem_cap_nhat
```

```json
{
  "body": {
    "co_dot_sung_phu": false
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "aas_id": "1",
      "record_id": "61",
      "patient_id": "52",
      "ngay_theo_doi": "2026-11-25",
      "co_dot_sung_phu": false,
      "diem_aas_ngay": 0,
      "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z",
      "thoi_diem_xuat_hien": null,
      "muc_kho_chiu": null,
      "han_che_hoat_dong": null,
      "anh_huong_ngoai_hinh": null,
      "do_nang_tong_the": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1000: OK (updated)
- 2003: Invalid parameter value
- 5012: AAS sub-scores out of range (0-3)
- 5013: Score fields inconsistent with co_dot_sung_phu
- 5014: AAS diary entry not found
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["daily-scores"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra điểm và ngày đã ghi."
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

Lưu nháp theo ngày địa phương và chu kỳ, không tự gửi sang ngày mới. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Ngày thiếu là chưa ghi. Hai lần bấm gửi chỉ tạo một nhật ký. AAS chỉ dùng bảng câu hỏi được duyệt. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bệnh nhân, bác sĩ theo dõi, hoàn tất đường đi “Trang chủ → kiểm điều kiện → chu kỳ → ngày hiện tại → UAS/AAS → lịch sử”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “HSS và ISS nguyên 0–3 mỗi mục, một lượt theo người/ngày, chu kỳ 7 ngày” → thấy “Kiểm tra điểm và ngày đã ghi.” và không phát mutation.
- [ ] Ngày thiếu là chưa ghi. Hai lần bấm gửi chỉ tạo một nhật ký. AAS chỉ dùng bảng câu hỏi được duyệt.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] HSS=1, ISS=2 → tổng ngày 3. Bảy ngày tối đa 42; ngày chưa ghi không được thay bằng 0.
- [ ] Gửi cùng ngày hai lần → lần sau 409/5002; nối mạng qua nửa đêm vẫn giữ ngày của bản nháp ban đầu.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
