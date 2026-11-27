# F19 · Kho ảnh · attachments

## 1. Metadata & Traceability

**Vai trò:** Bệnh nhân, bác sĩ theo hồ sơ. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F07.

8.pdf img01–05, ansimg01/03/04, XLSX 97–99 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [Bang_bien_Bac_si_v2.docx](<../../docs/Bang_bien_Bac_si_v2.docx>) · [Thiet_ke_giao_dien_Bac_si_BA_man_chot.docx](<../../docs/Thiet_ke_giao_dien_Bac_si_BA_man_chot.docx>) · [DATA_DICTIONARY_SPECIFICATION_v2.0.pdf](<../../docs/DATA_DICTIONARY_SPECIFICATION_v2.0.pdf>) · [8.pdf](<../../docs/8.pdf>).

## 2. Scope & User Flows

Camera/thư viện, kho tệp, tải theo lô, chọn/gỡ ảnh khỏi câu trả lời, phục hồi sau lỗi tải từng ảnh.

Kho ảnh → camera/thư viện → xem trước → tải → gắn hoặc gỡ khỏi câu trả lời.

Ba ảnh có một lỗi: chỉ tải lại tệp lỗi. Gỡ liên kết câu trả lời không xóa tệp gốc.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Tối đa 10 ảnh/lô, record_id bắt buộc và tệp đọc được | Chọn tệp hợp lệ và đúng bệnh án. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | gắn hoặc gỡ khỏi câu trả lời. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Chọn tệp hợp lệ và đúng bệnh án. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Ảnh tạm trong app-private storage; xóa sau xác nhận hoặc logout. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDIA_CREATE_ATTACHMENT · [MISSING]

POST `/api/v1/attachments` · Excel dòng 97. multipart gồm file, record_id, phan_loai_muc_dich, mo_ta_tep; trả attachment_id và metadata. Fixture lỗi từng file. Schema J97/K97, lỗi M97.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]
- Content-Type: multipart/form-data [O]

Form-Data:
- file: file (binary) [O]
- record_id: string [O] (= ma_ho_so; hồ sơ gắn tệp)
- phan_loai_muc_dich: string [X] (phân loại mục đích tệp)
- mo_ta_tep: string [X]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: attachment_id (= ma_tep_dinh_kem), record_id, ten_tep_goc, duong_dan_url, dinh_dang_tep, loai_phuong_tien, dung_luong_byte, phan_loai_muc_dich, mo_ta_tep, thoi_diem_tao
```

```json
{
  "formData": {
    "record_id": "61",
    "file": "qa-lesion.jpg"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "attachment_id": "91",
      "record_id": "61",
      "ten_tep_goc": "qa-lesion.jpg",
      "duong_dan_url": "https://example.invalid/qa-lesion.jpg",
      "dinh_dang_tep": "image/jpeg",
      "loai_phuong_tien": "IMAGE",
      "dung_luong_byte": 1200,
      "phan_loai_muc_dich": "Anh ton thuong",
      "mo_ta_tep": "Ảnh minh họa QA",
      "thoi_diem_tao": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 403 Forbidden / 404 Not Found / 413 Payload Too Large
- 1001: Created successfully
- 2001: Missing required parameter (file / record_id)
- 3106: Cannot access another user data (bệnh nhân gắn tệp vào hồ sơ người khác)
- 4001: Medical record not found
- 6001: Image file is required
- 6003: File size exceeds limit
```

### MEDIA_GET_ATTACHMENTS · [MISSING]

GET `/api/v1/attachments` · Excel dòng 98. Query record_id, chủ từ JWT. Mảng rỗng khi hồ sơ hợp lệ chưa có tệp. Schema J98/K98, lỗi M98.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Query:
- record_id: string [O] (= ma_ho_so)

(KHÔNG nhận account_id/user_id từ client — danh tính chỉ lấy từ JWT để tránh IDOR.)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: mỗi phần tử = attachment_id, record_id, ten_tep_goc, duong_dan_url, dinh_dang_tep, loai_phuong_tien, dung_luong_byte, phan_loai_muc_dich, thoi_diem_tao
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
        "attachment_id": "91",
        "record_id": "61",
        "ten_tep_goc": "qa-lesion.jpg",
        "duong_dan_url": "https://example.invalid/qa-lesion.jpg",
        "dinh_dang_tep": "image/jpeg",
        "loai_phuong_tien": "IMAGE",
        "dung_luong_byte": 1200,
        "phan_loai_muc_dich": "Anh ton thuong",
        "mo_ta_tep": "Ảnh minh họa QA",
        "thoi_diem_tao": "2026-11-25T02:00:00Z"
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
- 2001: Missing required parameter (record_id)
- 3106: Cannot access another user data
- 4001: Medical record not found
```

### MEDIA_DELETE_ATTACHMENT · [MISSING]

DELETE `/api/v1/attachments/{id}` · Excel dòng 99. Xóa theo attachment_id sau kiểm quyền và liên kết. Gỡ liên kết khỏi câu trả lời dùng API riêng. Schema J99/K99, lỗi M99.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_tep_dinh_kem)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string (Xóa tệp đính kèm thành công) [O]
data: object {} [X]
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
    "data": {}
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 403 Forbidden / 404 Not Found / 409 Conflict
- 1000: OK
- 3106: Cannot access another user data
- 6005: Attachment not found
- 6007: Attachment is in use (referenced by a lesion photo)
```

### [MISSING] POST `/api/v1/answer-images`

Hợp đồng mock đề xuất. Body `{answer_id: string, attachment_id: string, option_value: string}`. Kiểu data `{id: string, answer_id: string, attachment_id: string, option_value: string}`. 

```json
{
  "body": {
    "answer_id": "1",
    "attachment_id": "91",
    "option_value": "khong"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "id": "1",
      "answer_id": "1",
      "attachment_id": "91",
      "option_value": "khong"
    }
  }
}
```

### [MISSING] GET `/api/v1/answer-images/{answer_id}`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `array<{id: string, answer_id: string, attachment_id: string, option_value: string}>`. 

```json
{
  "path": {
    "answer_id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "id": "1",
        "answer_id": "1",
        "attachment_id": "91",
        "option_value": "khong"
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


### [MISSING] DELETE `/api/v1/answer-images/{id}`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{}`. 

```json
{
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {}
  }
}
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["attachments"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Chọn tệp hợp lệ và đúng bệnh án."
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

Ảnh tạm trong app-private storage; xóa sau xác nhận hoặc logout. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Ba ảnh có một lỗi: chỉ tải lại tệp lỗi. Gỡ liên kết câu trả lời không xóa tệp gốc. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bệnh nhân, bác sĩ theo hồ sơ, hoàn tất đường đi “Kho ảnh → camera/thư viện → xem trước → tải → gắn hoặc gỡ khỏi câu trả lời”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Tối đa 10 ảnh/lô, record_id bắt buộc và tệp đọc được” → thấy “Chọn tệp hợp lệ và đúng bệnh án.” và không phát mutation.
- [ ] Ba ảnh có một lỗi: chỉ tải lại tệp lỗi. Gỡ liên kết câu trả lời không xóa tệp gốc.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Chọn 11 ảnh → yêu cầu giảm còn tối đa 10; mất mạng sau file thứ hai → giữ ID của hai file đã xong.
- [ ] Gỡ ảnh khỏi một câu trả lời rồi mở liên kết cùng tệp ở câu khác, ảnh vẫn tải được.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
