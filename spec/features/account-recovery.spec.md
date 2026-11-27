# F02 · Đăng ký hoặc Quên mật khẩu · account-recovery

## 1. Metadata & Traceability

**Vai trò:** Khách, người dùng. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F01.

2.pdf tr. 5–7, 16–21, XLSX 8–10 trong [danh mục nguồn](../00-overview.md). Controller liên quan: AuthController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [2.pdf](<../../docs/2.pdf>).

## 2. Scope & User Flows

Tự đăng ký bệnh nhân, quên mật khẩu qua SMS, nhập mã, đặt lại và đổi mật khẩu.

Đăng ký hoặc Quên mật khẩu → SMS → Đặt lại → Login; đổi mật khẩu từ Cài đặt.

Mã hết hạn cho phép yêu cầu mã mới. Đổi thành công hủy phiên trên máy.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Mã SMS sáu chữ số, mật khẩu mới và xác nhận phải trùng | Kiểm tra mã xác nhận và hai lần nhập mật khẩu. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | Login; đổi mật khẩu từ Cài đặt. Hiện giá trị server đã xác nhận. |
| Empty | Hiện form trống với focus ở trường đầu. |
| Error | Kiểm tra mã xác nhận và hai lần nhập mật khẩu. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Không lưu mật khẩu, OTP hoặc body đăng ký. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### AUTH_FORGOT_PASSWORD · [MATCH]

POST `/api/v1/auth/forgot-password` · Excel dòng 8. Mã SMS lưu hash trong Redis theo tài khoản, TTL cấu hình. FE không nhận OTP trong body trả về.

Wire: [MATCH] `ForgotPasswordRequest` → `Void`, 200 · public · [AuthController](../../backend/src/main/java/com/example/drmayday/features/auth/controller/AuthController.java).

```json
{
  "body": {
    "phone": "0900000041"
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
- 2001: Missing required parameter
- 3007: User account not found
```

### AUTH_RESET_PASSWORD · [MATCH]

POST `/api/v1/auth/reset-password` · Excel dòng 9. Trả data={} khi đặt lại. Chỉ cho nhập mã đã nhận qua SMS.

Wire: [MATCH] `ResetPasswordRequest` → `Map<String, Object>`, 200 · public · [AuthController](../../backend/src/main/java/com/example/drmayday/features/auth/controller/AuthController.java).

```json
{
  "body": {
    "phone": "0900000041",
    "reset_token": "123456",
    "new_password": "QA-new-123",
    "confirm_password": "QA-new-123"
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
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
- 2001: Missing required parameter
- 2003: Invalid parameter value (Mã xác thực sai/hết hạn hoặc confirm_password không khớp new_password)
- 3007: User account not found
```

### AUTH_CHANGE_PASSWORD · [MATCH]

PUT `/api/v1/auth/change-password` · Excel dòng 10. Sai mật khẩu cũ → 401/3008. Sau thành công đóng phiên.

Wire: [MATCH] `ChangePasswordRequest` → `Void`, 200 · JWT · [AuthController](../../backend/src/main/java/com/example/drmayday/features/auth/controller/AuthController.java).

```json
{
  "body": {
    "current_password": "Demo-only-41",
    "new_password": "QA-new-123",
    "confirm_password": "QA-new-123"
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
HTTP 200 OK / 400 Bad Request / 401 Unauthorized
- 1000: OK
- 2003: Invalid parameter value (Mật khẩu xác nhận không khớp)
- 3008: Password incorrect (Mật khẩu cũ không chính xác)
```

### [MISSING] POST `/api/v1/auth/signup`

Hợp đồng mock đề xuất. Body `{full_name: string, phone: string, password: string, year_of_birth: integer, gender: string}`. Kiểu data `{user_id: integer, full_name: string, phone: string, gender: string, role_id: integer, created_at: string, is_active: integer}`. 2.pdf tr. 5–6: full_name/phone/password bắt buộc, mật khẩu ít nhất 6 ký tự; gender tùy chọn male/female/other. Trang mô tả thêm year_of_birth, mock tiếp nhận khi có.

```json
{
  "body": {
    "full_name": "Nguyễn An (QA)",
    "phone": "0900000041",
    "password": "Demo-only-41",
    "year_of_birth": 1998,
    "gender": "male"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "user_id": 41,
      "full_name": "Nguyễn An (QA)",
      "phone": "0900000041",
      "gender": "male",
      "role_id": 4,
      "created_at": "2026-11-25T02:00:00Z",
      "is_active": 1
    }
  }
}
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [ChangePasswordRequest](../../backend/src/main/java/com/example/drmayday/features/auth/dto/ChangePasswordRequest.java) | `current_password: string`, `new_password: string`, `confirm_password: string` |
| [ForgotPasswordRequest](../../backend/src/main/java/com/example/drmayday/features/auth/dto/ForgotPasswordRequest.java) | `phone: string` |
| [ResetPasswordRequest](../../backend/src/main/java/com/example/drmayday/features/auth/dto/ResetPasswordRequest.java) | `phone: string`, `reset_token: string`, `new_password: string`, `confirm_password: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["account-recovery"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra mã xác nhận và hai lần nhập mật khẩu."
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

Không lưu mật khẩu, OTP hoặc body đăng ký. Khi offline hiển thị trạng thái cần kết nối cho thao tác xác thực. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Mã hết hạn cho phép yêu cầu mã mới. Đổi thành công hủy phiên trên máy. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Khách, người dùng, hoàn tất đường đi “Đăng ký hoặc Quên mật khẩu → SMS → Đặt lại → Login; đổi mật khẩu từ Cài đặt”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Mã SMS sáu chữ số, mật khẩu mới và xác nhận phải trùng” → thấy “Kiểm tra mã xác nhận và hai lần nhập mật khẩu.” và không phát mutation.
- [ ] Mã hết hạn cho phép yêu cầu mã mới. Đổi thành công hủy phiên trên máy.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Đặt lại bằng mã sai/hết hạn → 400/2003. Hai mật khẩu khác nhau phải hiện lỗi ở ô xác nhận trước khi gửi.
- [ ] Nhập mã có số 0 đầu, giữ nguyên chuỗi; sau reset thành công thử lại token cũ trên route riêng, kỳ vọng 401.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
