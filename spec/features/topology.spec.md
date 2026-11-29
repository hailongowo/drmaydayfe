# F23 · Chi nhánh · topology

## 1. Metadata & Traceability

**Vai trò:** Người dùng đọc, admin ghi. **Ưu tiên đề xuất:** P2. **Phụ thuộc:** F01.

4.pdf, XLSX 39–48 trong [danh mục nguồn](../00-overview.md). Controller liên quan: BranchController, DepartmentController, RoomController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [4.pdf](<../../docs/4.pdf>).

## 2. Scope & User Flows

Chi nhánh, khoa, phòng, lọc và chọn nơi khám, xử lý phụ thuộc khi sửa/xóa. CRUD quản trị thuộc Web Admin. Mobile remote đọc danh mục và chọn nơi khám. Bản QA mock giữ các thao tác quản trị để kiểm thử.

Chi nhánh → khoa/phòng → chọn nơi khám; admin tạo/sửa/xóa.

Chặn xóa chi nhánh cuối, phòng có phiên khám; không suy ra khoa từ branch_id.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Tên và địa chỉ chi nhánh bắt buộc; phòng cần chi nhánh hợp lệ | Nhập tên và chọn chi nhánh đang hoạt động. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | chọn nơi khám; admin tạo/sửa/xóa. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Nhập tên và chọn chi nhánh đang hoạt động. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache danh mục theo môi trường và filter branch_id. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### TOPOLOGY_SET_BRANCH · [MATCH]

POST `/api/v1/branches` · Excel dòng 39. name và address bắt buộc, phone tùy chọn.

Wire: [MATCH] `CreateBranchRequest` → `BranchResponse`, 201 · ADMIN · [BranchController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/BranchController.java).

```json
{
  "body": {
    "name": "Mẫu QA",
    "address": "Ghi nhận QA"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "branch_id": "1",
      "name": "Mẫu QA",
      "address": "Ghi nhận QA",
      "phone": "0900000041",
      "status": false
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 201 Created / 400 Bad Request
- 1001: Created successfully
```

### TOPOLOGY_GET_LIST_BRANCHES · [MATCH]

GET `/api/v1/branches` · Excel dòng 40. Danh sách trực tiếp trong data.

Wire: [MATCH] `—` → `List<BranchResponse>`, 200 · JWT · [BranchController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/BranchController.java).

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "branch_id": "1",
        "name": "Mẫu QA",
        "address": "Ghi nhận QA",
        "phone": "0900000041",
        "status": false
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
HTTP 200 OK
- 1000: OK
```

### TOPOLOGY_GET_BRANCH_DETAIL · [MATCH]

GET `/api/v1/branches/{id}` · Excel dòng 41. branch_id ở response là chuỗi.

Wire: [MATCH] `—` → `BranchResponse`, 200 · JWT · [BranchController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/BranchController.java).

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
      "branch_id": "1",
      "name": "Mẫu QA",
      "address": "Ghi nhận QA",
      "phone": "0900000041",
      "status": false
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
```

### TOPOLOGY_EDIT_BRANCH · [MATCH]

PUT `/api/v1/branches/{id}` · Excel dòng 42. status boolean, áp dụng các field gửi lên.

Wire: [MATCH] `EditBranchRequest` → `BranchResponse`, 200 · ADMIN · [BranchController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/BranchController.java).

```json
{
  "body": {
    "name": "Mẫu QA"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "branch_id": "1",
      "name": "Mẫu QA",
      "address": "Ghi nhận QA",
      "phone": "0900000041",
      "status": false
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 404 Not Found
- 1000: OK
```

### TOPOLOGY_DELETE_BRANCH · [MATCH]

DELETE `/api/v1/branches/{id}` · Excel dòng 43. Chặn chi nhánh cuối hoặc còn phụ thuộc; xử lý 2107/2102.

Wire: [MATCH] `—` → `Void`, 200 · ADMIN · [BranchController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/BranchController.java).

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
HTTP 200 OK / 400 Bad Request / 404 Not Found
- 1000: OK
```

### TOPOLOGY_SET_ROOM · [MATCH]

POST `/api/v1/rooms` · Excel dòng 44. Body tương thích Excel gồm branch_id chuỗi và name. Có thể thêm department_id chuỗi để gán phòng vào khoa cùng chi nhánh.

Wire: [MATCH] `CreateRoomRequest` → `RoomResponse`, 201 · ADMIN · [RoomController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/RoomController.java).

```json
{
  "body": {
    "name": "Mẫu QA",
    "branch_id": "1"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Tạo thành công",
    "data": {
      "room_id": "1",
      "branch_id": "1",
      "branch_name": "Ghi nhận QA",
      "name": "Mẫu QA"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
400/2003 · 401/3003 · 403/3102 · 404/2006 · 500/9999
```

### TOPOLOGY_GET_LIST_ROOMS · [MATCH]

GET `/api/v1/rooms` · Excel dòng 45. Có thể lọc bằng branch_id và department_id. Phòng chưa gán khoa vẫn xuất hiện khi không lọc department_id. DTO trả cả branch_name.

Wire: [MATCH] `—` → `List<RoomResponse>`, 200 · JWT · query `branch_id` · [RoomController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/RoomController.java).

```json
{
  "query": {
    "branch_id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "room_id": "1",
        "branch_id": "1",
        "branch_name": "Ghi nhận QA",
        "name": "Mẫu QA"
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
400/2003 · 401/3003 · 403/3102 · 404/2006 · 500/9999
```

### TOPOLOGY_GET_ROOM_DETAIL · [MATCH]

GET `/api/v1/rooms/{id}` · Excel dòng 46. Trả room_id, branch_id, branch_name, name và department_id khi phòng đã gán khoa.

Wire: [MATCH] `—` → `RoomResponse`, 200 · JWT · [RoomController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/RoomController.java).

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
      "room_id": "1",
      "branch_id": "1",
      "branch_name": "Ghi nhận QA",
      "name": "Mẫu QA"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
400/2003 · 401/3003 · 403/3102 · 404/2006 · 500/9999
```

### TOPOLOGY_EDIT_ROOM · [MATCH]

PUT `/api/v1/rooms/{id}` · Excel dòng 47. Sửa name, branch_id hoặc department_id. Gửi department_id: null để bỏ gán. Khi chuyển chi nhánh và bỏ qua department_id, phòng được bỏ gán khoa cũ. Chặn thay đổi liên kết nếu phòng đã có phiên khám.

Wire: [MATCH] `EditRoomRequest` → `RoomResponse`, 200 · ADMIN · [RoomController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/RoomController.java).

```json
{
  "body": {
    "name": "Mẫu QA"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "room_id": "1",
      "branch_id": "1",
      "branch_name": "Ghi nhận QA",
      "name": "Mẫu QA"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
400/2003 · 401/3003 · 403/3102 · 404/2006 · 500/9999
```

### TOPOLOGY_DELETE_ROOM · [MATCH]

DELETE `/api/v1/rooms/{id}` · Excel dòng 48. Chặn dependency 2105; biến thể phụ thuộc nhân sự của PDF ghi riêng.

Wire: [MATCH] `—` → `Void`, 200 · ADMIN · [RoomController](../../backend/src/main/java/com/example/drmayday/features/topology/controller/RoomController.java).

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
400/2003 · 401/3003 · 403/3102 · 404/2006 · 500/9999
```

### [MATCH] POST `/api/v1/departments`

ADMIN. Body `{branch_id: string, name: string, description?: string}`. Kiểu data `{department_id: string, branch_id: string, name: string, description: string}`.

```json
{
  "body": {
    "branch_id": "1",
    "name": "Mẫu QA",
    "description": "Mô tả mẫu"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "department_id": "1",
      "branch_id": "1",
      "name": "Mẫu QA",
      "description": "Mô tả mẫu"
    }
  }
}
```

### [MATCH] GET `/api/v1/departments`

JWT, hỗ trợ query branch_id tùy chọn. Kiểu data `array<{department_id: string, branch_id: string, name: string, description: string}>`.

```json
{
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "department_id": "1",
        "branch_id": "1",
        "name": "Mẫu QA",
        "description": "Mô tả mẫu"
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


### [MATCH] GET `/api/v1/departments/{id}`

JWT. Kiểu data `{department_id: string, branch_id: string, name: string, description: string}`.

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
      "department_id": "1",
      "branch_id": "1",
      "name": "Mẫu QA",
      "description": "Mô tả mẫu"
    }
  }
}
```

### [MATCH] PUT `/api/v1/departments/{id}`

ADMIN. Body `{branch_id: string, name: string, description?: string}`. Kiểu data `{department_id: string, branch_id: string, name: string, description: string}`.

```json
{
  "body": {
    "branch_id": "1",
    "name": "Mẫu QA",
    "description": "Mô tả mẫu"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "department_id": "1",
      "branch_id": "1",
      "name": "Mẫu QA",
      "description": "Mô tả mẫu"
    }
  }
}
```

### [MATCH] DELETE `/api/v1/departments/{id}`

ADMIN. Trả 200/1000. Khóa ngoại bỏ gán khoa cho các phòng liên quan và giữ nguyên phòng, chi nhánh, mã ID và phiên khám.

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


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [BranchResponse](../../backend/src/main/java/com/example/drmayday/features/topology/dto/BranchResponse.java) | `branch_id: string`, `name: string`, `address: string`, `phone: string`, `status: boolean` |
| [CreateBranchRequest](../../backend/src/main/java/com/example/drmayday/features/topology/dto/CreateBranchRequest.java) | `name: string`, `address: string`, `phone: string` |
| [CreateRoomRequest](../../backend/src/main/java/com/example/drmayday/features/topology/dto/CreateRoomRequest.java) | `branch_id: string`, `name: string`, `department_id?: string` |
| [EditBranchRequest](../../backend/src/main/java/com/example/drmayday/features/topology/dto/EditBranchRequest.java) | `name: string`, `address: string`, `phone: string`, `status: boolean` |
| [EditRoomRequest](../../backend/src/main/java/com/example/drmayday/features/topology/dto/EditRoomRequest.java) | `branch_id?: string`, `name?: string`, `department_id?: string \| null` |
| [RoomResponse](../../backend/src/main/java/com/example/drmayday/features/topology/dto/RoomResponse.java) | `room_id: string`, `branch_id: string`, `branch_name: string`, `name: string`, `department_id?: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["topology"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Nhập tên và chọn chi nhánh đang hoạt động."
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

Cache danh mục theo môi trường và filter branch_id. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Admin ghi chi nhánh/khoa/phòng. Tài khoản đã xác thực đọc danh mục dùng chung. Backend kiểm tra khoa thuộc chi nhánh khi gán phòng. Mỗi cây danh mục dùng cùng một nguồn. Remote dùng department_id để lọc phòng trong chi nhánh. Phòng cũ xuất hiện trong “Tất cả khoa” cho đến khi admin gán khoa.

Khoa mới hoặc khoa chuyển chi nhánh cần chi nhánh đang hoạt động. Tên khoa duy nhất trong chi nhánh. API trả 2108 khi không tìm thấy khoa, 2109 khi trùng tên khoa, 2110 khi chuyển khoa còn phòng, và 2111 khi khoa thuộc chi nhánh khác. Chi nhánh có khoa, phòng hoặc nhân viên trả 2102 khi xóa. Dữ liệu nhân viên hiện gán theo chi nhánh.

Áp dụng [migration F23](../../backend/sql/migrations/f23-topology.sql) trước khi khởi động backend mới với cơ sở dữ liệu hiện có. Migration trên PostgreSQL 16 giữ nguyên mã và quan hệ chi nhánh của phòng cũ. Các phòng này chưa được gán khoa. [Kiểm tra migration và khóa ngoại](../../backend/sql/tests/f23-topology.sql).

Chặn xóa chi nhánh cuối, phòng có phiên khám; không suy ra khoa từ branch_id. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Người dùng đọc, admin ghi, hoàn tất đường đi “Chi nhánh → khoa/phòng → chọn nơi khám; admin tạo/sửa/xóa”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Tên và địa chỉ chi nhánh bắt buộc; phòng cần chi nhánh hợp lệ” → thấy “Nhập tên và chọn chi nhánh đang hoạt động.” và không phát mutation.
- [ ] Chặn xóa chi nhánh cuối, phòng có phiên khám; không suy ra khoa từ branch_id.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Lọc danh sách phòng theo branch_id. Chuyển chi nhánh làm sạch phòng cũ trong form.
- [ ] Xóa chi nhánh cuối → 2107, xóa phòng đã có phiên → 2105; sau lỗi danh sách giữ nguyên.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
