# F17 · Phiên · labs

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, bệnh nhân đọc kết quả. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F08.

7.pdf lab01–02, BA bác sĩ §5, XLSX 94–95 trong [danh mục nguồn](../00-overview.md). Controller liên quan: LabResultController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [7.pdf](<../../docs/7.pdf>).

## 2. Scope & User Flows

Chỉ định nhiều hạng mục, nhập/đọc kết quả theo phiên cấp hoặc mạn, ASST, giá trị tính sẵn và riêng tư.

Phiên → chỉ định → nhập kết quả → xem kết quả đã xác nhận.

Sai subtype → 8103; chưa có kết quả → 8104. Kết quả tính sẵn hiển thị chỉ đọc.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Số đo không âm; đường kính ASST chỉ nhập khi test huyết thanh dương tính | Kiểm tra giá trị ASST và loại phiên. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 137 | test_huyet_thanh_tu_than | Test huyết thanh tự thân (ASST) | Một lựa chọn | Dương tính; Âm tính; Chưa làm | Bác sĩ nhập |
| 138 | asst_duong_kinh_mm | — đường kính sẩn phù (mm), hiện khi Dương tính | Số | — | Bác sĩ nhập |
| 139 | bat_ket_qua | Basophil Activation Test (BAT) | Một lựa chọn | Dương tính; Âm tính; Chưa làm | Bác sĩ nhập |
| 140 | ige_khang_tpo_ket_qua | IgE kháng TPO (định tính) | Một lựa chọn | Dương tính; Âm tính; Chưa làm | Bác sĩ nhập |
| 141 | ige_khang_il24_ket_qua | IgE kháng IL-24 | Một lựa chọn | Dương tính; Âm tính; Chưa làm | Bác sĩ nhập |
| 142 | can_lam_sang_khac_ghi_chu | 5.2. Cận lâm sàng khác (ghi chú tự do) | Văn bản dài | — | Bác sĩ nhập |
| 143 | wbc | WBC (G/L) | Số | — | HIS (tự động) |
| 144 | eo | EO (G/L) | Số | — | HIS (tự động) |
| 145 | ba_bach_cau | BA (G/L) | Số | — | HIS (tự động) |
| 146 | crp | CRP (mg/L) | Số | — | HIS (tự động) |
| 147 | mau_lang_1h | Máu lắng - 1h (mm) | Số | — | HIS (tự động) |
| 148 | mau_lang_2h | Máu lắng - 2h (mm) | Số | — | HIS (tự động) |
| 149 | ft3 | FT3 (pmol/L) | Số | — | HIS (tự động) |
| 150 | ft4 | FT4 (pmol/L) | Số | — | HIS (tự động) |
| 151 | tsh | TSH (μU/mL) | Số | — | HIS (tự động) |
| 152 | ige_toan_phan | IgE toàn phần (IU/mL) | Số | — | HIS (tự động) |
| 153 | anti_tpo | Anti-TPO định lượng (IU/mL) | Số | — | HIS (tự động) |
| 154 | ana_hep2 | ANA Hep2 | Một lựa chọn | Dương tính; Âm tính | HIS (tự động) |
| 155 | sieu_am_tuyen_giap | Siêu âm tuyến giáp (mô tả) | Văn bản | — | HIS (tự động) |
| 156 | xet_nghiem_khac | Xét nghiệm khác | Văn bản | — | Bác sĩ nhập |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | xem kết quả đã xác nhận. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra giá trị ASST và loại phiên. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache theo phiên, không tự phát lại lệnh chỉ định. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### LAB_UPSERT_LAB_RESULTS · [MISMATCH]

PUT `/api/v1/lab-results` · Excel dòng 94. Excel định danh body dạng string. BE cần record_id, phien_kham_id kiểu Long; phân subtype bằng phiên. Adapter xử lý 201 lần đầu/200 lần sau.

Wire: [MISMATCH] `UpsertLabResultsRequest` → `LabResultResponse`, 200/201 · ADMIN,BAC_SI · [LabResultController](../../backend/src/main/java/com/example/drmayday/features/lab/controller/LabResultController.java).

```json
{
  "body": {
    "record_id": 61,
    "phien_kham_id": 82,
    "wbc": 6.1
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "lab_result_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "loai": "MAN",
      "wbc": 6.1,
      "thoi_diem_thuc_hien": "2026-11-25T02:00:00Z"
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
- 4001: Medical record not found
- 5008: Exam session not found (hoặc không thuộc hồ sơ)
- 8103: Trường kết quả không khớp loại phiên (field CAP cho phiên MAN hoặc ngược lại)
- 8105: asst_duong_kinh_mm chỉ nhập khi test_huyet_thanh_tu_than = Duong tinh
```

### LAB_GET_LAB_RESULTS · [MISMATCH]

GET `/api/v1/lab-results` · Excel dòng 95. Query Excel string, BE bind Long. Adapter lấy đúng ID phiên; biến thể PDF theo record_id ở bảng sau.

Wire: [MISMATCH] `—` → `LabResultResponse`, 200 · JWT · query `phien_kham_id` · [LabResultController](../../backend/src/main/java/com/example/drmayday/features/lab/controller/LabResultController.java).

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
      "lab_result_id": "1",
      "record_id": "61",
      "phien_kham_id": "82",
      "loai": "MAN",
      "wbc": 6.1,
      "thoi_diem_thuc_hien": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Thiếu phien_kham_id
- 8104: Lab result not found
```

### [MISSING] POST `/api/v1/lab-requests`

Hợp đồng mock đề xuất. Body `{medical_record_id: string, note: string, items: array<{test_name: string, description: string}>}`. Kiểu data `{id: string, medical_record_id: string, requested_by: string, status: string, note: string, items: array<{id: string, test_name: string, description: string}>, created_at: string}`. 7.pdf lab01: medical_record_id và ít nhất một items[].test_name bắt buộc; note và description tùy chọn. Chỉ bác sĩ được phân công tạo chỉ định.

```json
{
  "body": {
    "medical_record_id": "61",
    "note": "Chỉ định QA",
    "items": [
      {
        "test_name": "IgE toàn phần",
        "description": "Mục thử nghiệm"
      }
    ]
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "id": "9",
      "medical_record_id": "61",
      "requested_by": "12",
      "status": "pending",
      "note": "Chỉ định QA",
      "items": [
        {
          "id": "10",
          "test_name": "IgE toàn phần",
          "description": "Mục thử nghiệm"
        }
      ],
      "created_at": "2026-11-25T02:00:00Z"
    }
  }
}
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [LabResultResponse](../../backend/src/main/java/com/example/drmayday/features/lab/dto/LabResultResponse.java) | `lab_result_id: string`, `record_id: string`, `phien_kham_id: string`, `loai: string`, `wbc: decimal`, `crp: decimal`, `ige_toan_phan: decimal`, `xet_nghiem_khac: string`, `can_lam_sang_khac_ghi_chu: string`, `thoi_diem_thuc_hien: datetime`, `lym: decimal`, `neu: decimal`, `plt: decimal`, `tryptase_cap: decimal`, `tryptase_nen: decimal`, `nlr: decimal`, `plr: decimal`, `test_huyet_thanh_tu_than: string`, `ige_khang_tpo_ket_qua: string`, `bat_ket_qua: string`, `ige_khang_il24_ket_qua: string`, `ana_hep2: string`, `asst_duong_kinh_mm: decimal`, `eo: decimal`, `ba_bach_cau: decimal`, `anti_tpo: decimal`, `tsh: decimal`, `ft4: decimal`, `ft3: decimal`, `mau_lang_2h: decimal`, `mau_lang_1h: decimal`, `sieu_am_tuyen_giap: string` |
| [UpsertLabResultsRequest](../../backend/src/main/java/com/example/drmayday/features/lab/dto/UpsertLabResultsRequest.java) | `record_id: int64`, `phien_kham_id: int64`, `wbc: decimal`, `crp: decimal`, `ige_toan_phan: decimal`, `xet_nghiem_khac: string`, `can_lam_sang_khac_ghi_chu: string`, `thoi_diem_thuc_hien: datetime`, `lym: decimal`, `neu: decimal`, `plt: decimal`, `tryptase_cap: decimal`, `tryptase_nen: decimal`, `test_huyet_thanh_tu_than: string`, `ige_khang_tpo_ket_qua: string`, `bat_ket_qua: string`, `ige_khang_il24_ket_qua: string`, `ana_hep2: string`, `asst_duong_kinh_mm: decimal`, `eo: decimal`, `ba_bach_cau: decimal`, `anti_tpo: decimal`, `tsh: decimal`, `ft4: decimal`, `ft3: decimal`, `mau_lang_2h: decimal`, `mau_lang_1h: decimal`, `sieu_am_tuyen_giap: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["labs"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra giá trị ASST và loại phiên."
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

Cache theo phiên, không tự phát lại lệnh chỉ định. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Sai subtype → 8103; chưa có kết quả → 8104. Kết quả tính sẵn hiển thị chỉ đọc. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, bệnh nhân đọc kết quả, hoàn tất đường đi “Phiên → chỉ định → nhập kết quả → xem kết quả đã xác nhận”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Số đo không âm; đường kính ASST chỉ nhập khi test huyết thanh dương tính” → thấy “Kiểm tra giá trị ASST và loại phiên.” và không phát mutation.
- [ ] Sai subtype → 8103; chưa có kết quả → 8104. Kết quả tính sẵn hiển thị chỉ đọc.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Nhập đường kính ASST khi test không dương → chặn hoặc 8105; không có kết quả khác với WBC bằng 0.
- [ ] Bệnh nhân mở từ push nhận kết quả của phiên mình; thử mở ID của người khác phải bị chặn trước khi hiển thị.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
