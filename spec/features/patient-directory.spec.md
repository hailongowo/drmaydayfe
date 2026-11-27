# F06 · Tìm bệnh nhân · patient-directory

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ, nhân viên theo quyền. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F01,F03.

5.pdf tr. 5–11 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các nghiệp vụ chỉ có ở PDF/BA dùng hợp đồng đề xuất tại §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

Tìm theo tên/điện thoại, giới và năm sinh, phân trang, tạo bệnh nhân đến viện, chọn người trước khi mở hồ sơ.

Tìm bệnh nhân → bộ lọc → kết quả → chọn người hoặc tạo mới → mở hồ sơ.

Nhập một cận năm tìm đúng năm đó. Khi đổi từ khóa, hủy truy vấn cũ và về trang 1.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| min_year ≤ max_year nếu có cả hai; page và limit nguyên dương | Kiểm tra khoảng năm sinh và trang. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | mở hồ sơ. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra khoảng năm sinh và trang. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Chỉ cache trang đã mở theo bộ lọc và quyền bác sĩ. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### [MISSING] GET `/api/v1/doctor/patients`

Hợp đồng mock đề xuất. Query `{keyword: string, gender: string, min_year: integer, max_year: integer, page: integer, limit: integer}`. Kiểu data `array<{user_id: integer, full_name: string, phone: string, year_of_birth: integer, gender: string}>`. 5.pdf docpat01: mọi filter đều tùy chọn, mặc định page=1, limit=20. Mock đề xuất total_records dạng chuỗi ở cấp envelope; adapter trả tổng số nguyên cho màn danh sách.

```json
{
  "query": {
    "keyword": "An",
    "gender": "male",
    "min_year": 1998,
    "max_year": 1998,
    "page": 1,
    "limit": 1
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "total_records": "2",
    "data": [
      {
        "user_id": 41,
        "full_name": "Nguyễn An (QA)",
        "phone": "0900000041",
        "year_of_birth": 1998,
        "gender": "male"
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
  "total_records": "0",
  "data": []
}
```

Fixture phân trang với một bản/trang. Khóa 1, 2, 3 ứng với chỉ số trang trong request.

```json
{
  "1": {
    "code": "1000",
    "message": "Thành công",
    "total_records": "2",
    "data": [
      {
        "user_id": 41,
        "full_name": "Nguyễn An (QA)",
        "phone": "0900000041",
        "year_of_birth": 1998,
        "gender": "male"
      }
    ]
  },
  "2": {
    "code": "1000",
    "message": "Thành công",
    "total_records": "2",
    "data": [
      {
        "user_id": 42,
        "full_name": "Nguyễn An (QA)",
        "phone": "0900000041",
        "year_of_birth": 1998,
        "gender": "male"
      }
    ]
  },
  "3": {
    "code": "1000",
    "message": "Thành công",
    "total_records": "2",
    "data": []
  }
}
```


### [MISSING] POST `/api/v1/doctor/patients`

Hợp đồng mock đề xuất. Body `{full_name: string, phone: string, year_of_birth: integer, gender: string, password: string, career: string, ethnic: string, hamlet_address: string, commune_address: string, city_address: string, work_place: string, health_insurance_number: string, health_insurance_valid_until: string, next_of_kin_name: string, next_of_kin_phone: string}`. Kiểu data `{user_id: integer, full_name: string, phone: string, year_of_birth: integer, gender: string, role_id: integer, created_at: string, career: string, ethnic: string, hamlet_address: string, commune_address: string, city_address: string, work_place: string, health_insurance_number: string, health_insurance_valid_until: string, next_of_kin_name: string, next_of_kin_phone: string}`. 5.pdf docpat02: full_name/phone/password bắt buộc. gender (male/female/other), year_of_birth và các trường hành chính còn lại tùy chọn. Dùng account ID trả về để điều phối, resolve person_id trước khi tạo bệnh án.

```json
{
  "body": {
    "full_name": "Nguyễn An (QA)",
    "phone": "0900000041",
    "year_of_birth": 1998,
    "gender": "male",
    "password": "Demo-only-41",
    "career": "Khac",
    "ethnic": "Kinh",
    "hamlet_address": "Khu QA",
    "commune_address": "Xã QA",
    "city_address": "Hà Nội",
    "work_place": "Đơn vị QA",
    "health_insurance_number": "QA00001",
    "health_insurance_valid_until": "2026-12-31",
    "next_of_kin_name": "Liên hệ QA",
    "next_of_kin_phone": "0900000042"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "user_id": 41,
      "full_name": "Nguyễn An (QA)",
      "phone": "0900000041",
      "year_of_birth": 1998,
      "gender": "male",
      "role_id": 4,
      "created_at": "2026-11-25T02:00:00Z",
      "career": "Khac",
      "ethnic": "Kinh",
      "hamlet_address": "Khu QA",
      "commune_address": "Xã QA",
      "city_address": "Hà Nội",
      "work_place": "Đơn vị QA",
      "health_insurance_number": "QA00001",
      "health_insurance_valid_until": "2026-12-31",
      "next_of_kin_name": "Liên hệ QA",
      "next_of_kin_phone": "0900000042"
    }
  }
}
```


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["patient-directory"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra khoảng năm sinh và trang."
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

Chỉ cache trang đã mở theo bộ lọc và quyền bác sĩ. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Nhập một cận năm tìm đúng năm đó. Khi đổi từ khóa, hủy truy vấn cũ và về trang 1. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, nhân viên theo quyền, hoàn tất đường đi “Tìm bệnh nhân → bộ lọc → kết quả → chọn người hoặc tạo mới → mở hồ sơ”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “min_year ≤ max_year nếu có cả hai; page và limit nguyên dương” → thấy “Kiểm tra khoảng năm sinh và trang.” và không phát mutation.
- [ ] Nhập một cận năm tìm đúng năm đó. Khi đổi từ khóa, hủy truy vấn cũ và về trang 1.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Tìm theo một phần tên hoặc điện thoại. Thay bộ lọc trong khi trang cũ đang tải: kết quả cũ không được chèn vào.
- [ ] Hai bản ghi cùng tên nhưng khác ID phải dẫn vào đúng bệnh nhân được chọn; hết trang giữ nguyên bộ lọc.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
