# F22 · Chọn mẫu · dynamic-forms

## 1. Metadata & Traceability

**Vai trò:** Bệnh nhân/bác sĩ điền, admin thiết kế trên web. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F01,F07.

11.pdf, 5.pdf medrec08/10 trong [danh mục nguồn](../00-overview.md). Không có controller thực hiện các thao tác riêng của feature trong snapshot khảo sát. Nguồn API là 11.pdf tmpl01–05, sec01–03, ques01–03 và 5.pdf medrec08/10. API Design - IT4788.xlsx chỉ mô tả mô hình trong sheet tổng quan.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [11.pdf](<../../docs/11.pdf>).

## 2. Scope & User Flows

Mẫu → phần → câu → lựa chọn, điều kiện hiển thị, ảnh, phiên bản câu trả lời và phân quyền filled_by. CRUD thiết kế để tham chiếu tích hợp.

Chọn mẫu → phần theo filled_by → câu hỏi/option → lưu câu trả lời; web quản trị sửa cây.

Mẫu đổi phiên bản khi còn nháp: giữ nháp cũ để đối chiếu. Từ chối xóa mẫu đã dùng.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| Mã mẫu duy nhất, câu cha tồn tại, không cho vòng lặp điều kiện | Kiểm tra câu cha và thứ tự phần. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | lưu câu trả lời; web quản trị sửa cây. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra câu cha và thứ tự phần. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache theo template_id + version; đọc lịch sử bằng đúng bản mẫu. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### [MISSING] GET `/api/v1/medical-records/{id}/answers`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `array<{id: integer, medical_record_id: integer, answered_by: integer, created_at: string, updated_at: string, question_id: string, question_option_id: integer}>`. 5.pdf medrec08/10: question_id bắt buộc; question_option_id (integer), answer_text (string) hoặc answer_value (JSON object) theo loại câu. Upsert theo cặp hồ sơ/câu; trả count. Giữ phiên bản mẫu trong cache repository.

```json
{
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "id": 10,
        "medical_record_id": 61,
        "answered_by": 41,
        "created_at": "2026-11-25T02:00:00Z",
        "updated_at": "2026-11-25T02:00:00Z",
        "question_id": "Q_BIEU_HIEN",
        "question_option_id": 1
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


### [MISSING] PUT `/api/v1/medical-records/{id}/answers`

Hợp đồng mock đề xuất. Body `{answers: array<{question_id: string, question_option_id: integer}>}`. Kiểu data `{count: integer}`. 5.pdf medrec08/10: question_id bắt buộc; question_option_id (integer), answer_text (string) hoặc answer_value (JSON object) theo loại câu. Upsert theo cặp hồ sơ/câu; trả count. Giữ phiên bản mẫu trong cache repository.

```json
{
  "body": {
    "answers": [
      {
        "question_id": "Q_BIEU_HIEN",
        "question_option_id": 1
      }
    ]
  },
  "path": {
    "id": "61"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "count": 1
    }
  }
}
```

### [MISSING] POST `/api/v1/templates`

Hợp đồng mock đề xuất. Body `{code_template: string, name: string, description: string, version: string, is_active: string}`. Kiểu data `{code_template: string, name: string, description: string, version: string, is_active: string, created_at: string, updated_at: string}`. 11.pdf tmpl01–05: code_template và name bắt buộc khi tạo. version dạng chuỗi; trạng thái dùng "0"/"1". Quyền thiết kế áp dụng cho admin hoặc bác sĩ được cấp quyền, bệnh nhân chỉ đọc mẫu được gán.

```json
{
  "body": {
    "code_template": "QA_MAN",
    "name": "Phiếu mạn QA",
    "description": "Phiếu thử nghiệm",
    "version": "1.0",
    "is_active": "1"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "code_template": "QA_MAN",
      "name": "Phiếu mạn QA",
      "description": "Phiếu thử nghiệm",
      "version": "1.0",
      "is_active": "1",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

### [MISSING] GET `/api/v1/templates/all`

Hợp đồng mock đề xuất. Query `{is_active: string}`. Kiểu data `array<{code_template: string, name: string, description: string, version: string, is_active: string, created_at: string, updated_at: string}>`. 11.pdf tmpl01–05: code_template và name bắt buộc khi tạo. version dạng chuỗi; trạng thái dùng "0"/"1". Quyền thiết kế áp dụng cho admin hoặc bác sĩ được cấp quyền, bệnh nhân chỉ đọc mẫu được gán.

```json
{
  "query": {
    "is_active": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": [
      {
        "code_template": "QA_MAN",
        "name": "Phiếu mạn QA",
        "description": "Phiếu thử nghiệm",
        "version": "1.0",
        "is_active": "1",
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


### [MISSING] GET `/api/v1/templates/{id}`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{code_template: string, name: string, description: string, version: string, is_active: string, created_at: string, updated_at: string, sections: array<{section_id: string, template_id: string, title: string, order: string, is_required: string, filled_by: string, questions: array<{question_id: string, question_text: string, type_question: string, order: string, is_required: string, parent_question_id: string|null, show_if_answer: string|null, allow_image: string, options: array<{option_text: string, option_value: string, order: string, trigger_image_upload: string}>}>}>}`. 11.pdf tmpl01–05: code_template và name bắt buộc khi tạo. version dạng chuỗi; trạng thái dùng "0"/"1". Quyền thiết kế áp dụng cho admin hoặc bác sĩ được cấp quyền, bệnh nhân chỉ đọc mẫu được gán.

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
      "code_template": "QA_MAN",
      "name": "Phiếu mạn QA",
      "description": "Phiếu thử nghiệm",
      "version": "1.0",
      "is_active": "1",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z",
      "sections": [
        {
          "section_id": "10",
          "template_id": "QA_MAN",
          "title": "Triệu chứng",
          "order": "1",
          "is_required": "1",
          "filled_by": "patient",
          "questions": [
            {
              "question_id": "Q_BIEU_HIEN",
              "question_text": "Bạn có triệu chứng hôm nay?",
              "type_question": "radio",
              "order": "1",
              "is_required": "1",
              "parent_question_id": null,
              "show_if_answer": null,
              "allow_image": "0",
              "options": [
                {
                  "option_text": "Không",
                  "option_value": "khong",
                  "order": "1",
                  "trigger_image_upload": "0"
                }
              ]
            }
          ]
        }
      ]
    }
  }
}
```

### [MISSING] PUT `/api/v1/templates/{id}`

Hợp đồng mock đề xuất. Body `{code_template: string, name: string, description: string, version: string, is_active: string}`. Kiểu data `{code_template: string, name: string, description: string, version: string, is_active: string, created_at: string, updated_at: string}`. 11.pdf tmpl01–05: code_template và name bắt buộc khi tạo. version dạng chuỗi; trạng thái dùng "0"/"1". Quyền thiết kế áp dụng cho admin hoặc bác sĩ được cấp quyền, bệnh nhân chỉ đọc mẫu được gán.

```json
{
  "body": {
    "code_template": "QA_MAN",
    "name": "Phiếu mạn QA",
    "description": "Phiếu thử nghiệm",
    "version": "1.0",
    "is_active": "1"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "code_template": "QA_MAN",
      "name": "Phiếu mạn QA",
      "description": "Phiếu thử nghiệm",
      "version": "1.0",
      "is_active": "1",
      "created_at": "2026-11-25T02:00:00Z",
      "updated_at": "2026-11-25T02:00:00Z"
    }
  }
}
```

### [MISSING] DELETE `/api/v1/templates/{id}`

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

### [MISSING] POST `/api/v1/templates/{template_id}/sections`

Hợp đồng mock đề xuất. Body `{title: string, order: string, is_required: string, filled_by: string}`. Kiểu data `{section_id: string, template_id: string, title: string, order: string, is_required: string, filled_by: string}`. 11.pdf sec01–02: title/order bắt buộc khi tạo. filled_by nhận patient, doctor hoặc patdoc; khi đọc cây giữ điều kiện hiển thị của câu con.

```json
{
  "body": {
    "title": "Triệu chứng",
    "order": "1",
    "is_required": "1",
    "filled_by": "patient"
  },
  "path": {
    "template_id": "1"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "section_id": "10",
      "template_id": "QA_MAN",
      "title": "Triệu chứng",
      "order": "1",
      "is_required": "1",
      "filled_by": "patient"
    }
  }
}
```

### [MISSING] PUT `/api/v1/templates/sections/{id}`

Hợp đồng mock đề xuất. Body `{title: string, order: string, is_required: string, filled_by: string}`. Kiểu data `{section_id: string, template_id: string, title: string, order: string, is_required: string, filled_by: string}`. 11.pdf sec01–02: title/order bắt buộc khi tạo. filled_by nhận patient, doctor hoặc patdoc; khi đọc cây giữ điều kiện hiển thị của câu con.

```json
{
  "body": {
    "title": "Triệu chứng",
    "order": "1",
    "is_required": "1",
    "filled_by": "patient"
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "section_id": "10",
      "template_id": "QA_MAN",
      "title": "Triệu chứng",
      "order": "1",
      "is_required": "1",
      "filled_by": "patient"
    }
  }
}
```

### [MISSING] DELETE `/api/v1/templates/sections/{id}`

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

### [MISSING] POST `/api/v1/templates/sections/{section_id}/questions`

Hợp đồng mock đề xuất. Body `{question_id: string, question_text: string, type_question: string, order: string, is_required: string, parent_question_id: string|null, show_if_answer: string|null, allow_image: string, options: array<{option_text: string, option_value: string, order: string, trigger_image_upload: string}>}`. Kiểu data `{question_id: string, question_text: string, type_question: string, order: string, is_required: string, parent_question_id: string|null, show_if_answer: string|null, allow_image: string, options: array<{id: string, option_text: string, option_value: string, order: string, trigger_image_upload: string}>, section_id: string}`. 11.pdf ques01–02: question_id, question_text, type_question và order xác định câu. placeholder/help_text là string tùy chọn. Cờ "0"/"1" và order dạng chuỗi trên dây. show_if_answer là chuỗi JSON điều kiện, null cho câu gốc.

```json
{
  "body": {
    "question_id": "Q_BIEU_HIEN",
    "question_text": "Bạn có triệu chứng hôm nay?",
    "type_question": "radio",
    "order": "1",
    "is_required": "1",
    "parent_question_id": null,
    "show_if_answer": null,
    "allow_image": "0",
    "options": [
      {
        "option_text": "Không",
        "option_value": "khong",
        "order": "1",
        "trigger_image_upload": "0"
      }
    ]
  },
  "path": {
    "section_id": "1"
  },
  "http": 201,
  "response": {
    "code": "1001",
    "message": "Thành công",
    "data": {
      "question_id": "Q_BIEU_HIEN",
      "question_text": "Bạn có triệu chứng hôm nay?",
      "type_question": "radio",
      "order": "1",
      "is_required": "1",
      "parent_question_id": null,
      "show_if_answer": null,
      "allow_image": "0",
      "options": [
        {
          "id": "1",
          "option_text": "Không",
          "option_value": "khong",
          "order": "1",
          "trigger_image_upload": "0"
        }
      ],
      "section_id": "10"
    }
  }
}
```

### [MISSING] PUT `/api/v1/templates/questions/{id}`

Hợp đồng mock đề xuất. Body `{question_id: string, question_text: string, type_question: string, order: string, is_required: string, parent_question_id: string|null, show_if_answer: string|null, allow_image: string, options: array<{option_text: string, option_value: string, order: string, trigger_image_upload: string}>}`. Kiểu data `{question_id: string, question_text: string, type_question: string, order: string, is_required: string, parent_question_id: string|null, show_if_answer: string|null, allow_image: string, options: array<{id: string, option_text: string, option_value: string, order: string, trigger_image_upload: string}>, section_id: string}`. 11.pdf ques01–02: question_id, question_text, type_question và order xác định câu. placeholder/help_text là string tùy chọn. Cờ "0"/"1" và order dạng chuỗi trên dây. show_if_answer là chuỗi JSON điều kiện, null cho câu gốc.

```json
{
  "body": {
    "question_id": "Q_BIEU_HIEN",
    "question_text": "Bạn có triệu chứng hôm nay?",
    "type_question": "radio",
    "order": "1",
    "is_required": "1",
    "parent_question_id": null,
    "show_if_answer": null,
    "allow_image": "0",
    "options": [
      {
        "option_text": "Không",
        "option_value": "khong",
        "order": "1",
        "trigger_image_upload": "0"
      }
    ]
  },
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "question_id": "Q_BIEU_HIEN",
      "question_text": "Bạn có triệu chứng hôm nay?",
      "type_question": "radio",
      "order": "1",
      "is_required": "1",
      "parent_question_id": null,
      "show_if_answer": null,
      "allow_image": "0",
      "options": [
        {
          "id": "1",
          "option_text": "Không",
          "option_value": "khong",
          "order": "1",
          "trigger_image_upload": "0"
        }
      ],
      "section_id": "10"
    }
  }
}
```

### [MISSING] DELETE `/api/v1/templates/questions/{id}`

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


**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["dynamic-forms"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra câu cha và thứ tự phần."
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

Cache theo template_id + version; đọc lịch sử bằng đúng bản mẫu. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Admin và bác sĩ được cấp quyền thiết kế mới được sửa cây mẫu. Bệnh nhân chỉ xem mẫu đang áp dụng, ghi phần patient/patdoc của hồ sơ mình. Máy chủ phải kiểm filled_by trên từng câu khi upsert.

Mẫu đổi phiên bản khi còn nháp: giữ nháp cũ để đối chiếu. Từ chối xóa mẫu đã dùng. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bệnh nhân/bác sĩ điền, admin thiết kế trên web, hoàn tất đường đi “Chọn mẫu → phần theo filled_by → câu hỏi/option → lưu câu trả lời; web quản trị sửa cây”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “Mã mẫu duy nhất, câu cha tồn tại, không cho vòng lặp điều kiện” → thấy “Kiểm tra câu cha và thứ tự phần.” và không phát mutation.
- [ ] Mẫu đổi phiên bản khi còn nháp: giữ nháp cũ để đối chiếu. Từ chối xóa mẫu đã dùng.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Khi option cha đổi, câu con cập nhật tức thì, đáp án con ẩn không xuất hiện trong payload. Từ chối lưu cây có vòng lặp.
- [ ] Tải mẫu v1, mở offline, sau đó có v2. Lịch sử dùng v1, nháp chỉ di chuyển khi đã đối chiếu ID câu hỏi.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.
