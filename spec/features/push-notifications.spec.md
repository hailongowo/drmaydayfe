# F21 · Xin quyền · push-notifications

## 1. Metadata & Traceability

**Vai trò:** Người dùng đã đăng nhập. **Ưu tiên đề xuất:** P0. **Phụ thuộc:** F01.

TC7, 10.pdf, XLSX 115–118 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [10.pdf](<../../docs/10.pdf>).

## 2. Scope & User Flows

Đăng ký thiết bị, quyền nhận/âm thanh, tin đến, hộp thư, đánh dấu đọc, xóa, định tuyến và tháo liên kết thiết bị.

Xin quyền → đăng ký token → inbox → mở tin → đến bản ghi hoặc quay lại hộp thư.

Cùng một tin đến qua push và refresh chỉ có một dòng. Sau logout không mở lại dữ liệu từ notification cũ.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| fcm_token không rỗng, device_type đúng nền tảng | Chưa đăng ký được thiết bị nhận tin. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | đến bản ghi hoặc quay lại hộp thư. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Chưa đăng ký được thiết bị nhận tin. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache inbox, xóa binding local và nội dung tin khi logout. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### NOTIFICATIONS_SET_DEVTOKEN · [MISSING]

POST `/api/v1/notifications/token` · Excel dòng 115. Đăng ký cặp fcm_token/device_type cho tài khoản từ JWT. Thiếu token → 400/9101. Schema J115/K115, lỗi M115.

**Request theo thiết kế**

```text
Header:
- Authorization: string (Header: Truyền Bearer Token xác thực) [O]
- Content-Type: string (Header: Mặc định application/json) [O]

Body:
- fcm_token: string (Chuỗi token FCM của thiết bị) [O]
- device_type: string (Loại thiết bị - VD: "android", "ios", "web") [O]
```

**Response theo thiết kế**

```text
code: string (1001: Thành công) [O]
message: string (Đăng ký Token thành công) [O]
data: object (Chi tiết bản ghi token vừa lưu) [O]:
  - id: string (ID của bản ghi FCM Token)
  - user_id: string (ID người dùng sở hữu token)
  - fcm_token: string (Chuỗi FCM Token)
  - device_type: string (Loại thiết bị đăng ký)
  - created_at: string (Thời điểm đăng ký)
  - updated_at: string (Thời điểm cập nhật)
```

```json
{
  "body": {
    "fcm_token": "mock-ios-41",
    "device_type": "ios"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "id": "1",
      "user_id": "41",
      "fcm_token": "mock-ios-41",
      "device_type": "ios",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request
- 1001: Created successfully
- 9101: FCM token is required
```

### NOTIFICATIONS_GET_NOTIFICATION · [MISSING]

GET `/api/v1/notifications/` · Excel dòng 116. Page/limit, sort mới nhất, mỗi tin có reference_id. Fixture trang cuối và hộp thư trống ở dưới. Schema J116/K116, lỗi M116.

**Request theo thiết kế**

```text
Header:
- Authorization: string (Header: Truyền Bearer Token xác thực) [O]

Query:
- page: string (Query: Số trang hiện tại - VD: "1") [X]
- limit: string (Query: Số lượng bản ghi trên một trang - VD: "20") [X]
```

**Response theo thiết kế**

```text
code: string (1000: Thành công) [O]
message: string (Thông báo kết quả) [O]
data: array (Mảng chứa danh sách các thông báo) [O]:
  - id: string (ID của thông báo)
  - user_id: string (ID người nhận thông báo)
  - title: string (Tiêu đề thông báo)
  - body: string (Nội dung chi tiết thông báo)
  - type: string (Loại thông báo - VD: "appointment", "lab_result", "general")
  - avatar: string (URL ảnh đại diện cho thông báo)
  - reference_id: string (ID của bản ghi liên quan: đơn thuốc, xét nghiệm...)
  - is_read: string (Trạng thái đọc - "0": chưa đọc, "1": đã đọc)
  - created_at: string (Thời gian tạo thông báo)
  - updated_at: string (Thời gian cập nhật)
```

```json
{
  "query": {
    "page": 1,
    "limit": 1
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "id": "1",
        "user_id": "41",
        "title": "Có cập nhật",
        "body": "Mở ứng dụng để xem",
        "type": "lab_result",
        "avatar": "",
        "reference_id": "82",
        "is_read": "0",
        "created_at": "2026-11-25T02:00:00Z",
        "updated_at": "2026-11-25T02:00:00Z"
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

Fixture phân trang với một bản/trang. Khóa 1, 2, 3 ứng với chỉ số trang trong request.

```json
{
  "1": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "id": "1",
        "user_id": "41",
        "title": "Có cập nhật",
        "body": "Mở ứng dụng để xem",
        "type": "lab_result",
        "avatar": "",
        "reference_id": "82",
        "is_read": "0",
        "created_at": "2026-11-25T02:00:00Z",
        "updated_at": "2026-11-25T02:00:00Z"
      }
    ]
  },
  "2": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "id": "2",
        "user_id": "41",
        "title": "Có cập nhật",
        "body": "Mở ứng dụng để xem",
        "type": "lab_result",
        "avatar": "",
        "reference_id": "82",
        "is_read": "0",
        "created_at": "2026-11-24T02:00:00Z",
        "updated_at": "2026-11-24T02:00:00Z"
      }
    ]
  },
  "3": {
    "code": "1000",
    "message": "Thành công",
    "data": []
  }
}
```


Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 401 Unauthorized
- 1000: OK
```

### NOTIFICATION_SET_READ_NOTIFICATION · [MISSING]

PUT `/api/v1/notifications/{id}/read` · Excel dòng 117. Đánh dấu một tin đã đọc, is_read dạng chuỗi. Đọc lại không được nhân đôi tin. Schema J117/K117, lỗi M117.

**Request theo thiết kế**

```text
Header:
- Authorization: string (Header: Truyền Bearer Token xác thực) [O]

Path:
- id: string (Path: ID của thông báo cần đánh dấu đã đọc) [O]
```

**Response theo thiết kế**

```text
code: string (1000: Thành công) [O]
message: string (Thông báo: Đã đánh dấu đọc) [O]
data: object (Chi tiết bản ghi thông báo sau khi cập nhật) [O]:
  - id: string
  - user_id: string
  - title: string
  - body: string
  - type: string
  - avatar: string
  - reference_id: string
  - is_read: string (Trạng thái đọc - Chuyển thành "1")
  - created_at: string
  - updated_at: string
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
    "data": {
      "id": "1",
      "user_id": "41",
      "title": "Có cập nhật",
      "body": "Mở ứng dụng để xem",
      "type": "lab_result",
      "avatar": "",
      "reference_id": "82",
      "is_read": "1",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
- 9102: Notification not found
```

### NOTIFICATION_DELETE_NOTIFICATION · [MISSING]

DELETE `/api/v1/notifications/{id}` · Excel dòng 118. Xóa đúng tin của người hiện tại rồi cập nhật inbox. Schema J118/K118, lỗi M118.

**Request theo thiết kế**

```text
Header:
- Authorization: string (Header: Truyền Bearer Token xác thực) [O]

Path:
- id: string (Path: ID của thông báo cần xóa) [O]
```

**Response theo thiết kế**

```text
code: string (1000: Thành công) [O]
message: string (Thông báo: Xóa thông báo thành công) [O]
data: object (Object rỗng {}) [X]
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
HTTP 200 OK / 404 Not Found
- 1000: OK
```

### [MISSING] GET `/api/v1/notifications/preferences`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{push_enabled: boolean, sound_enabled: boolean}`. 

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "push_enabled": true,
      "sound_enabled": false
    }
  }
}
```

### [MISSING] PUT `/api/v1/notifications/preferences`

Hợp đồng mock đề xuất. Body `{push_enabled: boolean, sound_enabled: boolean}`. Kiểu data `{push_enabled: boolean, sound_enabled: boolean}`. 

```json
{
  "body": {
    "push_enabled": true,
    "sound_enabled": false
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "push_enabled": true,
      "sound_enabled": false
    }
  }
}
```

### [MISSING] DELETE `/api/v1/notifications/installations/{id}`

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


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["push-notifications"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Chưa đăng ký được thiết bị nhận tin."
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

Cache inbox, xóa binding local và nội dung tin khi logout. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

**Payload push đề xuất:** `{"notification_id":"1","type":"lab_result","reference_id":"82"}`. Khi app ở nền, hệ điều hành hiển thị thông điệp chung. Khi người dùng bấm mở, kiểm tra session và quyền sở hữu trước khi điều hướng. Khi đang mở app, hiện banner một lần theo notification_id. Đăng ký lại token khi nhà cung cấp xoay token. Xem [cấu hình FCM/APNs và nghiệm thu](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Cùng một tin đến qua push và refresh chỉ có một dòng. Sau logout không mở lại dữ liệu từ notification cũ. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Người dùng đã đăng nhập, hoàn tất đường đi “Xin quyền → đăng ký token → inbox → mở tin → đến bản ghi hoặc quay lại hộp thư”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “fcm_token không rỗng, device_type đúng nền tảng” → thấy “Chưa đăng ký được thiết bị nhận tin.” và không phát mutation.
- [ ] Cùng một tin đến qua push và refresh chỉ có một dòng. Sau logout không mở lại dữ liệu từ notification cũ.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Gửi từ FCM/APNs thật đến từng thiết bị ở foreground, background và sau cold start. Bấm vào tin mới → kiểm phiên → đúng kết quả/đơn.
- [ ] Đăng nhập cùng tài khoản trên hai máy, logout offline máy A. Tin đến muộn không lộ dữ liệu ở A; B vẫn nhận. Từ chối quyền vẫn đọc được inbox.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
