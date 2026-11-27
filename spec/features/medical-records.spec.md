# F07 · Danh sách hồ sơ · medical-records

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, bệnh nhân theo chủ sở hữu, admin. **Ưu tiên đề xuất:** P0. **Phụ thuộc:** F01,F06.

5.pdf medrec01–14, XLSX 50–55 trong [danh mục nguồn](../00-overview.md). Controller liên quan: MedicalRecordController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

Danh sách, lịch sử, tạo/sửa/xóa, phân loại mẫu, tóm tắt, nhận ca và chốt hồ sơ. Tách hồ sơ khỏi từng phiên khám.

Danh sách hồ sơ → lọc → chi tiết → nhận ca → chốt hoặc lịch sử theo bệnh nhân.

Hồ sơ đang hoạt động trùng → 4006. Xóa có dữ liệu con → 4007. Ca được nhận đồng thời chỉ một bác sĩ thành công.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Loại CAP/MAN, patient_id bắt buộc khi tạo, trạng thái thuộc danh mục | Chọn bệnh nhân và loại bệnh án hợp lệ. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 2 | ma_ho_so | Mã hồ sơ | Văn bản | — | Hệ thống tự sinh |
| 17 | thoi_diem_kham_lan_dau | Đến khám bệnh lần đầu lúc (giờ:phút, ngày/tháng/năm) | Ngày giờ | — | HIS (tự động) |
| 18 | ngay_bat_dau_dieu_tri_ngoai_tru | Điều trị ngoại trú từ ngày | Ngày | — | HIS (tự động) |
| 19 | ngay_ket_thuc_dieu_tri_ngoai_tru | Điều trị ngoại trú đến ngày | Ngày | — | HIS (tự động) |
| 20 | chan_doan_tuyen_truoc | Chẩn đoán tuyến trước | Văn bản | — | App bệnh nhân (BS sửa được) |
| 21 | chan_doan_ban_dau_phong_kham | Chẩn đoán phòng khám - Chẩn đoán ban đầu | Văn bản | — | App bệnh nhân (BS sửa được) |
| 22 | chan_doan_tai_kham | Chẩn đoán tái khám (lần 1-4) | Bảng lặp | Cột: Lần tái khám / Chẩn đoán (1-4, có nút "+ Thêm dòng" / "Xoá dòng") | Bác sĩ nhập |
| 23 | benh_phu | Bệnh phụ | Văn bản | — | Bác sĩ nhập |
| 24 | ket_qua_dieu_tri_bao_hiem | Kết quả điều trị cuối đợt bảo hiểm | Một lựa chọn | Khỏi bệnh; Đỡ; Không đỡ; Nặng hơn; Chết; Biến chứng | Bác sĩ nhập |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | chốt hoặc lịch sử theo bệnh nhân. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Chọn bệnh nhân và loại bệnh án hợp lệ. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache lịch sử và record theo chủ; xóa hoặc chốt yêu cầu online. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDICAL_RECORDS_CREATE_MEDICAL_RECORD · [MISMATCH]

POST `/api/v1/medical-records` · Excel dòng 50. Excel đặt patient_id vào path. BE nhận Long patient_id trong JSON, mặc định draft. Tạo theo quyền bác sĩ/admin. Luồng BN tự mở qua F05/F07 dùng mock riêng.

Wire: [MISMATCH] `POST /medical-records` · `CreateMedicalRecordRequest` → `MedicalRecordResponse`, 201 · ADMIN,BAC_SI · [MedicalRecordController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/MedicalRecordController.java).

```json
{
  "body": {
    "patient_id": 52,
    "loai_benh_an": "MAN"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "record_id": 61,
      "patient_id": 52,
      "loai_benh_an": "MAN",
      "trang_thai": "draft",
      "ho_ten": "Nguyễn An (QA)"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request / 404 Not Found / 409 Conflict
- 1001: Created successfully
- 2001: Missing required parameter (loai_benh_an)
- 2003: Invalid parameter value (loai_benh_an ∉ {CAP,MAN}; tien_su_gia_dinh=Co thiếu ghi_ro)
- 3007: User account not found (patient_id)
- 4006: Patient already has active medical record
```

### MEDICAL_RECORDS_LIST_MEDICAL_RECORDS · [MATCH]

GET `/api/v1/medical-records` · Excel dòng 51. Lọc patient_id, loai_benh_an, trang_thai; page ≥1, size dương. Dùng Page.content.

Wire: [MATCH] `—` → `Page<MedicalRecordResponse>`, 200 · ADMIN,BAC_SI · query `patient_id, loai_benh_an, trang_thai, page=1, size=20` · [MedicalRecordController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/MedicalRecordController.java).

```json
{
  "query": {
    "patient_id": "52",
    "page": 1,
    "size": 20
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [
        {
          "record_id": 61,
          "patient_id": 52,
          "loai_benh_an": "MAN",
          "trang_thai": "draft",
          "ho_ten": "Nguyễn An (QA)"
        }
      ],
      "number": 0,
      "totalElements": 1,
      "totalPages": 1
    }
  }
}
```

Fixture danh sách rỗng (HTTP 200):

```json
{
  "code": "1000",
  "message": "Thành công",
  "data": {
    "content": [],
    "number": 0,
    "totalElements": 0,
    "totalPages": 0
  }
}
```

Fixture phân trang với một bản/trang. Khóa 1, 2, 3 ứng với chỉ số trang trong request.

```json
{
  "1": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [
        {
          "record_id": 61,
          "patient_id": 52,
          "loai_benh_an": "MAN",
          "trang_thai": "draft",
          "ho_ten": "Nguyễn An (QA)"
        }
      ],
      "number": 0,
      "totalElements": 2,
      "totalPages": 2
    }
  },
  "2": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [
        {
          "record_id": 62,
          "patient_id": 52,
          "loai_benh_an": "MAN",
          "trang_thai": "draft",
          "ho_ten": "Nguyễn An (QA)"
        }
      ],
      "number": 1,
      "totalElements": 2,
      "totalPages": 2
    }
  },
  "3": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "content": [],
      "number": 2,
      "totalElements": 2,
      "totalPages": 2
    }
  }
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK
- 1000: OK
```

### MEDICAL_RECORDS_GET_MEDICAL_RECORD · [MISMATCH]

GET `/api/v1/medical-records/{id}` · Excel dòng 52. Excel mô tả field hồ sơ ở gốc cùng ba nhóm bệnh sử. BE bọc trong record, allergy_context/previous_episodes/infection_status đang null và bị lược. Giữ trạng thái chưa có dữ liệu; BE bổ sung truy vấn.

Wire: [MISMATCH] `—` → `MedicalRecordDetailResponse`, 200 · ADMIN,BAC_SI,BENH_NHAN · [MedicalRecordController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/MedicalRecordController.java).

```json
{
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record": {
        "record_id": 61,
        "patient_id": 52,
        "loai_benh_an": "MAN",
        "trang_thai": "draft",
        "ho_ten": "Nguyễn An (QA)"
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
- 4001: Medical record not found
```

### MEDICAL_RECORDS_UPDATE_MEDICAL_RECORD · [MATCH]

PUT `/api/v1/medical-records/{id}` · Excel dòng 53. PUT theo field; giữ enum draft/pending/in_progress/completed/cancelled. Chốt kèm instructions trong slide là gap riêng.

Wire: [MATCH] `UpdateMedicalRecordRequest` → `MedicalRecordResponse`, 200 · ADMIN,BAC_SI · [MedicalRecordController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/MedicalRecordController.java).

```json
{
  "body": {
    "trang_thai": "draft"
  },
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": 61,
      "patient_id": 52,
      "loai_benh_an": "MAN",
      "trang_thai": "draft",
      "ho_ten": "Nguyễn An (QA)"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2003: Invalid parameter value
- 4001: Medical record not found
```

### MEDICAL_RECORD_DELETE_MEDICAL_RECORD · [MATCH]

DELETE `/api/v1/medical-records/{id}` · Excel dòng 54. Excel cho phép bác sĩ/admin. Xóa bị chặn khi còn dữ liệu con 4007; khác slide 5.pdf.

Wire: [MATCH] `—` → `Void`, 200 · ADMIN,BAC_SI · [MedicalRecordController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/MedicalRecordController.java).

```json
{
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
HTTP 200 OK / 404 Not Found / 409 Conflict
- 1000: OK
- 4001: Medical record not found
- 4007: Medical record has child data (cannot delete)
```

### MEDICAL_RECORD_GET_PATIENT_RECORD_HISTORY · [MISMATCH]

GET `/api/v1/medical-records/by-patient/{patient_id}/history` · Excel dòng 55. Excel dùng /patients/{patient_id}/medical-records/history. Adapter đổi path, nhận danh sách từng phiên, kiểm tra quyền chủ sở hữu ở service.

Wire: [MISMATCH] `GET /medical-records/by-patient/{patient_id}/history` · `—` → `List<ExamHistoryResponse>`, 200 · ADMIN,BAC_SI,BENH_NHAN · [MedicalRecordController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/MedicalRecordController.java).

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
        "record_id": 61,
        "loai_benh_an": "MAN",
        "exam_id": 82,
        "lan_kham_thu": 1,
        "ngay_kham": "2026-11-25",
        "ma_bac_si": 1,
        "loai_phien_kham": "Tai kham",
        "ngay_hen_tai_kham": "2026-11-25"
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
HTTP 200 OK / 403 Forbidden / 404 Not Found
- 1000: OK
- 3106: Cannot access another user data
- 3007: User account not found
```

### [MISSING] GET `/api/v1/medical-records/classify-questions`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `array<{question_id: string, question_text: string, type_question: string, options: array<{id: integer, option_text: string, option_value: string}>}>`. 

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "question_id": "Q_BIEU_HIEN",
        "question_text": "Bạn có triệu chứng hôm nay?",
        "type_question": "radio",
        "options": [
          {
            "id": 1,
            "option_text": "Không",
            "option_value": "khong"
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


### [MISSING] POST `/api/v1/medical-records/classify`

Hợp đồng mock đề xuất. Body `{answers: array<{question_id: string, option_value: string}>}`. Kiểu data `{template_id: string, template_name: string}`. 5.pdf tr. 16–17: lấy template_id từ response rồi tải cây từ GET /templates/{id}.

```json
{
  "body": {
    "answers": [
      {
        "question_id": "Q_BIEU_HIEN",
        "option_value": "khong"
      }
    ]
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "template_id": "QA_MAN",
      "template_name": "Phiếu mạn QA"
    }
  }
}
```

### [MISSING] GET `/api/v1/medical-records/{id}/summary`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{medical_record_id: integer, status: string, patient_name: string, created_at: string}`. 

```json
{
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "medical_record_id": 61,
      "status": "pending",
      "patient_name": "Người bệnh QA",
      "created_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

### [MISSING] POST `/api/v1/medical-records/{id}/accept`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{record_id: string, assigned_doctor_id: string, trang_thai: string}`. 

```json
{
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": "61",
      "assigned_doctor_id": "1",
      "trang_thai": "in_progress"
    }
  }
}
```

### [MISSING] PUT `/api/v1/medical-records/{id}/completion`

Hợp đồng mock đề xuất. Body `{instructions: string}`. Kiểu data `{record_id: string, trang_thai: string, completed_at: string, instructions: string}`. 

```json
{
  "body": {
    "instructions": "Dặn dò QA"
  },
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": "61",
      "trang_thai": "completed",
      "completed_at": "2026-11-25T02:00:00Z",
      "instructions": "Dặn dò QA"
    }
  }
}
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [CreateMedicalRecordRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/CreateMedicalRecordRequest.java) | `patient_id: int64`, `loai_benh_an: string`, `trang_thai: string`, `chan_doan_tuyen_truoc: string`, `chan_doan_ban_dau_phong_kham: string`, `thoi_gian_khoi_phat_tuan: decimal`, `thoi_diem_kham_lan_dau: string`, `ngay_bat_dau_dieu_tri_ngoai_tru: string`, `ngay_ket_thuc_dieu_tri_ngoai_tru: string`, `ket_qua_dieu_tri_bao_hiem: string`, `tien_su_gia_dinh: string`, `tien_su_gia_dinh_ghi_ro: string`, `da_dieu_tri_truoc_kham: boolean` |
| [ExamHistoryResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/ExamHistoryResponse.java) | `record_id: int64`, `loai_benh_an: string`, `exam_id: int64`, `lan_kham_thu: int`, `ngay_kham: string`, `ma_bac_si: int64`, `loai_phien_kham: string`, `ngay_hen_tai_kham: string` |
| [MedicalRecordDetailResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/MedicalRecordDetailResponse.java) | `record: MedicalRecordResponse`, `diagnosis: Object`, `self_history: SelfHistoryResponse`, `allergy_context: Object`, `previous_episodes: Object`, `infection_status: Object` |
| [MedicalRecordResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/MedicalRecordResponse.java) | `record_id: int64`, `patient_id: int64`, `loai_benh_an: string`, `trang_thai: string`, `chan_doan_tuyen_truoc: string`, `chan_doan_ban_dau_phong_kham: string`, `thoi_gian_khoi_phat_tuan: decimal`, `thoi_diem_kham_lan_dau: string`, `ngay_bat_dau_dieu_tri_ngoai_tru: string`, `ngay_ket_thuc_dieu_tri_ngoai_tru: string`, `ket_qua_dieu_tri_bao_hiem: string`, `tien_su_gia_dinh: string`, `tien_su_gia_dinh_ghi_ro: string`, `da_dieu_tri_truoc_kham: boolean`, `ho_ten: string` |
| [SelfHistoryResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/SelfHistoryResponse.java) | `record_id: int64`, `ma_tien_su_ban_than: int64`, `tien_su_co_dia: string`, `co_dia_viem_da_co_dia: boolean`, `co_dia_hen: boolean`, `co_dia_viem_mui_di_ung: boolean`, `co_dia_khac: boolean`, `co_dia_khac_ghi_ro: string`, `tien_su_tuyen_giap: boolean`, `tien_su_tuyen_giap_ghi_ro: string`, `tien_su_tu_mien: boolean`, `tien_su_tu_mien_ghi_ro: string`, `tien_su_di_ung: string`, `di_ung_thuoc: boolean`, `di_ung_thuoc_ghi_ro: string`, `di_ung_thuc_an: boolean`, `di_ung_thuc_an_ghi_ro: string`, `di_ung_di_nguyen_khac: boolean`, `di_ung_di_nguyen_khac_ghi_ro: string`, `tien_su_phan_ve: boolean`, `tien_su_phan_ve_ghi_ro: string`, `tien_su_viem_nhiem_man: boolean`, `tien_su_viem_nhiem_man_ghi_ro: string`, `tien_su_benh_khac: boolean`, `tien_su_benh_khac_ghi_ro: string` |
| [UpdateMedicalRecordRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/UpdateMedicalRecordRequest.java) | `trang_thai: string`, `chan_doan_tuyen_truoc: string`, `chan_doan_ban_dau_phong_kham: string`, `thoi_gian_khoi_phat_tuan: decimal`, `thoi_diem_kham_lan_dau: string`, `ngay_bat_dau_dieu_tri_ngoai_tru: string`, `ngay_ket_thuc_dieu_tri_ngoai_tru: string`, `ket_qua_dieu_tri_bao_hiem: string`, `tien_su_gia_dinh: string`, `tien_su_gia_dinh_ghi_ro: string`, `da_dieu_tri_truoc_kham: boolean` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["medical-records"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Chọn bệnh nhân và loại bệnh án hợp lệ."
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

Cache lịch sử và record theo chủ; xóa hoặc chốt yêu cầu online. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Bệnh nhân chỉ xem lịch sử và chi tiết hồ sơ của mình. Backend chưa kiểm đủ phân công cho bác sĩ; bật mock cho luồng nhận/chốt ca trong build QA.

Hồ sơ đang hoạt động trùng → 4006. Xóa có dữ liệu con → 4007. Ca được nhận đồng thời chỉ một bác sĩ thành công. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, bệnh nhân theo chủ sở hữu, admin, hoàn tất đường đi “Danh sách hồ sơ → lọc → chi tiết → nhận ca → chốt hoặc lịch sử theo bệnh nhân”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Loại CAP/MAN, patient_id bắt buộc khi tạo, trạng thái thuộc danh mục” → thấy “Chọn bệnh nhân và loại bệnh án hợp lệ.” và không phát mutation.
- [ ] Hồ sơ đang hoạt động trùng → 4006. Xóa có dữ liệu con → 4007. Ca được nhận đồng thời chỉ một bác sĩ thành công.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Tạo cùng hồ sơ đang hoạt động hai lần → 409/4006. Xóa hồ sơ còn phiên phải hiển thị lý do 4007.
- [ ] Chọn từng dòng lịch sử cùng người nhưng khác exam_id, xem đúng phiên. Kiểm bằng account_id khác person_id.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
