# F08 · Chọn hồ sơ · encounters-follow-up

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, bệnh nhân theo phần hiển thị. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F07.

BA bác sĩ A2, B1, §8–9, Luồng B.9–10, XLSX 62–65 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

Phiên đầu/tái khám, lưu nháp bốn tab, lịch hẹn, tóm tắt nội bộ, dặn dò người bệnh, B.9 tuân thủ và B.10 ảnh theo lần.

Chọn hồ sơ → phiên đầu/tái khám → bốn tab → lưu nháp → ngày hẹn và dặn dò.

Hai lần tạo cùng số thứ tự phải báo trùng. Bệnh nhân chỉ xem dặn dò, bác sĩ xem cả tóm tắt nội bộ.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Ngày hẹn ≥ ngày khám, sot=true cần nhiệt độ >0 | Kiểm tra ngày hẹn hoặc nhập nhiệt độ. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 25 | ngay_kham | Ngày khám | Ngày | — | HIS (tự động) |
| 26 | bac_si_kham | Bác sĩ khám | Văn bản | — | Hệ thống tự sinh |
| 27 | luu_huyet_thanh | Lưu huyết thanh | Một lựa chọn | Có; Không | Bác sĩ nhập |
| 130 | sot | Sốt | Một lựa chọn | Có; Không | Bác sĩ nhập |
| 131 | sot_nhiet_do_c | — nhiệt độ (°C), hiện khi Sốt = Có | Số | — | Bác sĩ nhập |
| 180 | ngay_hen_tai_kham | Hẹn tái khám ngày | Ngày | — | — |
| 181 | tom_tat_buoi_kham | Tóm tắt sơ bộ buổi khám | Văn bản dài | — | — |
| 182 | huong_xu_tri_lan_sau | Hướng xử trí lần sau | Văn bản dài | — | — |
| 183 | dan_do | Dặn dò - nội dung hướng dẫn cho bệnh nhân | Văn bản dài | — | — |

**Câu hỏi theo Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx.** Giữ nhãn BAMAN_SL/MOI để phân biệt nội dung cần duyệt.

- Từ lần khám trước đến nay, bạn có dùng thuốc theo đúng đơn của bác sĩ không? · single_choice (Có, dùng đều đặn đúng như đơn / Có dùng nhưng không đều đặn / Đã tự dừng thuốc giữa chừng / Không được kê đơn thuốc ở lần khám trước) · MOI · Từ mục 3.5, Giao diện Bệnh nhân - BA mạn chốt.docx. MỚI - đề xuất bổ sung, KHÔNG có trong bảng biến bác sĩ hiện tại (mục "Điều trị" của bác sĩ chỉ ghi phác đồ kê, không có phần bệnh nhân tự báo cáo).

- - Nếu dùng không đều đặn hoặc đã tự dừng thuốc, vì sao? Quên uống / Thấy đỡ nên tự dừng-giảm liều / Gặp tác dụng phụ khó chịu / Dùng một thời gian nhưng không đỡ / Không mua được thuốc / Lý do khác (ghi rõ). · multi_choice · MOI · Trường phụ, chỉ hiện khi câu trên KHÔNG chọn "dùng đều đặn". Từ mục 3.5.

- Từ lần khám trước đến nay, bạn có gặp tác dụng phụ nào khi dùng thuốc không? · single_choice (Có (ghi rõ) / Không) · MOI · Từ mục 3.5.

- - Nếu có, ghi rõ tác dụng phụ là gì (ví dụ: buồn ngủ, khô miệng, đau đầu, tăng cân...) · text · MOI · Trường phụ. Từ mục 3.5.

- Bạn tự đánh giá mức độ đáp ứng với thuốc/phác đồ hiện tại như thế nào? · single_choice (Hết hẳn triệu chứng / Đỡ nhiều / Đỡ một phần / Không đỡ / Nặng hơn trước) · MOI · Từ mục 3.5.

- Bạn có câu hỏi hoặc điều gì muốn trao đổi thêm với bác sĩ trước buổi khám này không? · long_text · MOI · Không bắt buộc. Từ mục 3.5.

- Trước mỗi lần tái khám, bạn có muốn chụp và tải lên ảnh vùng da đang bị tổn thương để bác sĩ theo dõi tiến triển qua từng lần khám không? · matrix_table (Cột: Lần tái khám (tự động theo lịch hẹn) · Ngày chụp · Ảnh · Vị trí/loại tổn thương (Sẩn phù/Phù mạch/Khác) · Ghi chú - nhiều dòng, có nút "+ Thêm ảnh") · MOI · Từ mục 3.6, Giao diện Bệnh nhân - BA mạn chốt.docx. MỚI - mở rộng ý tưởng ảnh đơn lẻ (anh_san_phu/anh_phu_mach) thành thư viện ảnh theo dõi xuyên suốt các lần tái khám. Có thể liên kết với cơ chế "đối chiếu ảnh tổn thương" đã đề xuất ở Bước 3 để dùng chung hạ tầng lưu trữ ảnh.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | ngày hẹn và dặn dò. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra ngày hẹn hoặc nhập nhiệt độ. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Nháp theo exam; khi có kết quả tạo chưa rõ, tải lại danh sách trước khi gửi. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDICAL_RECORDS_CREATE_EXAM · [MISSING]

POST `/api/v1/exams` · Excel dòng 62. Mock tạo exam_id gắn record_id, bác sĩ từ JWT, loại CAP/MAN từ hồ sơ. Thử trùng lan_kham_thu → 4009. Schema J62/K62, lỗi M62.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
- Content-Type: application/json [O]

Body:
- record_id: string [O] (= ma_ho_so)
- ma_phong_kham: string [X] (ID phòng khám)
- ngay_kham: date [X] (mặc định CURRENT_DATE nếu không truyền)
- lan_kham_thu: int [X] (số thứ tự lần khám > 0; nếu không truyền backend tự tính max + 1)
- loai_phien_kham: string [X] ('Kham lan dau' | 'Tai kham')
- luu_huyet_thanh: boolean [X] (mặc định false)
- sot: boolean [X]
- sot_nhiet_do_c: numeric [X] (> 0, bắt buộc khi sot=true)
- ngay_hen_tai_kham: date [X] (≥ ngay_kham)
- tom_tat_buoi_kham: string [X]
- huong_xu_tri_lan_sau: string [X]
- dan_do: string [X]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string (Khởi tạo phiên khám thành công) [O]
data: object [O]:
  - exam_id: string (= ma_phien_kham)
  - record_id: string (= ma_ho_so)
  - ma_bac_si: string (trích xuất từ JWT Token)
  - ma_phong_kham: string
  - loai_benh_an: string ('CAP' | 'MAN')
  - ngay_kham: date
  - lan_kham_thu: int
  - loai_phien_kham: string
  - luu_huyet_thanh: boolean
  - sot: boolean
  - sot_nhiet_do_c: numeric
  - ngay_hen_tai_kham: date
  - tom_tat_buoi_kham: string
  - huong_xu_tri_lan_sau: string
  - dan_do: string
```

```json
{
  "body": {
    "record_id": "61",
    "ngay_kham": "2026-11-25"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "exam_id": "82",
      "record_id": "61",
      "ma_bac_si": "1",
      "ma_phong_kham": "1",
      "loai_benh_an": "MAN",
      "ngay_kham": "2026-11-25",
      "lan_kham_thu": 1,
      "loai_phien_kham": "Kham lan dau",
      "sot": false,
      "luu_huyet_thanh": false,
      "dan_do": "Dặn dò mẫu QA",
      "sot_nhiet_do_c": null,
      "ngay_hen_tai_kham": "2026-12-02",
      "tom_tat_buoi_kham": "Tóm tắt nội bộ QA",
      "huong_xu_tri_lan_sau": "Kế hoạch nội bộ QA"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 404 Not Found / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter (record_id)
- 2003: Invalid parameter value (lan_kham_thu ≤ 0, sot_nhiet_do_c ≤ 0, ngay_hen < ngay_kham)
- 4001: Medical record not found
- 4009: Duplicate exam sequence (trùng lặp lan_kham_thu trong cùng hồ sơ)
```

### MEDICAL_RECORDS_GET_LIST_EXAMS · [MISSING]

GET `/api/v1/exams` · Excel dòng 63. Lọc theo record_id bắt buộc. Chưa có phiên trả data=[]. History thực chỉ trả tóm tắt, không thay thế API này. Schema J63/K63, lỗi M63.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Query:
- record_id: string [O] (= ma_ho_so cần lấy danh sách phiên khám)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string (Thành công) [O]
data: array [O]: Mảng danh sách các phiên khám:
  - exam_id: string (= ma_phien_kham)
  - record_id: string (= ma_ho_so)
  - lan_kham_thu: int
  - ngay_kham: date
  - loai_phien_kham: string ('Kham lan dau' | 'Tai kham')
  - bac_si: object:
    * ma_bac_si: string
    * ho_ten_bac_si: string
  - phong_kham: object:
    * ma_phong_kham: string
    * ten_phong_kham: string
  - luu_huyet_thanh: boolean
  - sot: boolean
  - sot_nhiet_do_c: numeric
  - ngay_hen_tai_kham: date
  - tom_tat_buoi_kham: string
```

```json
{
  "query": {
    "record_id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "exam_id": "82",
        "record_id": "61",
        "ngay_kham": "2026-11-25",
        "lan_kham_thu": 1,
        "loai_phien_kham": "Tai kham",
        "sot": false,
        "luu_huyet_thanh": false,
        "sot_nhiet_do_c": null,
        "ngay_hen_tai_kham": "2026-12-02",
        "tom_tat_buoi_kham": "Tóm tắt nội bộ QA",
        "bac_si": {
          "ma_bac_si": "1",
          "ho_ten_bac_si": "Bác sĩ QA"
        },
        "phong_kham": {
          "ma_phong_kham": "1",
          "ten_phong_kham": "Phòng QA"
        }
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
HTTP 200 OK / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1000: OK
- 2001: Missing required parameter (thiếu query record_id)
- 3106: Cannot access another user data (Bệnh nhân cố tình truy cập hồ sơ của người khác)
- 4001: Medical record not found
```

### MEDICAL_RECORDS_GET_EXAM_DETAILS · [MISSING]

GET `/api/v1/exams/{id}` · Excel dòng 64. Trả chi tiết theo exam_id, gắn subtype đúng loại; kiểm chủ sở hữu trên bản đọc của bệnh nhân. Schema J64/K64, lỗi M64.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_phien_kham)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string (Thành công) [O]
data: object [O]:
  - exam_id: string
  - record_id: string
  - loai_benh_an: string ('CAP' | 'MAN')
  - lan_kham_thu: int
  - ngay_kham: date
  - loai_phien_kham: string
  - bac_si: object (ma_bac_si, ho_ten)
  - phong_kham: object (ma_phong_kham, ten_phong_kham)
  - luu_huyet_thanh: boolean
  - sot: boolean
  - sot_nhiet_do_c: numeric
  - ngay_hen_tai_kham: date
  - tom_tat_buoi_kham: string
  - huong_xu_tri_lan_sau: string
  - dan_do: string
  - chi_tiet_lam_sang: object (tùy theo loai_benh_an):
    * Nếu CAP: dữ liệu phienkhamcap (trieu_chung_da, trieu_chung_ho_hap, trieu_chung_tuan_hoan, trieu_chung_tieu_hoa, co_san_phu, co_anh_san_phu, so_lan_non...)
    * Nếu MAN: dữ liệu phienkhamman (hien_tai_co_san_phu, uu_the_ngau_nhien, trong_dot_co_phu_mach, diem_aas7, chan_doan_tai_kham, các cờ phù vị trí...)
```

```json
{
  "path": {
    "id": "82"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "exam_id": "82",
      "record_id": "61",
      "loai_benh_an": "MAN",
      "ngay_kham": "2026-11-25",
      "lan_kham_thu": 1,
      "loai_phien_kham": "Tai kham",
      "sot": false,
      "luu_huyet_thanh": false,
      "dan_do": "Dặn dò mẫu QA",
      "sot_nhiet_do_c": null,
      "ngay_hen_tai_kham": "2026-12-02",
      "tom_tat_buoi_kham": "Tóm tắt nội bộ QA",
      "huong_xu_tri_lan_sau": "Kế hoạch nội bộ QA",
      "bac_si": {
        "ma_bac_si": "1",
        "ho_ten": "Bác sĩ QA"
      },
      "phong_kham": {
        "ma_phong_kham": "1",
        "ten_phong_kham": "Phòng QA"
      },
      "chi_tiet_lam_sang": {
        "hien_tai_co_san_phu": false
      }
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 403 Forbidden / 404 Not Found
- 1000: OK
- 3106: Cannot access another user data
- 5008: Exam not found (Phiên khám không tồn tại)
```

### MEDICAL_RECORDS_UPDATE_EXAM · [MISSING]

PUT `/api/v1/exams/{id}` · Excel dòng 65. Chỉ cập nhật trường có gửi. sot=true cần sot_nhiet_do_c; ngày hẹn từ ngày khám trở đi. Phân biệt ghi chú nội bộ và dan_do. Schema J65/K65, lỗi M65.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
- Content-Type: application/json [O]

Path:
- id: string [O] (= ma_phien_kham)

Body (field gửi lên sẽ cập nhật):
- ma_phong_kham: string [X]
- ngay_kham: date [X]
- loai_phien_kham: string [X] ('Kham lan dau' | 'Tai kham')
- luu_huyet_thanh: boolean [X]
- sot: boolean [X]
- sot_nhiet_do_c: numeric [X] (> 0, bắt buộc khi sot=true)
- ngay_hen_tai_kham: date [X] (≥ ngay_kham)
- tom_tat_buoi_kham: string [X]
- huong_xu_tri_lan_sau: string [X]
- dan_do: string [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string (Cập nhật phiên khám thành công) [O]
data: object [O]: exam_id (= ma_phien_kham), record_id (= ma_ho_so), ma_bac_si, ma_phong_kham, loai_benh_an, ngay_kham, lan_kham_thu, loai_phien_kham, luu_huyet_thanh, sot, sot_nhiet_do_c, ngay_hen_tai_kham, tom_tat_buoi_kham, huong_xu_tri_lan_sau, dan_do
```

```json
{
  "body": {
    "dan_do": "Ghi nhận QA"
  },
  "path": {
    "id": "82"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "exam_id": "82",
      "record_id": "61",
      "ma_bac_si": "1",
      "ma_phong_kham": "1",
      "loai_benh_an": "MAN",
      "ngay_kham": "2026-11-25",
      "lan_kham_thu": 1,
      "loai_phien_kham": "Tai kham",
      "sot": false,
      "luu_huyet_thanh": false,
      "dan_do": "Dặn dò mẫu QA",
      "sot_nhiet_do_c": null,
      "ngay_hen_tai_kham": "2026-12-02",
      "tom_tat_buoi_kham": "Tóm tắt nội bộ QA",
      "huong_xu_tri_lan_sau": "Kế hoạch nội bộ QA"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2003: Invalid parameter value (sot_nhiet_do_c ≤ 0, ngay_hen_tai_kham < ngay_kham, sot=true thiếu sot_nhiet_do_c)
- 5008: Exam not found
```

### [MISSING] GET `/api/v1/exams/{id}/patient-follow-up`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{exam_id: string, tuan_thu: string, ly_do: array<string>, tac_dung_phu: string|null, dap_ung: string, cau_hoi: string, attachment_ids: array<string>}`. 

```json
{
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "exam_id": "82",
      "tuan_thu": "Dung deu",
      "ly_do": [],
      "tac_dung_phu": null,
      "dap_ung": "Do mot phan",
      "cau_hoi": "",
      "attachment_ids": [
        "91"
      ]
    }
  }
}
```

### [MISSING] PUT `/api/v1/exams/{id}/patient-follow-up`

Hợp đồng mock đề xuất. Body `{tuan_thu: string, ly_do: array<string>, tac_dung_phu: string|null, dap_ung: string, cau_hoi: string, attachment_ids: array<string>}`. Kiểu data `{exam_id: string, tuan_thu: string, ly_do: array<string>, tac_dung_phu: string|null, dap_ung: string, cau_hoi: string, attachment_ids: array<string>}`. 

```json
{
  "body": {
    "tuan_thu": "Dung deu",
    "ly_do": [],
    "tac_dung_phu": null,
    "dap_ung": "Do mot phan",
    "cau_hoi": "",
    "attachment_ids": [
      "91"
    ]
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "exam_id": "82",
      "tuan_thu": "Dung deu",
      "ly_do": [],
      "tac_dung_phu": null,
      "dap_ung": "Do mot phan",
      "cau_hoi": "",
      "attachment_ids": [
        "91"
      ]
    }
  }
}
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["encounters-follow-up"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra ngày hẹn hoặc nhập nhiệt độ."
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

Nháp theo exam; khi có kết quả tạo chưa rõ, tải lại danh sách trước khi gửi. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Staff/BS ghi nghiệp vụ chuyên môn theo quyền; người bệnh chỉ sửa phần tự khai của mình và xem dặn dò. DTO riêng cho bệnh nhân loại bỏ cả hai ghi chú nội bộ trước khi cache.

Hai lần tạo cùng số thứ tự phải báo trùng. Bệnh nhân chỉ xem dặn dò, bác sĩ xem cả tóm tắt nội bộ. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, bệnh nhân theo phần hiển thị, hoàn tất đường đi “Chọn hồ sơ → phiên đầu/tái khám → bốn tab → lưu nháp → ngày hẹn và dặn dò”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Ngày hẹn ≥ ngày khám, sot=true cần nhiệt độ >0” → thấy “Kiểm tra ngày hẹn hoặc nhập nhiệt độ.” và không phát mutation.
- [ ] Hai lần tạo cùng số thứ tự phải báo trùng. Bệnh nhân chỉ xem dặn dò, bác sĩ xem cả tóm tắt nội bộ.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Đặt ngày hẹn trước ngày khám → chặn lưu. Tắt cờ sốt làm ẩn nhiệt độ và xóa giá trị điều kiện khỏi request.
- [ ] Bác sĩ nhập cả tom_tat_buoi_kham và dan_do; mở bằng người bệnh chỉ thấy dặn dò.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
