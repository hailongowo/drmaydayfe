# F16 · Phiên mạn · activity-proms

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, bệnh nhân theo quyền đọc. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F08,F15.

BA bác sĩ §2.2–2.5, XLSX 84–87 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [6.pdf](<../../docs/6.pdf>).

## 2. Scope & User Flows

Tổng hợp hoạt động bệnh đủ/thiếu 7 ngày, UCT/AECT, DLQI/CU-Q2oL, trường ACT cũ và lịch sử theo phiên.

Phiên mạn → hoạt động bệnh → PROMs → xem lịch sử.

Thiếu ngày theo dõi thì đánh dấu thiếu, không tính như đủ bảy ngày. Giữ ACT legacy tách khỏi AECT.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| UCT/AECT 0–16, DLQI 0–30, CU-Q2oL không âm | Điểm nằm ngoài khoảng cho phép. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 38 | danh_gia_muc_do_hoat_dong_benh | 5. Đánh giá mức độ hoạt động bệnh (UAS7/ISS7/HSS7) | Bảng lặp | Cột: Thang điểm (UAS7/ISS7-Sẩn phù/HSS7-Ngứa) / Không dùng thuốc / Dùng thuốc đều / Dùng thuốc không đều (3 dòng cố định: UAS7 (/42), ISS7, HSS7) | — |
| 98 | uct_diem | UCT (áp dụng: CSU và CIndU) (/16) | Số | — | Bác sĩ nhập |
| 99 | aect_diem | AECT (áp dụng: có phù mạch) (/16) | Số | — | — |
| 100 | act_diem_legacy | (legacy) ACT (điểm) - tên cũ trên app | Số | — | — |
| 101 | dlqi_diem | DLQI (áp dụng: CSU và CIndU) (/30) | Số | — | — |
| 102 | cu_q2ol_diem | CU-Q2oL (áp dụng: CSU và CIndU) | Số | — | — |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | xem lịch sử. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Điểm nằm ngoài khoảng cho phép. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache điểm tổng theo phiên và người đánh giá. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### USA7_SCORE_UPSERT_ACTIVITY_ASSESSMENT · [MISSING]

PUT `/api/v1/activity-assessments` · Excel dòng 84. Upsert theo phien_kham_id của MAN; ba nhóm theo dùng thuốc, HSS7/ISS7 0–21 và tổng 0–42. Schema J84/K84, lỗi M84.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body — định danh:
- phien_kham_id: string [O] (= ma_phien_kham_man)
- record_id: string [X] (= ma_ho_so; nếu gửi → cross-check phiên thuộc hồ sơ)

Body — dữ liệu:
- du_du_lieu_7_ngay: boolean [X]
- ma_nguoi_danh_gia: string [X]
- hss7_san_phu_khong_dung_thuoc: int 0-21 [X]
- hss7_san_phu_dung_thuoc_deu: int 0-21 [X]
- hss7_san_phu_dung_thuoc_khong_deu: int 0-21 [X]
- iss7_ngua_khong_dung_thuoc: int 0-21 [X]
- iss7_ngua_dung_thuoc_deu: int 0-21 [X]
- iss7_ngua_dung_thuoc_khong_deu: int 0-21 [X]
- uas7_tong_khong_dung_thuoc: int 0-42 [X]
- uas7_tong_dung_thuoc_deu: int 0-42 [X]
- uas7_tong_dung_thuoc_khong_deu: int 0-42 [X]
- ghi_chu: string [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: assessment_id, record_id, phien_kham_id, du_du_lieu_7_ngay, ma_nguoi_danh_gia, thoi_diem_danh_gia, 9 trường hss7/iss7/uas7, ghi_chu
```

```json
{
  "body": {
    "phien_kham_id": "82",
    "du_du_lieu_7_ngay": false
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "assessment_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "du_du_lieu_7_ngay": false,
      "ma_nguoi_danh_gia": "1",
      "thoi_diem_danh_gia": "2026-11-25T02:00:00Z",
      "hss7_san_phu_khong_dung_thuoc": null,
      "hss7_san_phu_dung_thuoc_deu": null,
      "hss7_san_phu_dung_thuoc_khong_deu": null,
      "iss7_ngua_khong_dung_thuoc": null,
      "iss7_ngua_dung_thuoc_deu": null,
      "iss7_ngua_dung_thuoc_khong_deu": null,
      "uas7_tong_khong_dung_thuoc": null,
      "uas7_tong_dung_thuoc_deu": null,
      "uas7_tong_dung_thuoc_khong_deu": null,
      "ghi_chu": "Chưa đủ bảy ngày"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 201 Created / 400 Bad Request / 404 Not Found
- 1000: OK (updated)
- 1001: Created successfully (inserted)
- 2003: Invalid parameter value
- 5008: Exam session not found (hoặc không thuộc hồ sơ)
```

### USA7_SCORE_GET_ACTIVITY_ASSESSMENT · [MISSING]

GET `/api/v1/activity-assessments` · Excel dòng 85. Truy vấn phien_kham_id. Thiếu assessment trả 5009; không tự điền điểm 0. Schema J85/K85, lỗi M85.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Query:
- phien_kham_id: string [O] (= ma_phien_kham_man)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: assessment_id, record_id, phien_kham_id, du_du_lieu_7_ngay, ma_nguoi_danh_gia, thoi_diem_danh_gia, 9 trường hss7/iss7/uas7, ghi_chu
```

```json
{
  "query": {
    "phien_kham_id": "82"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "assessment_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "du_du_lieu_7_ngay": false,
      "ma_nguoi_danh_gia": "1",
      "thoi_diem_danh_gia": "2026-11-25T02:00:00Z",
      "hss7_san_phu_khong_dung_thuoc": null,
      "hss7_san_phu_dung_thuoc_deu": null,
      "hss7_san_phu_dung_thuoc_khong_deu": null,
      "iss7_ngua_khong_dung_thuoc": null,
      "iss7_ngua_dung_thuoc_deu": null,
      "iss7_ngua_dung_thuoc_khong_deu": null,
      "uas7_tong_khong_dung_thuoc": null,
      "uas7_tong_dung_thuoc_deu": null,
      "uas7_tong_dung_thuoc_khong_deu": null,
      "ghi_chu": "Chưa đủ bảy ngày"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Thiếu phien_kham_id
- 5008: Exam session not found
- 5009: Activity assessment not found
```

### USA7_SCORE_UPSERT_PROMS · [MISSING]

PUT `/api/v1/proms` · Excel dòng 86. Upsert điểm tổng UCT, AECT, ACT legacy, DLQI, CU-Q2oL của phiên MAN. Kiểm tra miền giá trị theo cột J. Schema J86/K86, lỗi M86.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Body — định danh:
- phien_kham_id: string [O] (= ma_phien_kham_man)
- record_id: string [X] (= ma_ho_so; cross-check nếu gửi)

Body — dữ liệu:
- uct_diem: int 0-16 [X]
- aect_diem: int 0-16 [X]
- act_diem_legacy: int 0-16 [X]
- dlqi_diem: int 0-30 [X]
- cu_q2ol_diem: decimal >=0 [X]
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: proms_id, record_id, phien_kham_id, uct_diem, aect_diem, act_diem_legacy, dlqi_diem, cu_q2ol_diem, thoi_diem_cap_nhat
```

```json
{
  "body": {
    "phien_kham_id": "82",
    "uct_diem": 12
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "proms_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "uct_diem": 12,
      "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z",
      "aect_diem": null,
      "act_diem_legacy": null,
      "dlqi_diem": null,
      "cu_q2ol_diem": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 201 Created / 400 Bad Request / 404 Not Found
- 1000: OK (updated)
- 1001: Created successfully (inserted)
- 2003: Invalid parameter value
- 5008: Exam session not found (hoặc không thuộc hồ sơ)
```

### USA7_SCORE_GET_PROMS · [MISSING]

GET `/api/v1/proms` · Excel dòng 87. Tra kết quả PROMs của một phiên; chưa có kết quả → 5010. Schema J87/K87, lỗi M87.

**Request theo thiết kế**

```text
Header:
- Authorization: string [O]

Query:
- phien_kham_id: string [O] (= ma_phien_kham_man)
```

**Response theo thiết kế**

```text
code: string (1000) [O]
message: string [O]
data: object [O]: proms_id, record_id, phien_kham_id, uct_diem, aect_diem, act_diem_legacy, dlqi_diem, cu_q2ol_diem, thoi_diem_cap_nhat
```

```json
{
  "query": {
    "phien_kham_id": "82"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "proms_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "uct_diem": 12,
      "thoi_diem_cap_nhat": "2026-11-25T02:00:00Z",
      "aect_diem": null,
      "act_diem_legacy": null,
      "dlqi_diem": null,
      "cu_q2ol_diem": null
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Thiếu phien_kham_id
- 5008: Exam session not found
- 5010: PROMs result not found
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["activity-proms"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Điểm nằm ngoài khoảng cho phép."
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

Cache điểm tổng theo phiên và người đánh giá. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Thiếu ngày theo dõi thì đánh dấu thiếu, không tính như đủ bảy ngày. Giữ ACT legacy tách khỏi AECT. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, bệnh nhân theo quyền đọc, hoàn tất đường đi “Phiên mạn → hoạt động bệnh → PROMs → xem lịch sử”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “UCT/AECT 0–16, DLQI 0–30, CU-Q2oL không âm” → thấy “Điểm nằm ngoài khoảng cho phép.” và không phát mutation.
- [ ] Thiếu ngày theo dõi thì đánh dấu thiếu, không tính như đủ bảy ngày. Giữ ACT legacy tách khỏi AECT.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] UCT 16 lưu được, 17 bị chặn. Dữ liệu chỉ có ACT cũ không được tự điền thành AECT.
- [ ] Mở hai phiên mạn khác nhau, chỉ số và người đánh giá phải khớp từng phiên, không nhập lại câu hỏi giấy chưa duyệt.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
