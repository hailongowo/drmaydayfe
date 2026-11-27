# F14 · Phiên mạn · provocation-tests

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, admin quản danh mục. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F08,F12.

BA bác sĩ §2.4, XLSX tiêu đề 119/125 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các nghiệp vụ chỉ có ở PDF/BA dùng hợp đồng đề xuất tại §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [1.pdf](<../../docs/1.pdf>).

## 2. Scope & User Flows

Chuẩn bị trước test, loại nghiệm pháp, phiên và kết quả CIndU theo ngưỡng, đơn vị và NRS.

Phiên mạn → chuẩn bị test → chọn nghiệm pháp → nhập ngưỡng và NRS → lưu.

Đổi loại test thay đơn vị và tập trường; không mang số đo của test cũ sang.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| NRS nguyên 0–10, khoảng thời gian ngừng thuốc không âm | Kiểm tra điểm hoặc thời gian ngừng thuốc. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 49 | ngung_khang_histamine_truoc_test | Ngừng thuốc kháng histamine trước test | Một lựa chọn | Có; Không | Bác sĩ nhập |
| 50 | thoi_gian_ngung_khang_histamine | — thời gian ngừng (ngày) | Số | — | — |
| 51 | ngung_corticoid_truoc_test | Ngừng thuốc corticoid trước test | Một lựa chọn | Có; Không | Bác sĩ nhập |
| 52 | thoi_gian_ngung_corticoid | — thời gian ngừng (ngày) | Số | — | — |
| 53 | da_ve_noi_ket_qua | Da vẽ nổi (FricTest) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 54 | fric_score | Fric score (Điểm) | Số | — | — |
| 55 | da_ve_noi_ngua_nrs | Da vẽ nổi - Điểm ngứa NRS | Số | — | — |
| 56 | da_ve_noi_dau_nrs | Da vẽ nổi - Điểm đau NRS | Số | — | — |
| 57 | da_ve_noi_bong_rat_nrs | Da vẽ nổi - Điểm bỏng rát NRS | Số | — | — |
| 58 | may_day_cholin_kq | Mày đay cholinergic (Xe đạp lực kế) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 59 | thoi_gian_xuat_hien_ton_thuong | — xuất hiện sau (phút) | Số | — | — |
| 60 | cholin_ngua_nrs | Cholin - Điểm ngứa NRS | Số | — | — |
| 61 | cholin_dau_nrs | Cholin - Điểm đau NRS | Số | — | — |
| 62 | cholin_bong_rat_nrs | Cholin - Điểm bỏng rát NRS | Số | — | — |
| 63 | may_day_nong_temptest_kq | Mày đay do nóng (TempTest) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 64 | nguong_nhiet_do_nong | — ngưỡng dương tính (°C) | Số | — | — |
| 65 | nong_ngua_nrs | Do nóng - Điểm ngứa NRS | Số | — | — |
| 66 | nong_dau_nrs | Do nóng - Điểm đau NRS | Số | — | — |
| 67 | nong_bong_rat_nrs | Do nóng - Điểm bỏng rát NRS | Số | — | — |
| 68 | may_day_lanh_temptest_kq | Mày đay do lạnh (TempTest) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 69 | vung_nhiet_do_duong_tinh | — vùng nhiệt độ dương tính (°C) | Số | — | — |
| 70 | temptest_ngua_nrs | Temptest lạnh - Điểm ngứa NRS | Số | — | — |
| 71 | temptest_dau_nrs | Temptest lạnh - Điểm đau NRS | Số | — | — |
| 72 | temptest_bong_rat_nrs | Temptest lạnh - Điểm bỏng rát NRS | Số | — | — |
| 73 | may_day_lanh_test_cuc_da_kq | Mày đay do lạnh (Test cục đá) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 74 | nguong_thoi_gian | — ngưỡng thời gian (phút) | Số | — | — |
| 75 | test_cuc_da_ngua_nrs | Test cục đá - Điểm ngứa NRS | Số | — | — |
| 76 | test_cuc_da_dau_nrs | Test cục đá - Điểm đau NRS | Số | — | — |
| 77 | test_cuc_da_bong_rat_nrs | Test cục đá - Điểm bỏng rát NRS | Số | — | — |
| 78 | may_day_ap_luc_cham_kq | Mày đay áp lực chậm (treo tạ) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 79 | nguong_ap_luc | — ngưỡng áp lực (kg) | Số | — | — |
| 80 | ap_luc_ngua_nrs | Áp lực chậm - Điểm ngứa NRS | Số | — | — |
| 81 | ap_luc_dau_nrs | Áp lực chậm - Điểm đau NRS | Số | — | — |
| 82 | ap_luc_bong_rat_nrs | Áp lực chậm - Điểm bỏng rát NRS | Số | — | — |
| 83 | may_day_anh_sang_kq | Mày đay do ánh sáng (UVA/UVB) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 84 | buoc_song_duong_tinh | — bước sóng dương tính | Văn bản | — | — |
| 85 | anh_sang_ngua_nrs | Do ánh sáng - Điểm ngứa NRS | Số | — | — |
| 86 | anh_sang_dau_nrs | Do ánh sáng - Điểm đau NRS | Số | — | — |
| 87 | anh_sang_bong_rat_nrs | Do ánh sáng - Điểm bỏng rát NRS | Số | — | — |
| 88 | may_day_nuoc_kq | Mày đay do nước (khăn ướt 35-37°C) - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 89 | thoi_gian_xuat_hien_nuoc | — xuất hiện sau (phút) | Số | — | — |
| 90 | nuoc_ngua_nrs | Do nước - Điểm ngứa NRS | Số | — | — |
| 91 | nuoc_dau_nrs | Do nước - Điểm đau NRS | Số | — | — |
| 92 | nuoc_bong_rat_nrs | Do nước - Điểm bỏng rát NRS | Số | — | — |
| 93 | can_nguyen_khac_ten | Căn nguyên khác - ghi rõ tên test/phương pháp | Văn bản | — | — |
| 94 | can_nguyen_khac_test_kq | Căn nguyên khác - Kết quả | Một lựa chọn | Dương tính; Âm tính | — |
| 95 | can_nguyen_khac_ngua_nrs | Căn nguyên khác - Điểm ngứa NRS | Số | — | — |
| 96 | can_nguyen_khac_dau_nrs | Căn nguyên khác - Điểm đau NRS | Số | — | — |
| 97 | can_nguyen_khac_bong_rat_nrs | Căn nguyên khác - Điểm bỏng rát NRS | Số | — | — |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | lưu. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra điểm hoặc thời gian ngừng thuốc. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache danh mục và kết quả theo phiên mạn. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### [MISSING] POST `/api/v1/provocation-test-types`

Hợp đồng mock đề xuất. Body `{ten_nghiem_phap: string, phuong_phap_thuc_hien: string, thoi_gian_chuan: integer}`. Kiểu data `{ma_nghiem_phap: integer, ten_nghiem_phap: string, phuong_phap_thuc_hien: string, thoi_gian_chuan: integer}`. 

```json
{
  "body": {
    "ten_nghiem_phap": "Ghi nhận QA",
    "phuong_phap_thuc_hien": "Ghi nhận QA",
    "thoi_gian_chuan": 5
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "ma_nghiem_phap": 1,
      "ten_nghiem_phap": "Ghi nhận QA",
      "phuong_phap_thuc_hien": "Ghi nhận QA",
      "thoi_gian_chuan": 5
    }
  }
}
```

### [MISSING] GET `/api/v1/provocation-test-types`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `array<{ma_nghiem_phap: integer, ten_nghiem_phap: string, phuong_phap_thuc_hien: string, thoi_gian_chuan: integer}>`. 

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "ma_nghiem_phap": 1,
        "ten_nghiem_phap": "Ghi nhận QA",
        "phuong_phap_thuc_hien": "Ghi nhận QA",
        "thoi_gian_chuan": 5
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


### [MISSING] GET `/api/v1/provocation-test-types/{id}`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{ma_nghiem_phap: integer, ten_nghiem_phap: string, phuong_phap_thuc_hien: string, thoi_gian_chuan: integer}`. 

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
      "ma_nghiem_phap": 1,
      "ten_nghiem_phap": "Ghi nhận QA",
      "phuong_phap_thuc_hien": "Ghi nhận QA",
      "thoi_gian_chuan": 5
    }
  }
}
```

### [MISSING] PUT `/api/v1/provocation-test-types/{id}`

Hợp đồng mock đề xuất. Body `{ten_nghiem_phap: string, phuong_phap_thuc_hien: string, thoi_gian_chuan: integer}`. Kiểu data `{ma_nghiem_phap: integer, ten_nghiem_phap: string, phuong_phap_thuc_hien: string, thoi_gian_chuan: integer}`. 

```json
{
  "body": {
    "ten_nghiem_phap": "Ghi nhận QA",
    "phuong_phap_thuc_hien": "Ghi nhận QA",
    "thoi_gian_chuan": 5
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "ma_nghiem_phap": 1,
      "ten_nghiem_phap": "Ghi nhận QA",
      "phuong_phap_thuc_hien": "Ghi nhận QA",
      "thoi_gian_chuan": 5
    }
  }
}
```

### [MISSING] DELETE `/api/v1/provocation-test-types/{id}`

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

### [MISSING] POST `/api/v1/provocation-tests`

Hợp đồng mock đề xuất. Body `{phien_kham_id: string, ngung_khang_histamine: boolean, ngung_corticoid: boolean, results: array<{loai_nghiem_phap: integer, ket_qua: string, diem_ngua_nrs: integer, diem_dau_nrs: integer, diem_bong_rat_nrs: integer}>}`. Kiểu data `{ma_phien_nghiem_phap: integer, phien_kham_id: string, ngung_khang_histamine: boolean, ngung_corticoid: boolean, results: array<{loai_nghiem_phap: integer, ket_qua: string, diem_ngua_nrs: integer, diem_dau_nrs: integer, diem_bong_rat_nrs: integer}>}`. 

```json
{
  "body": {
    "phien_kham_id": "82",
    "ngung_khang_histamine": false,
    "ngung_corticoid": false,
    "results": [
      {
        "loai_nghiem_phap": 1,
        "ket_qua": "Am tinh",
        "diem_ngua_nrs": 0,
        "diem_dau_nrs": 0,
        "diem_bong_rat_nrs": 0
      }
    ]
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "ma_phien_nghiem_phap": 1,
      "phien_kham_id": "82",
      "ngung_khang_histamine": false,
      "ngung_corticoid": false,
      "results": [
        {
          "loai_nghiem_phap": 1,
          "ket_qua": "Am tinh",
          "diem_ngua_nrs": 0,
          "diem_dau_nrs": 0,
          "diem_bong_rat_nrs": 0
        }
      ]
    }
  }
}
```

### [MISSING] GET `/api/v1/provocation-tests`

Hợp đồng mock đề xuất. Query `{phien_kham_id: string}`. Kiểu data `array<{ma_phien_nghiem_phap: integer, phien_kham_id: string, ngung_khang_histamine: boolean, ngung_corticoid: boolean, results: array<{loai_nghiem_phap: integer, ket_qua: string, diem_ngua_nrs: integer, diem_dau_nrs: integer, diem_bong_rat_nrs: integer}>}>`. 

```json
{
  "query": {
    "phien_kham_id": "82"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "ma_phien_nghiem_phap": 1,
        "phien_kham_id": "82",
        "ngung_khang_histamine": false,
        "ngung_corticoid": false,
        "results": [
          {
            "loai_nghiem_phap": 1,
            "ket_qua": "Am tinh",
            "diem_ngua_nrs": 0,
            "diem_dau_nrs": 0,
            "diem_bong_rat_nrs": 0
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


### [MISSING] GET `/api/v1/provocation-tests/{id}`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{ma_phien_nghiem_phap: integer, phien_kham_id: string, ngung_khang_histamine: boolean, ngung_corticoid: boolean, results: array<{loai_nghiem_phap: integer, ket_qua: string, diem_ngua_nrs: integer, diem_dau_nrs: integer, diem_bong_rat_nrs: integer}>}`. 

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
      "ma_phien_nghiem_phap": 1,
      "phien_kham_id": "82",
      "ngung_khang_histamine": false,
      "ngung_corticoid": false,
      "results": [
        {
          "loai_nghiem_phap": 1,
          "ket_qua": "Am tinh",
          "diem_ngua_nrs": 0,
          "diem_dau_nrs": 0,
          "diem_bong_rat_nrs": 0
        }
      ]
    }
  }
}
```

### [MISSING] PUT `/api/v1/provocation-tests/{id}`

Hợp đồng mock đề xuất. Body `{phien_kham_id: string, ngung_khang_histamine: boolean, ngung_corticoid: boolean, results: array<{loai_nghiem_phap: integer, ket_qua: string, diem_ngua_nrs: integer, diem_dau_nrs: integer, diem_bong_rat_nrs: integer}>}`. Kiểu data `{ma_phien_nghiem_phap: integer, phien_kham_id: string, ngung_khang_histamine: boolean, ngung_corticoid: boolean, results: array<{loai_nghiem_phap: integer, ket_qua: string, diem_ngua_nrs: integer, diem_dau_nrs: integer, diem_bong_rat_nrs: integer}>}`. 

```json
{
  "body": {
    "phien_kham_id": "82",
    "ngung_khang_histamine": false,
    "ngung_corticoid": false,
    "results": [
      {
        "loai_nghiem_phap": 1,
        "ket_qua": "Am tinh",
        "diem_ngua_nrs": 0,
        "diem_dau_nrs": 0,
        "diem_bong_rat_nrs": 0
      }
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
      "ma_phien_nghiem_phap": 1,
      "phien_kham_id": "82",
      "ngung_khang_histamine": false,
      "ngung_corticoid": false,
      "results": [
        {
          "loai_nghiem_phap": 1,
          "ket_qua": "Am tinh",
          "diem_ngua_nrs": 0,
          "diem_dau_nrs": 0,
          "diem_bong_rat_nrs": 0
        }
      ]
    }
  }
}
```

### [MISSING] DELETE `/api/v1/provocation-tests/{id}`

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


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["provocation-tests"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra điểm hoặc thời gian ngừng thuốc."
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

Cache danh mục và kết quả theo phiên mạn. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Admin ghi danh mục loại nghiệm pháp; nhân viên được cấp quyền đọc danh mục. Chỉ bác sĩ phụ trách ghi dữ liệu phiên MAN. Mock kiểm cả role lẫn liên kết phien_kham_id.

Đổi loại test thay đơn vị và tập trường; không mang số đo của test cũ sang. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, admin quản danh mục, hoàn tất đường đi “Phiên mạn → chuẩn bị test → chọn nghiệm pháp → nhập ngưỡng và NRS → lưu”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “NRS nguyên 0–10, khoảng thời gian ngừng thuốc không âm” → thấy “Kiểm tra điểm hoặc thời gian ngừng thuốc.” và không phát mutation.
- [ ] Đổi loại test thay đơn vị và tập trường; không mang số đo của test cũ sang.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Hai loại test khác đơn vị phải lưu kết quả vào đúng loại. NRS 11 không được gửi.
- [ ] Mở lại phiên MAN và kiểm tra các cờ ngừng thuốc, ngưỡng, đơn vị, điểm ngứa/đau/bỏng rát theo dòng test.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
