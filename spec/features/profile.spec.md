# F03 · Hồ sơ · profile

## 1. Metadata & Traceability

**Vai trò:** Bệnh nhân, nhân viên. **Ưu tiên đề xuất:** P0. **Phụ thuộc:** F01.

A0–A1, XLSX 12–17 trong [danh mục nguồn](../00-overview.md). Controller liên quan: ProfileController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx](<../../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx>) · [Giao_dien_Benh_nhan_BA_man_chot.docx](<../../docs/Giao_dien_Benh_nhan_BA_man_chot.docx>) · [Mobile_app_mockup_slide_deck 2.pptx.pdf](<../../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) · [2.pdf](<../../docs/2.pdf>).

## 2. Scope & User Flows

Ghép person với patient/employee, thông tin HIS, BHYT, liên hệ, nghề nghiệp và chi nhánh. Phân biệt số tài khoản, mã người và mã HIS.

Hồ sơ → Hành chính → Bệnh nhân hoặc Nhân viên → Chỉnh sửa → Chi tiết.

Nếu PUT person thành công nhưng phần BHYT lỗi, hiển thị phần đã lưu và thử lại riêng phần lỗi.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Ngày sinh không ở tương lai, liên hệ 10 chữ số, person_id bằng người đang đăng nhập | Kiểm tra ngày sinh và số liên hệ. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 1 | ma_benh_nhan | Mã bệnh nhân * | Văn bản | — | HIS (tự động) |
| 3 | ho_ten | Họ và tên (in hoa) * | Văn bản | — | HIS (tự động) |
| 4 | ngay_sinh | Sinh ngày | Ngày | — | HIS (tự động) |
| 5 | gioi_tinh | Giới | Một lựa chọn | Nam; Nữ | HIS (tự động) |
| 6 | so_dien_thoai | Số điện thoại * | Văn bản | — | HIS (tự động) |
| 7 | nghe_nghiep | Nghề nghiệp | Một lựa chọn | Công nhân; Nông dân; Học sinh - Sinh viên; Cán bộ công chức; Khác | HIS (tự động) |
| 8 | dan_toc | Dân tộc | Văn bản | — | HIS (tự động) |
| 9 | dia_chi_so_nha_thon_pho | Địa chỉ - số nhà, thôn/phố | Văn bản | — | HIS (tự động) |
| 10 | dia_chi_xa_phuong | Địa chỉ - xã/phường | Văn bản | — | HIS (tự động) |
| 11 | dia_chi_tinh_tp | Địa chỉ - tỉnh/thành phố | Văn bản | — | HIS (tự động) |
| 12 | noi_lam_viec | Nơi làm việc | Văn bản | — | HIS (tự động) |
| 13 | bhyt_so_the | Số thẻ BHYT | Văn bản | — | HIS (tự động) |
| 14 | bhyt_gia_tri_den | BHYT giá trị đến ngày | Ngày | — | HIS (tự động) |
| 15 | nguoi_nha_ho_ten_dia_chi | Họ tên, địa chỉ người nhà khi cần báo tin | Văn bản | — | HIS (tự động) |
| 16 | nguoi_nha_so_dien_thoai | Số điện thoại người nhà | Văn bản | — | HIS (tự động) |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | Chi tiết. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra ngày sinh và số liên hệ. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache person và profile mở rộng riêng theo person_id. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### PROFILE_PERSON_GET · [MATCH]

GET `/api/v1/profile/person` · Excel dòng 12. Tra chủ từ JWT; dùng person_id nhận về cho các lệnh cập nhật.

Wire: [MATCH] `—` → `PersonProfileResponse`, 200 · JWT · [ProfileController](../../backend/src/main/java/com/example/drmayday/features/profile/controller/ProfileController.java).

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "person_id": 52,
      "full_name": "Nguyễn An (QA)",
      "phone_number": "0900000041",
      "date_of_birth": "1998-03-12",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 401 Unauthorized / 404 Not Found
- 1000: OK
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3007: User account not found
```

### PROFILE_PERSON_PUT · [MATCH]

PUT `/api/v1/profile/person` · Excel dòng 13. Ít nhất một field. Giữ gender Nam/Nu và date_of_birth dạng ngày.

Wire: [MATCH] `UpdatePersonProfileRequest` → `PersonProfileResponse`, 200 · JWT · [ProfileController](../../backend/src/main/java/com/example/drmayday/features/profile/controller/ProfileController.java).

```json
{
  "body": {
    "full_name": "Nguyễn An (QA)"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "person_id": 52,
      "full_name": "Nguyễn An (QA)",
      "phone_number": "0900000041",
      "date_of_birth": "1998-03-12",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 401 Unauthorized
- 1000: OK
- 2001: Missing required parameter (Body rỗng/không có trường cập nhật)
- 2002: Invalid parameter type
- 2003: Invalid parameter value (full_name rỗng, date_of_birth ở tương lai, gender ngoài Nam/Nu)
- 2004: Invalid phone number format
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3007: User account not found
```

### PROFILE_PATIENT_GET · [MATCH]

GET `/api/v1/profile/patient` · Excel dòng 14. Thiếu hồ sơ bệnh nhân → 404/3009.

Wire: [MATCH] `—` → `PatientProfileResponse`, 200 · JWT · [ProfileController](../../backend/src/main/java/com/example/drmayday/features/profile/controller/ProfileController.java).

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "person_id": 52,
      "his_code": "HIS-QA-52",
      "occupation": "Khac"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 401 Unauthorized / 404 Not Found
- 1000: OK
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3009: Patient profile not found
```

### PROFILE_PATIENT_PUT · [MATCH]

PUT `/api/v1/profile/patient` · Excel dòng 15. person_id phải thuộc tài khoản hiện tại; phân biệt 403/3106.

Wire: [MATCH] `UpdatePatientProfileRequest` → `PatientProfileResponse`, 200 · JWT · [ProfileController](../../backend/src/main/java/com/example/drmayday/features/profile/controller/ProfileController.java).

```json
{
  "body": {
    "person_id": 52,
    "occupation": "Khac"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "person_id": 52,
      "his_code": "HIS-QA-52",
      "occupation": "Khac"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 404 Not Found
- 1000: OK
- 2001: Missing required parameter
- 2002: Invalid parameter type
- 2003: Invalid parameter value (occupation ngoài danh sách cho phép)
- 2004: Invalid phone number format
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3009: Patient profile not found
- 3106: Cannot access another user data (person_id không khớp tài khoản đăng nhập)
```

### PROFILE_EMPLOYEE_GET · [MATCH]

GET `/api/v1/profile/employee` · Excel dòng 16. Thiếu hồ sơ nhân viên → 404/3010.

Wire: [MATCH] `—` → `EmployeeProfileResponse`, 200 · JWT · [ProfileController](../../backend/src/main/java/com/example/drmayday/features/profile/controller/ProfileController.java).

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "person_id": 52,
      "branch_id": 1
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 401 Unauthorized / 404 Not Found
- 1000: OK
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3010: Employee profile not found
```

### PROFILE_EMPLOYEE_PUT · [MATCH]

PUT `/api/v1/profile/employee` · Excel dòng 17. Cả person_id và branch_id bắt buộc. Kiểm tra chi nhánh có thật.

Wire: [MATCH] `UpdateEmployeeProfileRequest` → `EmployeeProfileResponse`, 200 · JWT · [ProfileController](../../backend/src/main/java/com/example/drmayday/features/profile/controller/ProfileController.java).

```json
{
  "body": {
    "person_id": 52,
    "branch_id": 1
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "person_id": 52,
      "branch_id": 1
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 401 Unauthorized / 403 Forbidden / 404 Not Found
- 1000: OK
- 2001: Missing required parameter
- 2002: Invalid parameter type
- 2003: Invalid parameter value (branch_id không tồn tại)
- 3001: Token invalid
- 3002: Token expired
- 3003: User not authenticated
- 3010: Employee profile not found
- 3106: Cannot access another user data (person_id không khớp tài khoản đăng nhập)
```

### [MISSING] GET `/api/v1/patients/{id}/his-profile`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{ma_benh_nhan: string, ho_ten: string, ngay_sinh: string, gioi_tinh: string, noi_lam_viec: string}`. 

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
      "ma_benh_nhan": "HIS-QA-52",
      "ho_ten": "Nguyễn An (QA)",
      "ngay_sinh": "1998-03-12",
      "gioi_tinh": "Nam",
      "noi_lam_viec": "Ghi nhận QA"
    }
  }
}
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [EmployeeProfileResponse](../../backend/src/main/java/com/example/drmayday/features/profile/dto/EmployeeProfileResponse.java) | `person_id: int64`, `branch_id: int64` |
| [PatientProfileResponse](../../backend/src/main/java/com/example/drmayday/features/profile/dto/PatientProfileResponse.java) | `person_id: int64`, `his_code: string`, `occupation: string`, `ethnicity: string`, `health_insurance_number: string`, `health_insurance_valid_until: date`, `emergency_contact_name_address: string`, `emergency_contact_phone: string` |
| [PersonProfileResponse](../../backend/src/main/java/com/example/drmayday/features/profile/dto/PersonProfileResponse.java) | `person_id: int64`, `full_name: string`, `date_of_birth: date`, `gender: string`, `phone_number: string`, `province_city: string`, `ward_commune: string`, `address_line: string`, `created_at: datetime`, `updated_at: datetime` |
| [UpdateEmployeeProfileRequest](../../backend/src/main/java/com/example/drmayday/features/profile/dto/UpdateEmployeeProfileRequest.java) | `person_id: int64`, `branch_id: int64` |
| [UpdatePatientProfileRequest](../../backend/src/main/java/com/example/drmayday/features/profile/dto/UpdatePatientProfileRequest.java) | `person_id: int64`, `his_code: string`, `occupation: string`, `ethnicity: string`, `health_insurance_number: string`, `health_insurance_valid_until: date`, `emergency_contact_name_address: string`, `emergency_contact_phone: string` |
| [UpdatePersonProfileRequest](../../backend/src/main/java/com/example/drmayday/features/profile/dto/UpdatePersonProfileRequest.java) | `full_name: string`, `date_of_birth: date`, `gender: string`, `phone_number: string`, `province_city: string`, `ward_commune: string`, `address_line: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["profile"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra ngày sinh và số liên hệ."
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

Cache person và profile mở rộng riêng theo person_id. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

HIS mock chỉ đọc với bệnh nhân cùng chủ hoặc nhân viên được phân công. Không cho sửa trường do HIS cấp từ form chỉnh profile nếu nguồn dữ liệu đó được quản lý độc quyền bởi HIS.

Nếu PUT person thành công nhưng phần BHYT lỗi, hiển thị phần đã lưu và thử lại riêng phần lỗi. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bệnh nhân, nhân viên, hoàn tất đường đi “Hồ sơ → Hành chính → Bệnh nhân hoặc Nhân viên → Chỉnh sửa → Chi tiết”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Ngày sinh không ở tương lai, liên hệ 10 chữ số, person_id bằng người đang đăng nhập” → thấy “Kiểm tra ngày sinh và số liên hệ.” và không phát mutation.
- [ ] Nếu PUT person thành công nhưng phần BHYT lỗi, hiển thị phần đã lưu và thử lại riêng phần lỗi.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Sửa số liên hệ 9 chữ số → lỗi tại ô. PUT với person_id khác chủ → 403/3106.
- [ ] Tải profile gồm người và bệnh nhân; mất mạng giữa hai lần ghi → chỉ phần BE xác nhận có nhãn đã lưu.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
