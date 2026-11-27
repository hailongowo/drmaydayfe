# F10 · Phiên khám · vital-signs

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, bệnh nhân đọc theo quyền. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F08.

BA bác sĩ §4, XLSX 68–69 trong [danh mục nguồn](../00-overview.md). Controller liên quan: VitalSignsController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

Sốt, nhiệt độ theo phiên, chuỗi mạch, huyết áp, nhịp thở, SpO₂ và dấu hiệu bất thường theo thời điểm đo.

Phiên khám → Sinh hiệu → Thêm lần đo → lịch sử theo thời điểm.

Không dùng số 0 thay giá trị chưa đo. Sau timeout kiểm tra danh sách trước khi thêm lần nữa.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Mạch và nhịp thở >0, SpO₂ trong 0–100, huyết áp tâm trương thấp hơn tâm thu | Kiểm tra giá trị và đơn vị của lần đo. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 132 | mach | Mạch (lần/phút) | Số | — | Bác sĩ nhập |
| 133 | huyet_ap_tam_thu | Huyết áp - tâm thu (mmHg) | Số | — | Bác sĩ nhập |
| 134 | huyet_ap_tam_truong | Huyết áp - tâm trương (mmHg) | Số | — | Bác sĩ nhập |
| 135 | bat_thuong_co_quan_khac | Bất thường cơ quan, bộ phận khác | Một lựa chọn | Có (ghi rõ); Không | Bác sĩ nhập |
| 136 | bat_thuong_co_quan_khac_ghi_ro | — ghi rõ | Văn bản | — | Bác sĩ nhập |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | lịch sử theo thời điểm. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra giá trị và đơn vị của lần đo. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Giữ chuỗi đã đo theo exam và timestamp. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDICAL_RECORDS_ADD_VITAL_SIGNS · [MISMATCH]

POST `/api/v1/vital-signs` · Excel dòng 68. Quyền Excel là bác sĩ/admin; controller dùng DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `AddVitalSignsRequest` → `VitalSignsResponse`, 201 · DOCTOR,ADMIN · [VitalSignsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/VitalSignsController.java).

```json
{
  "body": {
    "exam_id": "83",
    "mach_lan_phut": 76
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "vital_sign_id": "1",
      "exam_id": "83",
      "mach_lan_phut": 76,
      "thoi_diem_do": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 404 Not Found
- 1001: Created successfully
- 2001: Missing required parameter (exam_id)
- 2003: Invalid parameter value (mạch/HA/nhịp thở ≤ 0, SpO2 ngoài 0..100, HA tâm trương ≥ tâm thu, thiếu ghi_ro)
- 5008: Exam not found
```

### MEDICAL_RECORDS_GET_LIST_VITAL_SIGNS · [MISMATCH]

GET `/api/v1/vital-signs` · Excel dòng 69. Quyền Excel là bệnh nhân chủ hồ sơ/bác sĩ/admin; controller dùng PATIENT,DOCTOR,ADMIN. SQL seed dùng tên tiếng Việt. Demo mock theo quyền nghiệp vụ; BE thống nhất guard và kiểm quyền tài nguyên.

Wire: [MISMATCH] `—` → `List<VitalSignsResponse>`, 200 · PATIENT,DOCTOR,ADMIN · query `exam_id` · [VitalSignsController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/VitalSignsController.java).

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
        "vital_sign_id": "1",
        "exam_id": "83",
        "mach_lan_phut": 76,
        "thoi_diem_do": "2026-11-25T02:00:00Z"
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


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [AddVitalSignsRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/AddVitalSignsRequest.java) | `exam_id: string`, `thoi_diem_do: datetime`, `mach_lan_phut: int`, `huyet_ap_tam_thu: int`, `huyet_ap_tam_truong: int`, `nhip_tho_lan_phut: int`, `spo2_phan_tram: decimal`, `co_bat_thuong_co_quan: boolean`, `bat_thuong_co_quan_ghi_ro: string` |
| [VitalSignsResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/VitalSignsResponse.java) | `vital_sign_id: string`, `exam_id: string`, `thoi_diem_do: datetime`, `mach_lan_phut: int`, `huyet_ap_tam_thu: int`, `huyet_ap_tam_truong: int`, `nhip_tho_lan_phut: int`, `spo2_phan_tram: decimal`, `co_bat_thuong_co_quan: boolean`, `bat_thuong_co_quan_ghi_ro: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["vital-signs"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra giá trị và đơn vị của lần đo."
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

Giữ chuỗi đã đo theo exam và timestamp. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Không dùng số 0 thay giá trị chưa đo. Sau timeout kiểm tra danh sách trước khi thêm lần nữa. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, bệnh nhân đọc theo quyền, hoàn tất đường đi “Phiên khám → Sinh hiệu → Thêm lần đo → lịch sử theo thời điểm”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Mạch và nhịp thở >0, SpO₂ trong 0–100, huyết áp tâm trương thấp hơn tâm thu” → thấy “Kiểm tra giá trị và đơn vị của lần đo.” và không phát mutation.
- [ ] Không dùng số 0 thay giá trị chưa đo. Sau timeout kiểm tra danh sách trước khi thêm lần nữa.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Nhập SpO₂=101 hoặc huyết áp tâm trương ≥ tâm thu rồi lưu → lỗi tại field. SpO₂=100 vượt qua kiểm tra miền.
- [ ] Thêm lần đo và tải lại bằng exam_id, thấy đúng mốc thời gian; phiên khác không chứa lần đo vừa thêm.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
