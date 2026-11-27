# F18 · Phiên · prescriptions

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, bệnh nhân đọc đơn. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F08.

BA bác sĩ §7, 7.pdf rx01, XLSX 89–93, 132–136 trong [danh mục nguồn](../00-overview.md). Controller liên quan: PrescriptionController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [7.pdf](<../../docs/7.pdf>).

## 2. Scope & User Flows

Danh mục thuốc, phác đồ, đơn thuốc nhiều dòng, ngừng thuốc trước test, thay toàn bộ danh sách khi chỉnh sửa.

Phiên → đơn thuốc → chọn danh mục hoặc nhập tên → chỉ dẫn ngừng → xem đơn.

Khi sửa items, gửi toàn bộ danh sách đã xác nhận. instructions rỗng nghĩa là xóa hết hướng dẫn.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Ít nhất một dòng, mỗi dòng đúng một ma_thuoc hoặc ten_thuoc_bo_sung; mục đích Khac cần ghi rõ | Kiểm tra thuốc và mục đích ngừng. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 161 | nhom_dieu_tri | Nhóm điều trị đã chọn | Nhiều lựa chọn | Thuốc kháng histamine H1 thế hệ 2; Điều trị sinh học/điều trị đích; Thuốc ức chế miễn dịch; Corticosteroid toàn thân; Điều trị khác | Bác sĩ nhập |
| 162 | khang_histamine_ten_thuoc | — Kháng histamine H1: tên thuốc | Văn bản | — | — |
| 163 | khang_histamine_lieu_dung | — liều dùng | Văn bản | — | — |
| 164 | khang_histamine_thoi_gian_dung | — thời gian dùng | Văn bản | — | — |
| 165 | sinh_hoc_dich_loai | — Sinh học/đích: loại thuốc | Nhiều lựa chọn | Omalizumab; Dupilumab; Remibrutinib; Khác (ghi rõ) | — |
| 166 | sinh_hoc_dich_lieu_dung | — liều dùng | Văn bản | — | — |
| 167 | sinh_hoc_dich_thoi_gian_dung | — thời gian dùng | Văn bản | — | — |
| 168 | uc_che_mien_dich_loai | — Ức chế miễn dịch: loại thuốc | Nhiều lựa chọn | Cyclosporin A; Khác (ghi rõ) | — |
| 169 | uc_che_mien_dich_lieu_dung | — liều dùng | Văn bản | — | — |
| 170 | uc_che_mien_dich_thoi_gian_dung | — thời gian dùng | Văn bản | — | — |
| 171 | corticosteroid_ten_thuoc | — Corticosteroid toàn thân: tên thuốc | Văn bản | — | — |
| 172 | corticosteroid_lieu_dung | — liều dùng | Văn bản | — | — |
| 173 | corticosteroid_thoi_gian_dung | — thời gian dùng | Văn bản | — | — |
| 174 | dieu_tri_khac_ten_thuoc | — Điều trị khác: tên thuốc | Văn bản | — | — |
| 175 | dieu_tri_khac_lieu_dung | — liều dùng | Văn bản | — | — |
| 176 | dieu_tri_khac_thoi_gian_dung | — thời gian dùng | Văn bản | — | — |
| 177 | ghi_chu_dieu_tri | Ghi chú điều trị | Văn bản dài | — | — |
| 178 | ngung_thuoc_lan_sau | Ngừng thuốc: Có cần ngừng thuốc trước lần khám tiếp theo? | Một lựa chọn | Không; Có | Bác sĩ nhập |
| 179 | ngung_thuoc_bang | Bảng thuốc cần ngừng trước lần khám tiếp theo (bảng lặp) | Bảng lặp | Cột: Thuốc cần ngừng / Ngừng từ ngày / Thời gian ngừng (ngày) / Mục đích (Test huyết thanh tự thân / Test kích thích / Khác - ghi rõ) (nhiều dòng, mặc định hiện 2 dòng, có nút "+ Thêm dòng" / "Xoá dòng") | Bác sĩ nhập |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | xem đơn. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra thuốc và mục đích ngừng. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache đơn để xem offline; lưu nháp cục bộ, không tự gửi đơn thuốc. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### PRESCRIPTIONS_CREATE_PRESCRIPTIONS · [MISMATCH]

POST `/api/v1/prescriptions` · Excel dòng 89. Excel record_id và phien_kham_id string; BE nhận hai Long. Adapter còn phải đổi schema kiểu đơn cũ trong 7.pdf. Không bỏ hướng dẫn chưa biểu diễn được.

Wire: [MISMATCH] `CreatePrescriptionRequest` → `PrescriptionResponse`, 201 · ADMIN,BAC_SI · [PrescriptionController](../../backend/src/main/java/com/example/drmayday/features/prescription/controller/PrescriptionController.java).

```json
{
  "body": {
    "record_id": 61,
    "phien_kham_id": 82,
    "items": [
      {
        "ma_thuoc": "QA01",
        "lieu_dung": "Liều mẫu QA",
        "thoi_gian_dung": "Thời gian mẫu QA"
      }
    ]
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "prescription_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "ngay_ke_don": "2026-11-25",
      "trang_thai_don": "DANG_DIEU_TRI",
      "ghi_chu_dieu_tri": "Ghi chú thử nghiệm",
      "ngung_thuoc_lan_sau": false,
      "items": [
        {
          "chi_tiet_id": "1",
          "ma_thuoc": "QA01",
          "lieu_dung": "Ghi nhận QA",
          "thoi_gian_dung": "Ghi nhận QA"
        }
      ]
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 404 Not Found
- 1001: Created successfully
- 2001: Missing required parameter
- 2003: Invalid parameter value
- 4001: Medical record not found
- 5008: Exam session not found (hoặc không thuộc hồ sơ)
- 8001: Items list cannot be empty
- 8004: Mỗi item phải có đúng 1 trong ma_thuoc / ten_thuoc_bo_sung
- 8005: ma_thuoc không tồn tại trong danh mục thuoc
```

### PRESCRIPTIONS_GET_PRESCRIPTIONS · [MISMATCH]

GET `/api/v1/prescriptions` · Excel dòng 90. Excel mô tả hai bộ lọc string, controller bind Long. Chỉ nhận ID nguyên; cần ít nhất một filter. Kiểm tra owner người/tài khoản ở service.

Wire: [MISMATCH] `—` → `List<PrescriptionResponse>`, 200 · JWT · query `phien_kham_id, record_id` · [PrescriptionController](../../backend/src/main/java/com/example/drmayday/features/prescription/controller/PrescriptionController.java).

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
        "prescription_id": "1",
        "record_id": "61",
        "phien_kham_id": "82",
        "ngay_ke_don": "2026-11-25",
        "trang_thai_don": "DANG_DIEU_TRI",
        "ghi_chu_dieu_tri": "Ghi chú thử nghiệm",
        "ngung_thuoc_lan_sau": false,
        "items": [
          {
            "chi_tiet_id": "1",
            "ma_thuoc": "QA01",
            "lieu_dung": "Ghi nhận QA",
            "thoi_gian_dung": "Ghi nhận QA"
          }
        ]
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
HTTP 200 OK / 400 Bad Request
- 1000: OK
- 2001: Thiếu cả phien_kham_id lẫn record_id
```

### PRESCRIPTIONS_UPDATE_PRESCRIPTION · [MATCH]

PUT `/api/v1/prescriptions/{id}` · Excel dòng 91. Mảng items gửi lên thay toàn bộ thuốc; thiếu items giữ danh sách. Từng dòng dùng ma_thuoc XOR ten_thuoc_bo_sung.

Wire: [MATCH] `UpdatePrescriptionRequest` → `PrescriptionResponse`, 200 · ADMIN,BAC_SI · [PrescriptionController](../../backend/src/main/java/com/example/drmayday/features/prescription/controller/PrescriptionController.java).

```json
{
  "body": {
    "ghi_chu_dieu_tri": "Ghi chú thử nghiệm"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "prescription_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "ngay_ke_don": "2026-11-25",
      "trang_thai_don": "DANG_DIEU_TRI",
      "ghi_chu_dieu_tri": "Ghi chú thử nghiệm",
      "ngung_thuoc_lan_sau": false,
      "items": [
        {
          "chi_tiet_id": "1",
          "ma_thuoc": "QA01",
          "lieu_dung": "Ghi nhận QA",
          "thoi_gian_dung": "Ghi nhận QA"
        }
      ]
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK (updated)
- 2003: Invalid parameter value
- 8003: Prescription not found
- 8004: Mỗi item phải có đúng 1 trong ma_thuoc / ten_thuoc_bo_sung
- 8005: ma_thuoc không tồn tại trong danh mục thuoc
```

### PRESCRIPTIONS_UPSERT_STOP_MEDICATION · [MISMATCH]

PUT `/api/v1/prescriptions/stop-instructions` · Excel dòng 92. Excel dùng /stop-instructions và don_thuoc_id string. BE đặt dưới /prescriptions và nhận Long. instructions=[] xóa hết hướng dẫn.

Wire: [MISMATCH] `PUT /prescriptions/stop-instructions` · `UpsertStopMedicationRequest` → `StopMedicationResponse`, 200 · ADMIN,BAC_SI · [PrescriptionController](../../backend/src/main/java/com/example/drmayday/features/prescription/controller/PrescriptionController.java).

```json
{
  "body": {
    "don_thuoc_id": 1,
    "instructions": []
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "don_thuoc_id": "1",
      "ngung_thuoc_lan_sau": false,
      "instructions": []
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2003: Invalid parameter value
- 8003: Prescription not found
- 8201: muc_dich = Khac bắt buộc có muc_dich_khac_ghi_ro
- 8202: muc_dich không hợp lệ (ngoài 3 enum)
```

### PRESCRIPTIONS_GET_STOP_MEDICATION · [MISMATCH]

GET `/api/v1/prescriptions/stop-instructions` · Excel dòng 93. Đổi prefix sang /prescriptions/stop-instructions, bind query don_thuoc_id kiểu Long. Dùng ID đơn, không dùng ID hồ sơ.

Wire: [MISMATCH] `GET /prescriptions/stop-instructions` · `—` → `StopMedicationResponse`, 200 · JWT · query `don_thuoc_id` · [PrescriptionController](../../backend/src/main/java/com/example/drmayday/features/prescription/controller/PrescriptionController.java).

```json
{
  "query": {
    "don_thuoc_id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "don_thuoc_id": "1",
      "ngung_thuoc_lan_sau": false,
      "instructions": []
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Thiếu don_thuoc_id
- 8003: Prescription not found
```

### MED_CREATE · [MISSING]

POST `/api/v1/medicines` · Excel dòng 132. Tạo ma_thuoc và ten_thuoc, kèm hoat_chat/nhom_dieu_tri; từ chối mã trùng. Schema J132/K132, lỗi M132.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 - Content-Type: string (application/json) [O]
 
 Body:
 - ma_thuoc: string (Mã thuốc do dược sĩ/admin đặt, tối đa 50 ký tự) [O]
 - ten_thuoc: string (Tên thuốc, tối đa 255 ký tự, không để trống) [O]
 - hoat_chat: string (Hoạt chất, tối đa 255 ký tự) [X]
 - nhom_dieu_tri: string (Nhóm điều trị: Khang histamine H1 TH2 / Sinh hoc/dich / Uc che mien dich / Corticosteroid toan than / Khac) [X]
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1001: Thành công) [O]
 message: string (Thông báo kết quả - Created successfully) [O]
 data: object (Thông tin thuốc vừa tạo) [O]:
  - ma_thuoc: string (Mã thuốc)
  - ten_thuoc: string (Tên thuốc)
  - hoat_chat: string (Hoạt chất - có thể null)
  - nhom_dieu_tri: string (Nhóm điều trị - có thể null)
  - thoi_diem_tao: string (Thời điểm tạo - chuẩn datetime)
  - thoi_diem_cap_nhat: string (Thời điểm cập nhật - chuẩn datetime)
```

```json
{
  "body": {
    "ma_thuoc": "QA01",
    "ten_thuoc": "Thuốc thử nghiệm"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "ma_thuoc": "QA01",
      "ten_thuoc": "Thuốc thử nghiệm",
      "hoat_chat": null,
      "nhom_dieu_tri": "Khac",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 409 Conflict
 - 1001: Created successfully
 - 2001: Missing required parameter
 
 Lưu ý: file api conversion chưa định nghĩa mã nghiệp vụ riêng cho các lỗi trùng / không tìm thấy / đang được tham chiếu (chỉ quy định tái sử dụng 1000, 1001, 2001) - cần thống nhất với nhóm. 401/403 dùng mã xác thực chung.
```

### MED_LIST · [MISSING]

GET `/api/v1/medicines` · Excel dòng 133. Lọc tùy chọn nhom_dieu_tri, data là mảng thuốc. Schema J133/K133, lỗi M133.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 
 Query Params:
 - nhom_dieu_tri: string (Lọc theo nhóm điều trị; không truyền thì lấy toàn bộ) [X]
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1000: Thành công) [O]
 message: string (Thông báo kết quả - Success) [O]
 data: array (Danh sách thuốc) [O]:
  - ma_thuoc: string (Mã thuốc)
  - ten_thuoc: string (Tên thuốc)
  - hoat_chat: string (Hoạt chất - có thể null)
  - nhom_dieu_tri: string (Nhóm điều trị - có thể null)
  - thoi_diem_tao: string (Thời điểm tạo - chuẩn datetime)
  - thoi_diem_cap_nhat: string (Thời điểm cập nhật - chuẩn datetime)
```

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "ma_thuoc": "QA01",
        "ten_thuoc": "Thuốc thử nghiệm",
        "hoat_chat": null,
        "nhom_dieu_tri": "Khac",
        "thoi_diem_tao": "2026-11-25T02:00:00Z",
        "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z"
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
HTTP 200 OK / 400 Bad Request / 401 Unauthorized
 - 1000: Success
 
 Lưu ý: file api conversion chưa định nghĩa mã nghiệp vụ riêng cho các lỗi trùng / không tìm thấy / đang được tham chiếu (chỉ quy định tái sử dụng 1000, 1001, 2001) - cần thống nhất với nhóm. 401/403 dùng mã xác thực chung.
```

### MED_GET · [MISSING]

GET `/api/v1/medicines/{ma_thuoc}` · Excel dòng 134. Lấy chi tiết theo ma_thuoc chuỗi; giữ nguyên mã có số 0 đầu. Schema J134/K134, lỗi M134.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 
 Path Params:
 - ma_thuoc: string (Mã thuốc cần xem) [O]
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1000: Thành công) [O]
 message: string (Thông báo kết quả - Success) [O]
 data: object (Chi tiết thuốc) [O]:
  - ma_thuoc: string (Mã thuốc)
  - ten_thuoc: string (Tên thuốc)
  - hoat_chat: string (Hoạt chất - có thể null)
  - nhom_dieu_tri: string (Nhóm điều trị - có thể null)
  - thoi_diem_tao: string (Thời điểm tạo - chuẩn datetime)
  - thoi_diem_cap_nhat: string (Thời điểm cập nhật - chuẩn datetime)
```

```json
{
  "path": {
    "ma_thuoc": "QA01"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "ma_thuoc": "QA01",
      "ten_thuoc": "Thuốc thử nghiệm",
      "hoat_chat": null,
      "nhom_dieu_tri": "Khac",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 401 Unauthorized / 404 Not Found
 - 1000: Success
 
 Lưu ý: file api conversion chưa định nghĩa mã nghiệp vụ riêng cho các lỗi trùng / không tìm thấy / đang được tham chiếu (chỉ quy định tái sử dụng 1000, 1001, 2001) - cần thống nhất với nhóm. 401/403 dùng mã xác thực chung.
```

### MED_UPDATE · [MISSING]

PUT `/api/v1/medicines/{ma_thuoc}` · Excel dòng 135. Giữ khóa ma_thuoc, cập nhật ten_thuoc và thông tin tùy chọn. Schema J135/K135, lỗi M135.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 - Content-Type: string (application/json) [O]
 
 Path Params:
 - ma_thuoc: string (Mã thuốc cần sửa) [O]
 
 Body:
 - ten_thuoc: string (Tên thuốc, không để trống) [O]
 - hoat_chat: string (Hoạt chất) [X]
 - nhom_dieu_tri: string (Nhóm điều trị: Khang histamine H1 TH2 / Sinh hoc/dich / Uc che mien dich / Corticosteroid toan than / Khac) [X]
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1000: Thành công) [O]
 message: string (Thông báo kết quả - Updated successfully) [O]
 data: object (Thông tin thuốc sau cập nhật) [O]:
  - ma_thuoc: string (Mã thuốc)
  - ten_thuoc: string (Tên thuốc)
  - hoat_chat: string (Hoạt chất - có thể null)
  - nhom_dieu_tri: string (Nhóm điều trị - có thể null)
  - thoi_diem_tao: string (Thời điểm tạo - chuẩn datetime)
  - thoi_diem_cap_nhat: string (Thời điểm cập nhật - chuẩn datetime)
```

```json
{
  "body": {
    "ten_thuoc": "Thuốc thử nghiệm"
  },
  "path": {
    "ma_thuoc": "QA01"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "ma_thuoc": "QA01",
      "ten_thuoc": "Thuốc thử nghiệm",
      "hoat_chat": null,
      "nhom_dieu_tri": "Khac",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 404 Not Found
 - 1000: Success
 - 2001: Missing required parameter
 
 Lưu ý: file api conversion chưa định nghĩa mã nghiệp vụ riêng cho các lỗi trùng / không tìm thấy / đang được tham chiếu (chỉ quy định tái sử dụng 1000, 1001, 2001) - cần thống nhất với nhóm. 401/403 dùng mã xác thực chung.
```

### MED_DELETE · [MISSING]

DELETE `/api/v1/medicines/{ma_thuoc}` · Excel dòng 136. Xóa theo ma_thuoc, fixture 409 khi đã được tham chiếu trong đơn. Schema J136/K136, lỗi M136.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 
 Path Params:
 - ma_thuoc: string (Mã thuốc cần xóa) [O]
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1000: Thành công) [O]
 message: string (Thông báo kết quả - Deleted successfully) [O]
 data: null
```

```json
{
  "path": {
    "ma_thuoc": "QA01"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": null
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 401 Unauthorized / 403 Forbidden / 404 Not Found / 409 Conflict
 - 1000: Success
 
 Lưu ý: file api conversion chưa định nghĩa mã nghiệp vụ riêng cho các lỗi trùng / không tìm thấy / đang được tham chiếu (chỉ quy định tái sử dụng 1000, 1001, 2001) - cần thống nhất với nhóm. 401/403 dùng mã xác thực chung.
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [CreatePrescriptionRequest](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/CreatePrescriptionRequest.java) | `record_id: int64`, `phien_kham_id: int64`, `ngay_ke_don: date`, `trang_thai_don: string`, `ghi_chu_dieu_tri: string`, `items: List<PrescriptionItemRequest>` |
| [PrescriptionItemRequest](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/PrescriptionItemRequest.java) | `ma_thuoc: string`, `ten_thuoc_bo_sung: string`, `lieu_dung: string`, `thoi_gian_dung: string`, `ma_ke_hoach_dieu_tri: string` |
| [PrescriptionItemResponse](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/PrescriptionItemResponse.java) | `chi_tiet_id: string`, `ma_thuoc: string`, `ten_thuoc_bo_sung: string`, `lieu_dung: string`, `thoi_gian_dung: string`, `ma_ke_hoach_dieu_tri: string` |
| [PrescriptionResponse](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/PrescriptionResponse.java) | `prescription_id: string`, `record_id: string`, `phien_kham_id: string`, `ngay_ke_don: date`, `trang_thai_don: string`, `ghi_chu_dieu_tri: string`, `ngung_thuoc_lan_sau: boolean`, `items: List<PrescriptionItemResponse>` |
| [StopInstructionRequest](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/StopInstructionRequest.java) | `thuoc_can_ngung: string`, `ngung_tu_ngay: date`, `thoi_gian_ngung_ngay: int`, `muc_dich: string`, `muc_dich_khac_ghi_ro: string` |
| [StopInstructionResponse](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/StopInstructionResponse.java) | `chi_dan_id: string`, `thuoc_can_ngung: string`, `ngung_tu_ngay: date`, `thoi_gian_ngung_ngay: int`, `muc_dich: string`, `muc_dich_khac_ghi_ro: string` |
| [StopMedicationResponse](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/StopMedicationResponse.java) | `don_thuoc_id: string`, `ngung_thuoc_lan_sau: boolean`, `instructions: List<StopInstructionResponse>` |
| [UpdatePrescriptionRequest](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/UpdatePrescriptionRequest.java) | `trang_thai_don: string`, `ghi_chu_dieu_tri: string`, `items: List<PrescriptionItemRequest>` |
| [UpsertStopMedicationRequest](../../backend/src/main/java/com/example/drmayday/features/prescription/dto/UpsertStopMedicationRequest.java) | `don_thuoc_id: int64`, `instructions: List<StopInstructionRequest>` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["prescriptions"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra thuốc và mục đích ngừng."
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

Cache đơn để xem offline; lưu nháp cục bộ, không tự gửi đơn thuốc. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Khi sửa items, gửi toàn bộ danh sách đã xác nhận. instructions rỗng nghĩa là xóa hết hướng dẫn. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, bệnh nhân đọc đơn, hoàn tất đường đi “Phiên → đơn thuốc → chọn danh mục hoặc nhập tên → chỉ dẫn ngừng → xem đơn”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Ít nhất một dòng, mỗi dòng đúng một ma_thuoc hoặc ten_thuoc_bo_sung; mục đích Khac cần ghi rõ” → thấy “Kiểm tra thuốc và mục đích ngừng.” và không phát mutation.
- [ ] Khi sửa items, gửi toàn bộ danh sách đã xác nhận. instructions rỗng nghĩa là xóa hết hướng dẫn.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Chọn đồng thời mã thuốc và tên bổ sung → lỗi 8004. Xóa hết dòng thuốc → 8001.
- [ ] Xóa toàn bộ hướng dẫn ngừng bằng instructions=[] và tải lại; danh sách thuốc của đơn vẫn còn.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
