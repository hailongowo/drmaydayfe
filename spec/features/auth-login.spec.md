# F01 · Login · auth-login

## 1. Metadata & Traceability

**Vai trò:** Mọi vai trò. **Ưu tiên đề xuất:** P0. **Phụ thuộc:** —.

TC3–5, XLSX 6–7, 2.pdf trong [danh mục nguồn](../00-overview.md). Controller liên quan: AuthController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [2.pdf](<../../docs/2.pdf>).

## 2. Scope & User Flows

Đăng nhập bằng số điện thoại, lỗi nhập liệu, chọn màn hình theo phiên, hết hạn và logout cả khi mất mạng.

Login → Trang chủ theo vai trò → Cài đặt → Đăng xuất.

Sai 3008 hoặc 3007 giữ màn login, cho nhập lại. Logout giữa lúc request profile đang chạy phải loại kết quả đến muộn.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| phone khớp `^(0\|\+84)[0-9]{9}$`, password có nội dung | Nhập số điện thoại hợp lệ và mật khẩu. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | Phiên hợp lệ → mở trang chủ theo claim role. Đăng xuất xóa back stack. |
| Empty | Hiện form trống với focus ở trường đầu. |
| Error | Nhập số điện thoại hợp lệ và mật khẩu. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Chỉ giữ JWT trong kho khóa; xóa token, navigation và toàn bộ cache ngay khi logout offline. Khi offline chỉ khôi phục phiên còn hạn, không xác thực lại bằng mật khẩu từ cache. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### AUTH_LOGIN · [MATCH]

POST `/api/v1/auth/login` · Excel dòng 6. Dùng phone/password và user_info đúng Excel. Biến thể email có mock riêng bên dưới.

Wire: [MATCH] `LoginRequest` → `LoginResponse`, 200 · public · [AuthController](../../backend/src/main/java/com/example/drmayday/features/auth/controller/AuthController.java).

```json
{
  "body": {
    "phone": "0900000041",
    "password": "Demo-only-41"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "token": "mock-session-41",
      "user_info": {
        "user_id": 41,
        "full_name": "Nguyễn An (QA)",
        "phone": "0900000041",
        "role_id": 4
      }
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 401 Unauthorized / 404 Not Found
- 1000: OK
- 2004: Invalid phone number format
- 3007: User account not found
- 3008: Password incorrect
```

### AUTH_LOGOUT · [MISMATCH]

POST `/api/v1/auth/logout` · Excel dòng 7. BE chỉ blacklist JWT. Gọi logout thật khi online, FE dọn ngay; BE bổ sung tháo binding FCM theo thiết bị.

Wire: [MISMATCH] `—` → `Void`, 200 · JWT · [AuthController](../../backend/src/main/java/com/example/drmayday/features/auth/controller/AuthController.java).

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công"
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 401 Unauthorized
- 1000: OK
- 3001: Invalid Token
- 3002: Token Expired
```

### [MISSING] POST `/api/v1/auth/email-login`

Hợp đồng mock đề xuất. Body `{email: string, password: string}`. Kiểu data `{token: string, user_info: {user_id: integer, full_name: string, phone: string, role_id: integer}}`. 

```json
{
  "body": {
    "email": "qa@example.invalid",
    "password": "Demo-only-41"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "token": "mock-session-41",
      "user_info": {
        "user_id": 41,
        "full_name": "Nguyễn An (QA)",
        "phone": "0900000041",
        "role_id": 4
      }
    }
  }
}
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [LoginRequest](../../backend/src/main/java/com/example/drmayday/features/auth/dto/LoginRequest.java) | `phone: string`, `password: string` |
| [LoginResponse](../../backend/src/main/java/com/example/drmayday/features/auth/dto/LoginResponse.java) | `token: string`, `user_info: UserInfo` |
| [UserInfo](../../backend/src/main/java/com/example/drmayday/features/auth/dto/LoginResponse.java) | `user_id: int64`, `full_name: string`, `phone: string`, `role_id: int64` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["auth-login"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Nhập số điện thoại hợp lệ và mật khẩu."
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

Chỉ giữ JWT trong kho khóa; xóa token, navigation và toàn bộ cache ngay khi logout offline. Khi offline hiển thị trạng thái cần kết nối cho thao tác xác thực. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Sai 3008 hoặc 3007 giữ màn login, cho nhập lại. Logout giữa lúc request profile đang chạy phải loại kết quả đến muộn. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Mọi vai trò, hoàn tất đường đi “Login → Trang chủ theo vai trò → Cài đặt → Đăng xuất”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “phone khớp `^(0\|\+84)[0-9]{9}$`, password có nội dung” → thấy “Nhập số điện thoại hợp lệ và mật khẩu.” và không phát mutation.
- [ ] Sai 3008 hoặc 3007 giữ màn login, cho nhập lại. Logout giữa lúc request profile đang chạy phải loại kết quả đến muộn.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Nhập sai định dạng → không gửi HTTP; sai mật khẩu → 401/3008; chưa có tài khoản → 404/3007. Cả hai trường hợp sau giữ nguyên số điện thoại và cho thử lại.
- [ ] Đăng nhập dưới từng role seed, mở lại app trong TTL rồi logout ở chế độ máy bay. Kill/mở lại và bấm tin cũ phải về màn công khai.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
