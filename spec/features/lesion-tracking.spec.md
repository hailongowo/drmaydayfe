# F20 · Đợt tổn thương · lesion-tracking

## 1. Metadata & Traceability

**Vai trò:** Bệnh nhân, bác sĩ theo hồ sơ. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F07,F19.

9.pdf, 1.pdf tr. 12, 16, XLSX 101–113 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [Bang_bien_Bac_si_v2.docx](<../../docs/Bang_bien_Bac_si_v2.docx>) · [Thiet_ke_giao_dien_Bac_si_BA_man_chot.docx](<../../docs/Thiet_ke_giao_dien_Bac_si_BA_man_chot.docx>) · [DATA_DICTIONARY_SPECIFICATION_v2.0.pdf](<../../docs/DATA_DICTIONARY_SPECIFICATION_v2.0.pdf>) · [9.pdf](<../../docs/9.pdf>).

## 2. Scope & User Flows

Nhật ký đợt → vị trí → ảnh ba mốc, điểm chủ quan và đối chiếu ảnh tái khám, kết quả AI do dịch vụ khác cung cấp.

Đợt tổn thương → vị trí → ảnh khởi phát/đỉnh/hồi phục → so sánh.

Chặn xóa cha còn ảnh con, không bỏ liên kết khi AI chưa có kết quả.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Tên đợt có nội dung; ảnh cần attachment_id và ít nhất episode_id hoặc location_id, NRS 0–10 | Chọn đợt hoặc vị trí và kiểm tra điểm. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | so sánh. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Chọn đợt hoặc vị trí và kiểm tra điểm. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache metadata và thumbnail đã mở theo người bệnh. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### LESION_CREATE_LESION_EPISODE · [MISSING]

POST `/api/v1/lesion-episodes` · Excel dòng 101. Tạo đợt với ten_dot_ton_thuong_da, có thể kèm ho_so_man_id; hoan_canh_xuat_hien_khac bắt buộc khi chọn Khác. Schema J101/K101, lỗi M101.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- ho_so_man_id: string [X] (= ma_ho_so_man; hồ sơ MẠN, bỏ trống nếu chưa có)
- ten_dot_ton_thuong_da: string [O]
- thoi_diem_xuat_hien: string datetime [X]
- hoan_canh_xuat_hien: string [X] (1 giá trị enum)
- hoan_canh_xuat_hien_khac: string [X] (bắt buộc khi chọn "Khác")
- ten_thuoc_dung_gan_thoi_diem_xuat_hien: string [X]
- thoi_gian_dung_thuoc_truoc_khi_xuat_hien: string [X]
- don_vi_thoi_gian: string [X] (hour | day)
- chi_tiet_dot_ton_thuong: string [X]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: episode_id (= ma_dot_ton_thuong_da), patient_id, ho_so_man_id, ten_dot_ton_thuong_da, thoi_diem_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, ten_thuoc_dung_gan_thoi_diem_xuat_hien, thoi_gian_dung_thuoc_truoc_khi_xuat_hien, don_vi_thoi_gian, chi_tiet_dot_ton_thuong, thoi_diem_tao
```

```json
{
  "body": {
    "ten_dot_ton_thuong_da": "Đợt QA"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "episode_id": "21",
      "patient_id": "52",
      "ho_so_man_id": "61",
      "ten_dot_ton_thuong_da": "Đợt QA",
      "thoi_diem_xuat_hien": "2026-11-25T02:00:00Z",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "hoan_canh_xuat_hien": null,
      "hoan_canh_xuat_hien_khac": null,
      "ten_thuoc_dung_gan_thoi_diem_xuat_hien": null,
      "thoi_gian_dung_thuoc_truoc_khi_xuat_hien": null,
      "don_vi_thoi_gian": null,
      "chi_tiet_dot_ton_thuong": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1001: Created successfully
- 2003: Invalid parameter value (hồ sơ không phải MẠN)
- 3106: Cannot access another user data
- 4001: Medical record not found (ho_so_man_id)
- 7004: Lesion name cannot be empty
```

### LESION_GET_MY_LESION_EPISODES · [MISSING]

GET `/api/v1/lesion-episodes` · Excel dòng 102. Danh sách của JWT hiện hành, filter tùy chọn ho_so_man_id. Schema J102/K102, lỗi M102.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Query:
- ho_so_man_id: string [X] (= ma_ho_so_man; lọc theo hồ sơ)

(Không nhận patient_id từ client — lấy từ JWT.)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: mỗi phần tử = episode_id, patient_id, ho_so_man_id, ten_dot_ton_thuong_da, thoi_diem_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, ten_thuoc_dung_gan_thoi_diem_xuat_hien, thoi_gian_dung_thuoc_truoc_khi_xuat_hien, don_vi_thoi_gian, chi_tiet_dot_ton_thuong, thoi_diem_tao
```

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "episode_id": "21",
        "patient_id": "52",
        "ho_so_man_id": "61",
        "ten_dot_ton_thuong_da": "Đợt QA",
        "thoi_diem_xuat_hien": "2026-11-25T02:00:00Z",
        "thoi_diem_tao": "2026-11-25T02:00:00Z",
        "hoan_canh_xuat_hien": null,
        "hoan_canh_xuat_hien_khac": null,
        "ten_thuoc_dung_gan_thoi_diem_xuat_hien": null,
        "thoi_gian_dung_thuoc_truoc_khi_xuat_hien": null,
        "don_vi_thoi_gian": null,
        "chi_tiet_dot_ton_thuong": null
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
HTTP 200 OK / 403 Forbidden
- 1000: OK
- 3106: Cannot access another user data
```

### LESION_GET_LESION_EPISODE · [MISSING]

GET `/api/v1/lesion-episodes/{id}` · Excel dòng 103. Đọc theo episode_id. Khác chủ → 403; không tồn tại → 7001. Schema J103/K103, lỗi M103.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_dot_ton_thuong_da)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: episode_id, patient_id, ho_so_man_id, ten_dot_ton_thuong_da, thoi_diem_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, ten_thuoc_dung_gan_thoi_diem_xuat_hien, thoi_gian_dung_thuoc_truoc_khi_xuat_hien, don_vi_thoi_gian, chi_tiet_dot_ton_thuong, thoi_diem_tao
```

```json
{
  "path": {
    "id": "21"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "episode_id": "21",
      "patient_id": "52",
      "ho_so_man_id": "61",
      "ten_dot_ton_thuong_da": "Đợt QA",
      "thoi_diem_xuat_hien": "2026-11-25T02:00:00Z",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "hoan_canh_xuat_hien": null,
      "hoan_canh_xuat_hien_khac": null,
      "ten_thuoc_dung_gan_thoi_diem_xuat_hien": null,
      "thoi_gian_dung_thuoc_truoc_khi_xuat_hien": null,
      "don_vi_thoi_gian": null,
      "chi_tiet_dot_ton_thuong": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 403 Forbidden / 404 Not Found
- 1000: OK
- 3106: Cannot access another user data
- 7001: Lesion episode not found
```

### LESION_EDIT_LESION_EPISODE · [MISSING]

PUT `/api/v1/lesion-episodes/{id}` · Excel dòng 104. Cập nhật field có gửi, giữ các field còn lại và kiểm quyền chỉnh sửa. Schema J104/K104, lỗi M104.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_dot_ton_thuong_da)

Body (các field gửi lên sẽ cập nhật):
- ten_dot_ton_thuong_da: string [X]
- thoi_diem_xuat_hien: string datetime [X]
- hoan_canh_xuat_hien: string [X]
- hoan_canh_xuat_hien_khac: string [X]
- ten_thuoc_dung_gan_thoi_diem_xuat_hien: string [X]
- thoi_gian_dung_thuoc_truoc_khi_xuat_hien: string [X]
- don_vi_thoi_gian: string [X]
- chi_tiet_dot_ton_thuong: string [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: episode_id, patient_id, ho_so_man_id, ten_dot_ton_thuong_da, thoi_diem_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, ten_thuoc_dung_gan_thoi_diem_xuat_hien, thoi_gian_dung_thuoc_truoc_khi_xuat_hien, don_vi_thoi_gian, chi_tiet_dot_ton_thuong, thoi_diem_tao
```

```json
{
  "body": {
    "ten_dot_ton_thuong_da": "Đợt QA"
  },
  "path": {
    "id": "21"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "episode_id": "21",
      "patient_id": "52",
      "ho_so_man_id": "61",
      "ten_dot_ton_thuong_da": "Đợt QA",
      "thoi_diem_xuat_hien": "2026-11-25T02:00:00Z",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "hoan_canh_xuat_hien": null,
      "hoan_canh_xuat_hien_khac": null,
      "ten_thuoc_dung_gan_thoi_diem_xuat_hien": null,
      "thoi_gian_dung_thuoc_truoc_khi_xuat_hien": null,
      "don_vi_thoi_gian": null,
      "chi_tiet_dot_ton_thuong": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1000: OK
- 2003: Invalid parameter value
- 3106: Cannot access another user data
- 7001: Lesion episode not found
- 7004: Lesion name cannot be empty (nếu gửi tên rỗng)
```

### LESION_DELETE_LESION_EPISODE · [MISSING]

DELETE `/api/v1/lesion-episodes/{id}` · Excel dòng 105. Chặn xóa khi đợt còn vị trí/ảnh (7009). Schema J105/K105, lỗi M105.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_dot_ton_thuong_da)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string (Xóa đợt tổn thương thành công) [O]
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
- 7001: Lesion episode not found
- 7009: Episode has child locations/photos (cannot delete)
```

### LESION_CREATE_LESION_LOCATION · [MISSING]

POST `/api/v1/lesion-locations` · Excel dòng 106. Tạo vị trí với episode_id và vi_tri_co_the; kiểm tra đợt thuộc chủ thể. Schema J106/K106, lỗi M106.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- episode_id: string [O] (= ma_dot_ton_thuong_da)
- vi_tri_co_the: string [O]
- thoi_diem_xuat_hien: string datetime [X]
- ten_thuoc_lien_quan: string [X]
- thoi_gian_dung_thuoc_truoc_khi_xuat_hien: string [X]
- hoan_canh_xuat_hien: string [X] (1 giá trị enum)
- hoan_canh_xuat_hien_khac: string [X]
- don_vi_thoi_gian: string [X]
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: location_id (= ma_vi_tri_ton_thuong), episode_id, vi_tri_co_the, thoi_diem_xuat_hien, ten_thuoc_lien_quan, thoi_gian_dung_thuoc_truoc_khi_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, don_vi_thoi_gian, thoi_diem_tao
```

```json
{
  "body": {
    "episode_id": "21",
    "vi_tri_co_the": "Chi trên"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "location_id": "31",
      "episode_id": "21",
      "vi_tri_co_the": "Chi trên",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "ma_vi_tri_ton_thuong": null,
      "thoi_diem_xuat_hien": null,
      "ten_thuoc_lien_quan": null,
      "thoi_gian_dung_thuoc_truoc_khi_xuat_hien": null,
      "hoan_canh_xuat_hien": null,
      "hoan_canh_xuat_hien_khac": null,
      "don_vi_thoi_gian": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1001: Created successfully
- 3106: Cannot access another user data
- 7001: Lesion episode not found
- 7005: Body part cannot be empty
```

### LESION_GET_LESION_LOCATIONS · [MISSING]

GET `/api/v1/lesion-locations` · Excel dòng 107. Query episode_id → danh sách vị trí. Có đợt nhưng chưa đánh dấu vị trí trả []. Schema J107/K107, lỗi M107.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Query:
- episode_id: string [O] (= ma_dot_ton_thuong_da)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: location_id (= ma_vi_tri_ton_thuong), episode_id, vi_tri_co_the, thoi_diem_xuat_hien, ten_thuoc_lien_quan, thoi_gian_dung_thuoc_truoc_khi_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, don_vi_thoi_gian, thoi_diem_tao
```

```json
{
  "query": {
    "episode_id": "21"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "location_id": "31",
        "episode_id": "21",
        "vi_tri_co_the": "Chi trên",
        "thoi_diem_tao": "2026-11-25T02:00:00Z",
        "ma_vi_tri_ton_thuong": null,
        "thoi_diem_xuat_hien": null,
        "ten_thuoc_lien_quan": null,
        "thoi_gian_dung_thuoc_truoc_khi_xuat_hien": null,
        "hoan_canh_xuat_hien": null,
        "hoan_canh_xuat_hien_khac": null,
        "don_vi_thoi_gian": null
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
- 2001: Missing required parameter (episode_id)
- 3106: Cannot access another user data
- 7001: Lesion episode not found
```

### LESION_EDIT_LESION_LOCATION · [MISSING]

PUT `/api/v1/lesion-locations/{id}` · Excel dòng 108. Cập nhật vị trí theo id. Nếu gửi vi_tri_co_the thì phải có nội dung. Schema J108/K108, lỗi M108.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_vi_tri_ton_thuong)

Body (field gửi lên sẽ cập nhật):
- vi_tri_co_the: string [X]
- thoi_diem_xuat_hien: string datetime [X]
- ten_thuoc_lien_quan: string [X]
- thoi_gian_dung_thuoc_truoc_khi_xuat_hien: string [X]
- hoan_canh_xuat_hien: string [X]
- hoan_canh_xuat_hien_khac: string [X]
- don_vi_thoi_gian: string [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: location_id (= ma_vi_tri_ton_thuong), episode_id, vi_tri_co_the, thoi_diem_xuat_hien, ten_thuoc_lien_quan, thoi_gian_dung_thuoc_truoc_khi_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, don_vi_thoi_gian, thoi_diem_tao
```

```json
{
  "body": {
    "vi_tri_co_the": "Chi trên"
  },
  "path": {
    "id": "31"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "location_id": "31",
      "episode_id": "21",
      "vi_tri_co_the": "Chi trên",
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "ma_vi_tri_ton_thuong": null,
      "thoi_diem_xuat_hien": null,
      "ten_thuoc_lien_quan": null,
      "thoi_gian_dung_thuoc_truoc_khi_xuat_hien": null,
      "hoan_canh_xuat_hien": null,
      "hoan_canh_xuat_hien_khac": null,
      "don_vi_thoi_gian": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1000: OK
- 3106: Cannot access another user data
- 7002: Lesion location not found
- 7005: Body part cannot be empty (nếu gửi rỗng)
```

### LESION_DELETE_LESION_LOCATION · [MISSING]

DELETE `/api/v1/lesion-locations/{id}` · Excel dòng 109. Chặn xóa vị trí còn ảnh con (7009). Schema J109/K109, lỗi M109.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_vi_tri_ton_thuong)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string (Xóa vị trí thành công) [O]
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
- 7002: Lesion location not found
- 7009: Location has child photos (cannot delete)
```

### LESION_CREATE_LESION_PHOTO · [MISSING]

POST `/api/v1/lesion-photos` · Excel dòng 110. Cần attachment_id, thoi_diem_chup và ít nhất một trong episode_id/location_id. Kiểm tra NRS 0–10. Schema J110/K110, lỗi M110.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body:
- attachment_id: string [O] (= ma_tep_dinh_kem; phải upload trước qua img01)
- episode_id: string [X] (= ma_dot_ton_thuong_da)
- location_id: string [X] (= ma_vi_tri_ton_thuong)
  (bắt buộc có ÍT NHẤT 1 trong episode_id / location_id)
- thoi_diem_chup: string datetime [O]
- moc_tien_trien: string [X] (start | peak | normal)
- diem_ngua_nrs: int 0-10 [X]
- diem_dau_nrs: int 0-10 [X]
- diem_bong_rat_nrs: int 0-10 [X]
- so_luong_not_san: int >=0 [X]
- chi_so_auas_cuc_bo: decimal(5,2) [X]
- url_anh: string [X] (URL ảnh đã chú thích AI)
```

**Response theo thiết kế**

```text
code: string (1001) [O]
message: string [O]
data: object [O]: photo_id (= ma_anh), attachment_id, episode_id, location_id, thoi_diem_chup, moc_tien_trien, diem_ngua_nrs, diem_dau_nrs, diem_bong_rat_nrs, so_luong_not_san, chi_so_auas_cuc_bo, url_anh, thoi_diem_tao
```

```json
{
  "body": {
    "attachment_id": "91",
    "location_id": "31",
    "thoi_diem_chup": "2026-11-25T02:00:00Z"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "photo_id": "1",
      "attachment_id": "91",
      "episode_id": "21",
      "location_id": "31",
      "thoi_diem_chup": "2026-11-25T02:00:00Z",
      "moc_tien_trien": "start",
      "so_luong_not_san": 1,
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "ma_anh": null,
      "diem_ngua_nrs": null,
      "diem_dau_nrs": null,
      "diem_bong_rat_nrs": null,
      "chi_so_auas_cuc_bo": null,
      "url_anh": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1001: Created successfully
- 2001: Missing required parameter (attachment_id / thoi_diem_chup)
- 3106: Cannot access another user data
- 6005: Attachment not found
- 7001: Lesion episode not found
- 7002: Lesion location not found
- 7006: Invalid milestone value
- 7007: Symptom score out of range
- 7008: Photo must link to an episode or a location
```

### LESION_GET_LESION_PHOTOS · [MISSING]

GET `/api/v1/lesion-photos` · Excel dòng 111. Query location_id hoặc episode_id; danh sách gồm mốc và điểm từng ảnh. Schema J111/K111, lỗi M111.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Query (cần ít nhất 1):
- location_id: string [X] (= ma_vi_tri_ton_thuong)
- episode_id: string [X] (= ma_dot_ton_thuong_da)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: array [O]: photo_id, attachment_id, episode_id, location_id, thoi_diem_chup, moc_tien_trien, diem_ngua_nrs, diem_dau_nrs, diem_bong_rat_nrs, so_luong_not_san, chi_so_auas_cuc_bo, url_anh, attachment: {attachment_id, duong_dan_url}
```

```json
{
  "query": {
    "location_id": "31"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "photo_id": "1",
        "attachment_id": "91",
        "episode_id": "21",
        "location_id": "31",
        "thoi_diem_chup": "2026-11-25T02:00:00Z",
        "moc_tien_trien": "start",
        "so_luong_not_san": 1,
        "thoi_diem_tao": "2026-11-25T02:00:00Z",
        "ma_anh": null,
        "diem_ngua_nrs": null,
        "diem_dau_nrs": null,
        "diem_bong_rat_nrs": null,
        "chi_so_auas_cuc_bo": null,
        "url_anh": null,
        "attachment": {
          "attachment_id": "91",
          "duong_dan_url": "https://example.invalid/qa-lesion.jpg"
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
- 2001: Thiếu cả location_id lẫn episode_id
- 3106: Cannot access another user data
- 7001: Lesion episode not found
- 7002: Lesion location not found
```

### LESION_EDIT_LESION_PHOTO · [MISSING]

PUT `/api/v1/lesion-photos/{id}` · Excel dòng 112. Giữ mốc start/peak/normal, NRS 0–10 và số sẩn không âm khi cập nhật. Schema J112/K112, lỗi M112.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_anh)

Body (field gửi lên sẽ cập nhật):
- thoi_diem_chup: string datetime [X]
- moc_tien_trien: string [X] (start | peak | normal)
- diem_ngua_nrs: int 0-10 [X]
- diem_dau_nrs: int 0-10 [X]
- diem_bong_rat_nrs: int 0-10 [X]
- so_luong_not_san: int >=0 [X]
- chi_so_auas_cuc_bo: decimal(5,2) [X]
- url_anh: string [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: photo_id, attachment_id, episode_id, location_id, thoi_diem_chup, moc_tien_trien, diem_ngua_nrs, diem_dau_nrs, diem_bong_rat_nrs, so_luong_not_san, chi_so_auas_cuc_bo, url_anh
```

```json
{
  "body": {
    "moc_tien_trien": "start"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "photo_id": "1",
      "attachment_id": "91",
      "episode_id": "21",
      "location_id": "31",
      "thoi_diem_chup": "2026-11-25T02:00:00Z",
      "moc_tien_trien": "start",
      "so_luong_not_san": 1,
      "thoi_diem_tao": "2026-11-25T02:00:00Z",
      "ma_anh": null,
      "diem_ngua_nrs": null,
      "diem_dau_nrs": null,
      "diem_bong_rat_nrs": null,
      "chi_so_auas_cuc_bo": null,
      "url_anh": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 403 Forbidden / 404 Not Found
- 1000: OK
- 3106: Cannot access another user data
- 7003: Lesion photo not found
- 7006: Invalid milestone value
- 7007: Symptom score out of range
```

### LESION_DELETE_LESION_PHOTO · [MISSING]

DELETE `/api/v1/lesion-photos/{id}` · Excel dòng 113. Xóa bản ghi ảnh tổn thương theo id. Kho tệp đính kèm có vòng đời riêng. Schema J113/K113, lỗi M113.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Path:
- id: string [O] (= ma_anh)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string (Xóa ảnh tổn thương thành công) [O]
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
HTTP 200 OK / 403 Forbidden / 404 Not Found
- 1000: OK
- 3106: Cannot access another user data
- 7003: Lesion photo not found
```

### [MISSING] GET `/api/v1/lesion-photos/{id}/analysis`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{photo_id: string, status: string, so_luong_not_san: integer, chi_so_auas_cuc_bo: number|null}`. 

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
      "photo_id": "1",
      "status": "completed",
      "so_luong_not_san": 1,
      "chi_so_auas_cuc_bo": null
    }
  }
}
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["lesion-tracking"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Chọn đợt hoặc vị trí và kiểm tra điểm."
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

Cache metadata và thumbnail đã mở theo người bệnh. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Chặn xóa cha còn ảnh con, không bỏ liên kết khi AI chưa có kết quả. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bệnh nhân, bác sĩ theo hồ sơ, hoàn tất đường đi “Đợt tổn thương → vị trí → ảnh khởi phát/đỉnh/hồi phục → so sánh”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Tên đợt có nội dung; ảnh cần attachment_id và ít nhất episode_id hoặc location_id, NRS 0–10” → thấy “Chọn đợt hoặc vị trí và kiểm tra điểm.” và không phát mutation.
- [ ] Chặn xóa cha còn ảnh con, không bỏ liên kết khi AI chưa có kết quả.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Thêm ảnh sau khi có attachment_id; gửi thiếu cả location_id và episode_id → 7008.
- [ ] Cùng vị trí có start và peak, thêm normal rồi so sánh theo thời gian chụp. Xóa vị trí khi còn ảnh → 409.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
