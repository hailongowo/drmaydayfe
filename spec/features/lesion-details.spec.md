# F13 · Phiên · lesion-details

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ ghi, bệnh nhân đọc theo quyền. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F08,F11.

BA bác sĩ §2, XLSX 70–73, 138–141 trong [danh mục nguồn](../00-overview.md). Controller liên quan: LesionDetailsController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [9.pdf](<../../docs/9.pdf>).

## 2. Scope & User Flows

Chi tiết tại lần khám, nhập nhiều dòng, khác biệt CAP/MAN, sửa/xóa đúng loại, danh mục đặc điểm sẩn phù.

Phiên → bảng tổn thương → thêm nhiều dòng → sửa/xóa dòng được chọn.

ID chi tiết trùng giữa hai subtype phải định tuyến bằng loai_benh_an.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Ít nhất một dòng khi thêm, kiểm field và ID đặc điểm theo CAP/MAN | Kiểm tra dòng tổn thương và loại bệnh án. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 34 | dac_diem_san_phu_khong_dung_thuoc | 2A. Đặc điểm tổn thương khi KHÔNG dùng thuốc | Bảng lặp | Cột: Dạng tổn thương (Hình vòng/đứt đoạn/bản đồ/tròn/chấm/halo/dải/Khác-ghi rõ) / Kích thước (≤5mm / >5mm) / Thời gian tồn tại (1=<1h…6=Không rõ) / Thời điểm xuất hiện (1=Sáng…6=Không cố định) (nhiều dòng, 1 dòng / dạng tổn thương được chọn) | App bệnh nhân (BS sửa được) |
| 35 | dac_diem_san_phu_co_dung_thuoc | 2B. Đặc điểm tổn thương khi CÓ dùng thuốc | Bảng lặp | Cột: Dạng tổn thương (như trên) / Kích thước / Thời gian tồn tại / Thời điểm xuất hiện (nhiều dòng) | App bệnh nhân (BS sửa được) |
| 36 | vi_tri_san_phu | 3. Vị trí sẩn phù | Một lựa chọn | Khắp cơ thể/bất kỳ vị trí nào; Vị trí đặc biệt (ghi rõ); Không rõ | App bệnh nhân (BS sửa được) |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | sửa/xóa dòng được chọn. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra dòng tổn thương và loại bệnh án. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache bảng theo phiên và subtype; danh mục dùng TTL 24 giờ. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDICAL_RECORDS_ADD_LESION_DETAILS_BULK · [MISMATCH]

POST `/api/v1/lesion-details` · Excel dòng 70. Quyền Excel là bác sĩ/admin; controller dùng DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `AddLesionDetailsBulkRequest` → `List<LesionDetailResponse>`, 201 · DOCTOR,ADMIN · [LesionDetailsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/LesionDetailsController.java).

```json
{
  "body": {
    "exam_id": "83",
    "items": [
      {
        "vi_tri_ton_thuong": "Chi tren",
        "loai_ton_thuong": "San phu"
      }
    ]
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": [
      {
        "lesion_detail_id": "1",
        "exam_id": "83",
        "loai_benh_an": "CAP",
        "vi_tri_ton_thuong": "Chi tren"
      }
    ]
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 404 Not Found
- 1001: Created successfully
- 2001: Missing required parameter (exam_id hoặc items rỗng)
- 2003: Invalid parameter value (sai trường theo loại CAP/MAN, kích thước ≤ 0, FK ma_dac_diem_san_phu không tồn tại)
- 5008: Exam not found
```

### MEDICAL_RECORDS_GET_LIST_LESION_DETAILS · [MISMATCH]

GET `/api/v1/lesion-details` · Excel dòng 71. Quyền Excel là bệnh nhân chủ hồ sơ/bác sĩ/admin; controller dùng PATIENT,DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `—` → `List<LesionDetailResponse>`, 200 · PATIENT,DOCTOR,ADMIN · query `exam_id` · [LesionDetailsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/LesionDetailsController.java).

```json
{
  "query": {
    "exam_id": "83"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "lesion_detail_id": "1",
        "exam_id": "83",
        "loai_benh_an": "CAP",
        "vi_tri_ton_thuong": "Chi tren"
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
- 2001: Missing required parameter (thiếu query exam_id)
- 3106: Cannot access another user data
- 5008: Exam not found
```

### MEDICAL_RECORDS_UPDATE_LESION_DETAIL · [MISMATCH]

PUT `/api/v1/lesion-details/{id}` · Excel dòng 72. Quyền Excel là bác sĩ/admin; controller dùng DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `UpdateLesionDetailRequest` → `LesionDetailResponse`, 200 · DOCTOR,ADMIN · query `loai_benh_an` · [LesionDetailsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/LesionDetailsController.java).

```json
{
  "body": {
    "vi_tri_ton_thuong": "Chi tren"
  },
  "query": {
    "loai_benh_an": "CAP"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "lesion_detail_id": "1",
      "exam_id": "83",
      "loai_benh_an": "CAP",
      "vi_tri_ton_thuong": "Chi tren"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Missing required parameter (thiếu query loai_benh_an)
- 2003: Invalid parameter value (loai_benh_an ∉ {CAP, MAN} hoặc giá trị trường không hợp lệ)
- 7010: Lesion detail not found
```

### MEDICAL_RECORDS_DELETE_LESION_DETAIL · [MISMATCH]

DELETE `/api/v1/lesion-details/{id}` · Excel dòng 73. Quyền Excel là bác sĩ/admin; controller dùng DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `—` → `Void`, 200 · DOCTOR,ADMIN · query `loai_benh_an` · [LesionDetailsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/LesionDetailsController.java).

```json
{
  "query": {
    "loai_benh_an": "CAP"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công"
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Missing required parameter (thiếu query loai_benh_an)
- 2003: Invalid parameter value (loai_benh_an ∉ {CAP, MAN})
- 7010: Lesion detail not found
```

### WHEAL_CREATE · [MISSING]

POST `/api/v1/wheal-characteristics` · Excel dòng 138. Tạo ten_dac_diem (tối đa 150 ký tự), mo_ta tùy chọn. Trả ID ma_dac_diem_san_phu kiểu int64. Schema J138/K138, lỗi M138.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 - Content-Type: string (application/json) [O]
 
 Body:
 - ten_dac_diem: string (Tên đặc điểm, tối đa 150 ký tự, không để trống) [O]
 - mo_ta: string (Mô tả đặc điểm) [X]
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1001: Thành công) [O]
 message: string (Thông báo kết quả - Created successfully) [O]
 data: object (Đặc điểm vừa tạo) [O]:
  - ma_dac_diem_san_phu: long (ID đặc điểm sẩn phù - tự sinh, kiểu BIGINT)
  - ten_dac_diem: string (Tên đặc điểm)
  - mo_ta: string (Mô tả - có thể null)
```

```json
{
  "body": {
    "ten_dac_diem": "Hình dạng QA"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "ma_dac_diem_san_phu": 1,
      "ten_dac_diem": "Hình dạng QA",
      "mo_ta": "Ghi nhận QA"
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

### WHEAL_LIST · [MISSING]

GET `/api/v1/wheal-characteristics` · Excel dòng 139. Danh sách đặc điểm để chọn trong form MAN. Schema J139/K139, lỗi M139.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 
 Không có Path Params, Query Params hoặc Body.
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1000: Thành công) [O]
 message: string (Thông báo kết quả - Success) [O]
 data: array (Danh sách đặc điểm sẩn phù) [O]:
  - ma_dac_diem_san_phu: long (ID đặc điểm sẩn phù - tự sinh, kiểu BIGINT)
  - ten_dac_diem: string (Tên đặc điểm)
  - mo_ta: string (Mô tả - có thể null)
```

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "ma_dac_diem_san_phu": 1,
        "ten_dac_diem": "Hình dạng QA",
        "mo_ta": "Ghi nhận QA"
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
HTTP 200 OK / 401 Unauthorized
 - 1000: Success
 
 Lưu ý: file api conversion chưa định nghĩa mã nghiệp vụ riêng cho các lỗi trùng / không tìm thấy / đang được tham chiếu (chỉ quy định tái sử dụng 1000, 1001, 2001) - cần thống nhất với nhóm. 401/403 dùng mã xác thực chung.
```

### WHEAL_UPDATE · [MISSING]

PUT `/api/v1/wheal-characteristics/{id}` · Excel dòng 140. Đổi ten_dac_diem và mo_ta theo ID số. Thiếu tên → 400. Schema J140/K140, lỗi M140.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 - Content-Type: string (application/json) [O]
 
 Path Params:
 - id: long (ma_dac_diem_san_phu cần sửa, kiểu BIGINT) [O]
 
 Body:
 - ten_dac_diem: string (Tên đặc điểm, tối đa 150 ký tự, không để trống) [O]
 - mo_ta: string (Mô tả đặc điểm) [X]
```

**Response theo thiết kế**

```text
code: string (Mã phản hồi hệ thống - 1000: Thành công) [O]
 message: string (Thông báo kết quả - Updated successfully) [O]
 data: object (Đặc điểm sau cập nhật) [O]:
  - ma_dac_diem_san_phu: long (ID đặc điểm sẩn phù - tự sinh, kiểu BIGINT)
  - ten_dac_diem: string (Tên đặc điểm)
  - mo_ta: string (Mô tả - có thể null)
```

```json
{
  "body": {
    "ten_dac_diem": "Hình dạng QA"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "ma_dac_diem_san_phu": 1,
      "ten_dac_diem": "Hình dạng QA",
      "mo_ta": "Ghi nhận QA"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 404 Not Found / 409 Conflict
 - 1000: Success
 - 2001: Missing required parameter
 
 Lưu ý: file api conversion chưa định nghĩa mã nghiệp vụ riêng cho các lỗi trùng / không tìm thấy / đang được tham chiếu (chỉ quy định tái sử dụng 1000, 1001, 2001) - cần thống nhất với nhóm. 401/403 dùng mã xác thực chung.
```

### WHEAL_DELETE · [MISSING]

DELETE `/api/v1/wheal-characteristics/{id}` · Excel dòng 141. Xóa đặc điểm theo ID, kiểm liên kết từ chi tiết sẩn phù trước khi xóa. Schema J141/K141, lỗi M141.

**Request theo thiết kế**

```text
Header:
 - Authorization: string (Bearer {access_token}) [O]
 
 Path Params:
 - id: long (ma_dac_diem_san_phu cần xóa, kiểu BIGINT) [O]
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
    "id": "1"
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
| [AddLesionDetailsBulkRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/AddLesionDetailsBulkRequest.java) | `exam_id: string`, `items: List<LesionDetailItemRequest>` |
| [LesionDetailItemRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/LesionDetailItemRequest.java) | `vi_tri_ton_thuong: string`, `vi_tri: string`, `loai_ton_thuong: string`, `kich_thuoc_mm: decimal`, `mau_sac: string`, `thoi_gian_ton_tai_gio: decimal`, `mo_ta_chi_tiet: string`, `ma_dac_diem_san_phu: string`, `gia_tri_ghi_nhan: string`, `vi_tri_ghi_nhan: string`, `ghi_chu: string` |
| [LesionDetailResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/LesionDetailResponse.java) | `lesion_detail_id: string`, `exam_id: string`, `loai_benh_an: string`, `vi_tri_ton_thuong: string`, `loai_ton_thuong: string`, `kich_thuoc_mm: decimal`, `mau_sac: string`, `thoi_gian_ton_tai_gio: decimal`, `mo_ta_chi_tiet: string`, `ma_dac_diem_san_phu: string`, `ten_dac_diem: string`, `gia_tri_ghi_nhan: string`, `vi_tri_ghi_nhan: string`, `ghi_chu: string` |
| [UpdateLesionDetailRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/UpdateLesionDetailRequest.java) | `vi_tri_ton_thuong: string`, `vi_tri: string`, `loai_ton_thuong: string`, `kich_thuoc_mm: decimal`, `mau_sac: string`, `thoi_gian_ton_tai_gio: decimal`, `mo_ta_chi_tiet: string`, `ma_dac_diem_san_phu: string`, `gia_tri_ghi_nhan: string`, `vi_tri_ghi_nhan: string`, `ghi_chu: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["lesion-details"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra dòng tổn thương và loại bệnh án."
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

Cache bảng theo phiên và subtype; danh mục dùng TTL 24 giờ. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

ID chi tiết trùng giữa hai subtype phải định tuyến bằng loai_benh_an. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ ghi, bệnh nhân đọc theo quyền, hoàn tất đường đi “Phiên → bảng tổn thương → thêm nhiều dòng → sửa/xóa dòng được chọn”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Ít nhất một dòng khi thêm, kiểm field và ID đặc điểm theo CAP/MAN” → thấy “Kiểm tra dòng tổn thương và loại bệnh án.” và không phát mutation.
- [ ] ID chi tiết trùng giữa hai subtype phải định tuyến bằng loai_benh_an.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Trong phiên MAN chọn đặc điểm từ danh mục; trong CAP nhập vị trí. Kiểm request chỉnh sửa luôn gửi đúng loai_benh_an.
- [ ] Bulk có dòng sai phải đánh dấu dòng đó trước khi gửi; mất mạng sau POST cần tải lại danh sách trước khi gửi tiếp.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
