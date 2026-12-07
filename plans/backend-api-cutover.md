# Kế hoạch chuyển mobile sang API chính thức của backend

Ngày 07/12/2026 · Đối chiếu `8f1e818` trước pull với `1ced4d3` sau pull.

## 1. Phạm vi và quyết định triển khai

- Dùng controller, DTO và quy tắc nghiệp vụ của phía backend làm hợp đồng cho bản phát hành. Mobile đổi adapter, kiểm tra quyền và điều chỉnh UI theo hợp đồng đó.
- Phân biệt mock trong `mobile/src/**/mock.ts` với API Spring đã tự bổ sung để mobile chạy remote. API Spring cũ có thể đang phục vụ dữ liệu thật. Việc gỡ API và việc gỡ fixture phải được thực hiện riêng.
- Với nghiệp vụ chưa có API chính thức tương đương, gỡ lời gọi cũ và ẩn đúng thao tác bị thiếu trong bản phát hành. Muốn đưa thao tác đó trở lại thì phía backend cung cấp hợp đồng mới và cả hai phía nghiệm thu trước khi bật.
- Giữ fixture mô phỏng hợp đồng chính thức nếu còn dùng trong unit test hoặc Maestro. Dọn fixture dành riêng cho thao tác đã bỏ sau khi thay các bài test tương ứng. Bản phát hành dùng nguồn remote, kể cả khi server báo lỗi. Luồng demo nội bộ hiện được điều khiển bởi `EXPO_PUBLIC_INTERNAL_FIXTURES` trong [nativeSession.ts](../mobile/src/nativeSession.ts).
- Xác định nguồn bằng lịch sử Git, code và xác nhận của nhóm backend. Commit `52511ff` và `d83c87a` giúp truy dấu phần bổ sung trước lần pull. Nhãn `[MISSING]` và `[MISMATCH]` trong [bản đối chiếu cũ](../spec/01-api-gap-and-mock-strategy.md) ghi tình trạng lúc lập spec. Dùng annotation và DTO ở `1ced4d3` để xác định hợp đồng hiện tại. [Tiến độ F02–F24](../drmayday-feature-progress.md) ghi các luồng đã nối và bằng chứng QA trước lần pull.
- Các đường dẫn dưới đây được viết tương đối so với `/api/v1`. Kết quả kiểm tra dựa trên mã nguồn. Cần xác nhận khi khởi động Spring và chạy HTTP trên QA. [HTTP mẫu của backend](../backend/api-requests.http) là nguồn tham khảo, vì mục test kích thích trong file mẫu vẫn có đường dẫn khác annotation hiện tại.

## 2. Những API cần thay, gỡ hoặc chuyển sang hợp đồng mới

### 2.1. 47 route trùng method và đường dẫn

Giữ cột **Controller đích**. Trước khi gỡ controller cũ, kiểm tra handler riêng, caller Spring, service dùng chung và dữ liệu hiện có. Ba cặp controller cùng tên `ExamController`, `AttachmentController`, `MedicineController` còn có nguy cơ trùng tên bean khi Spring quét package. Chỉ đổi tên bean sẽ vẫn để lại các mapping trùng.

| Tính năng | Route trùng | Controller cũ → Controller đích | Tác động cần xử lý khi gỡ |
|---|---|---|---|
| F08 Phiên khám | 4 · `GET/POST /exams`, `GET/PUT /exams/{id}` | `encounters.ExamController` → `medicalrecord.controller.ExamController` | Đổi mapper sang `exam_id`, `record_type`, `clinic_id`, `exam_date` và phân trang. `GET/PUT /exams/{id}/patient-follow-up` chỉ có ở controller cũ. |
| F09 Bệnh sử | 3 · `PUT /allergy-context`, `/previous-episodes`, `/infection-status` | `ClinicalHistoryController` → `MedicalRecordContextController` | Giữ ba thao tác theo DTO chính thức. Kiểm đọc lại từ chi tiết bệnh án, phân loại CAP/MAN, ghi chú cũ và danh sách thuốc trước khám. |
| F13 Đặc điểm sẩn phù | 4 · `GET/POST /wheal-characteristics`, `PUT/DELETE /wheal-characteristics/{id}` | `WhealCharacteristicsController` → `WhealCharacteristicController` | Đổi mapper danh mục, kiểm quyền admin và xóa mục đang được tham chiếu. Chuyển sửa/xóa chi tiết tổn thương sang `/lesion-details/{record_type}/{lesion_detail_id}` sau khi kiểm kiểu CAP/MAN. |
| F15 UAS7 | 7 · `GET /uas7-scores/eligibility`, `POST /uas7-scores`, `GET /uas7-scores/patient/{id}`, `GET/POST /patients/{id}/uas7-cycles`, `GET/PUT /uas7-cycles/{id}` | `DailyScoresController` → `Uas7Controller` | Đọc DTO mới cho đủ điều kiện, điểm và chu kỳ. Backend thêm `PUT /uas7-scores/{id}`. Ba route AAS7 nằm trong controller cũ và cần quyết định riêng. |
| F18 Danh mục thuốc | 5 · `GET/POST /medicines`, `GET/PUT/DELETE /medicines/{id}` | `prescription.controller.MedicineController` → `medicine.controller.MedicineController` | Đối chiếu `medicine_id` với mã thuốc trong đơn cũ, phân trang, lọc và tra thuốc đã kê. |
| F19 Tệp | 3 · `GET/POST /attachments`, `DELETE /attachments/{id}` | `features.attachments.AttachmentController` → `features.media.controller.AttachmentController` | Multipart chuyển sang `purpose_category` và `file_description`; response trả `file_url`. Route đọc nội dung cũ và ba route liên kết ảnh câu trả lời thuộc controller cũ. |
| F20 Tổn thương | 13 · 5 route `/lesion-episodes`, 4 `/lesion-locations`, 4 `/lesion-photos` | `LesionTrackingController` → `LesionEpisodeController`, `LesionLocationController`, `LesionPhotoController` | Đổi mapper query, DTO và enum. Ảnh dùng các trường mới như `captured_at` và `progression_stage`. `GET /lesion-photos/{id}/analysis` chỉ có ở controller cũ. |
| F24 Quản trị | 8 · `GET/POST /admin/users`, `GET/PUT/DELETE /admin/users/{id}`, `POST /admin/persons`, `POST /admin/patients`, `POST /admin/staff` | `AdminUserController` → `AdminController` | Đổi bộ lọc, phân trang `page_size` và payload. Chức năng phân công khoa/phòng ở `POST /admin/users/assign` chỉ có ở controller cũ. |

### 2.2. API đổi route, đổi hợp đồng hoặc trùng nghiệp vụ

| Tính năng | Mobile đang dùng hoặc hành vi cũ | Việc cần làm và tác động |
|---|---|---|
| F01 Đăng nhập | `POST /auth/login` gửi `phone`; mock có đăng nhập email | Gửi `login_identifier` và `password`; đọc `phone_number`, `person_id`, `role_name`, thông tin phiên và hạn JWT. Nếu bật username thì đổi nhãn và validation của ô nhập. API thật tra username trước, sau đó tra số điện thoại hợp lệ. Ẩn lựa chọn đăng nhập email riêng nếu sản phẩm chưa chấp nhận username dạng email. [Spec F01](../spec/features/auth-login.spec.md) · [DTO đăng nhập](../backend/src/main/java/com/example/drmayday/features/auth/dto/LoginRequest.java) |
| F02 Quên/đổi mật khẩu | `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` | Giữ ba thao tác, rà payload và mã lỗi mới. OTP giả chỉ dùng trong QA, kiểm số điện thoại và thay đổi phiên sau reset/đổi mật khẩu. Tự đăng ký xử lý tại mục 3. [Spec F02](../spec/features/account-recovery.spec.md) |
| F03 Hồ sơ cá nhân | Các route `/profile/person`, `/profile/patient`, `/profile/employee` | Giữ đọc/sửa theo role và DTO thật. Kiểm khóa trường do HIS quản lý, phân biệt mã tài khoản, mã người và mã HIS. Màn đọc riêng hồ sơ HIS xử lý tại mục 3. [Spec F03](../spec/features/profile.spec.md) |
| F07 Bệnh án | `POST /medical-records`; `GET /medical-records/by-patient/{id}/history`; bộ lọc `loai_benh_an`, `trang_thai` | Chuyển tạo/lịch sử sang `POST /patients/{patient_id}/medical-records`, `GET /patients/{patient_id}/medical-records/history`; bộ lọc dùng `record_type`, `status`. Map ID người bệnh, lịch sử theo exam và shape phân trang từ backend. Giữ danh sách, chi tiết, sửa, xóa trong phạm vi backend cho phép. Nhận ca, chốt và tóm tắt riêng xem mục 3. [Spec F07](../spec/features/medical-records.spec.md) |
| F09 Tiền sử bản thân | `PUT /medical-records/{record_id}/self-history` | Dùng `PUT /self-history` với `record_id` trong DTO. Backend còn có alias `/medical-records/self-history`; mobile chọn một route chính thức. Kiểm phân quyền đọc/ghi và khả năng xóa giá trị đã lưu theo DTO. [Spec F09](../spec/features/clinical-history.spec.md) |
| F10–F12 Sinh hiệu, khám, chẩn đoán | Các adapter dựa vào phiên khám hoặc chi tiết bệnh án cũ | Giữ thao tác được controller hiện tại hỗ trợ. Chuẩn hóa DTO sinh hiệu, cờ khám CAP/MAN, chẩn đoán và thông tin đọc lại. Sau đổi `/exams`, phải kiểm từng trường mà UI đọc trước khi lưu lại để tránh gửi dữ liệu mặc định đè giá trị cũ. [F10](../spec/features/vital-signs.spec.md) · [F11](../spec/features/exam-findings.spec.md) · [F12](../spec/features/diagnoses.spec.md) |
| F14 Test kích thích | CRUD `/provocation-test-types` và `/provocation-tests` | Chuyển danh mục sang `GET/POST /test-types`, `GET/PUT/DELETE /test-types/{id}`. Chuyển chuẩn bị và đọc phiên sang `GET/PUT /medical-records/{record_id}/exams/{exam_id}/stimulation-test-session`. Thêm kết quả qua `POST …/stimulation-test-session/results` với `items`, sửa/xóa từng kết quả qua `PUT/DELETE /stimulation-test-results/{id}`. Giữ chọn test, chuẩn bị, ngưỡng, đơn vị và NRS theo spec. UI phải chuyển từ một lần lưu cả phiên sang các bước lưu riêng, báo phần nào đã lưu và tải lại trước khi retry. Hoạt động liệt kê/xóa cả phiên theo API cũ xem mục 3. [Spec F14](../spec/features/provocation-tests.spec.md) · [Controller đích](../backend/src/main/java/com/example/drmayday/features/stimulation/controller/StimulationTestController.java) |
| F17–F18 Kết quả và đơn thuốc | `/lab-results`, `/prescriptions`, `GET/PUT /prescriptions/stop-instructions` | Giữ kết quả và kê đơn theo DTO/quyền mới; đổi ngừng thuốc sang `GET/PUT /stop-instructions`. Kiểm filter theo hồ sơ/phiên, kết quả đọc lại, ID thuốc, hướng dẫn cũ và lỗi khi thiếu dữ liệu. Chỉ định xét nghiệm là luồng riêng, xem mục 3. [F17](../spec/features/labs.spec.md) · [F18](../spec/features/prescriptions.spec.md) |
| F23 Phòng khám | `/rooms` với đơn vị chi nhánh → khoa → phòng | Dùng `GET/POST /branches/{branch_id}/clinics` và `GET/PUT/DELETE /clinics/{id}`. Cả hai triển khai dùng `ClinicRoom`; đổi selector F08 sang chi nhánh → phòng khám, map `clinic_id` và kiểm ID cũ. API mới hiện quản lý phòng theo chi nhánh, không có lọc/gán khoa như UI cũ. [Spec F23](../spec/features/topology.spec.md) |
| F24 Vai trò và quyền | `POST /roles/{id}/permissions`, tạo/xóa quyền, đọc quyền phiên, cây role | Dùng `PUT /roles/{role_id}/permissions` để thay tập quyền, đọc lại bằng GET và giữ DELETE từng liên kết. Dùng CRUD `/roles` theo DTO mới. `PUT /admin/users/{id}/role` gán vai trò; `PUT /admin/staff/{person_id}` cập nhật chi nhánh. Cần xác minh role ID dùng cho quyền hiện tại và tập quyền có tương đương khi thay `/permissions/me` bằng `GET /roles/{role_id}/permissions`; giữ trạng thái chưa xác minh quyền khi thiếu dữ liệu. [Spec F24](../spec/features/admin-users-rbac.spec.md) |

## 3. Tính năng sẽ giảm hoặc phải tạm ẩn khi chỉ dùng API chính thức

**Bản phát hành theo phạm vi này** sẽ giữ các thao tác có hợp đồng thay thế ở mục 2. Các dòng dưới đây ghi tác động riêng của việc ngừng dùng API tự bổ sung. Một số route cũ còn tồn tại trong cây mã sau pull; chúng chỉ mất khi chuyển sang phạm vi phát hành này và gỡ phần cũ.

| Tính năng | API của phần cũ và tình trạng | UI/sản phẩm sau khi cắt |
|---|---|---|
| **F02 · Tự đăng ký bệnh nhân** | `POST /auth/signup` đã bị bỏ ở `1ced4d3`. API admin tạo người/tài khoản/bệnh nhân cần quyền admin. | Ẩn đăng ký công khai. Người dùng mới nhận tài khoản do quản trị viên cấp; giữ đăng nhập và khôi phục mật khẩu. |
| **F03 · Xem hồ sơ HIS riêng** | `GET /patients/{id}/his-profile` đã bị bỏ. Hồ sơ nội bộ `/profile/*` vẫn có. | Ẩn tra cứu hồ sơ HIS theo mã người nếu chưa có thay thế. Vẫn hiển thị trường BHYT/HIS nào đọc được từ hồ sơ thật. Giữ trạng thái chưa liên kết; đồng bộ HIS/BHYT thật cần hợp đồng riêng. |
| **F04 · Sàng lọc công khai** | `POST /screenings/red-flags` thuộc controller đã có trước pull. Chưa thấy route mới thay tương đương. | Nếu backend không nhận quyền sở hữu route hiện tại, mất lưu sàng lọc ẩn danh phía server. Đánh giá việc giữ cảnh báo tại chỗ và nút gọi cấp cứu theo spec, tránh báo đã gửi hoặc đã lưu. [Spec F04](../spec/features/patient-triage.spec.md) |
| **F05 · Bệnh nhân tự khai** | `GET/POST /me/medical-records` và các API mẫu/câu trả lời là phần có từ trước pull. API tạo bệnh án theo bệnh nhân ở mục 2 cấp cho bác sĩ/admin. | Nếu bỏ cả hai API cũ, tạm ẩn tạo/gửi nháp A/B, xem lại nháp từ server, ảnh và chuyển hồ sơ sang pending. Màn bệnh án của bác sĩ vẫn có thể dùng API chính thức. [Spec F05](../spec/features/patient-intake.spec.md) |
| **F06 · Danh mục bệnh nhân của bác sĩ** | `GET/POST /doctor/patients` còn trong code trước pull. `/admin/patients` mới dành cho admin. | Nếu route cũ bị gỡ, bác sĩ mất luồng tìm/tạo bệnh nhân và đường vào bệnh án từ danh mục. Cần đường chọn bệnh nhân đúng quyền cho F07. [Spec F06](../spec/features/patient-directory.spec.md) |
| **F07 · Quy trình nhận/chốt ca và biểu mẫu phân loại** | `GET /medical-records/{id}/summary`, `POST …/accept`, `PUT …/completion` đã bị bỏ. `GET /medical-records/classify-questions` và `POST /medical-records/classify` còn từ phần cũ. | Dùng chi tiết chính thức cho dữ liệu tóm tắt có sẵn. Ẩn Nhận ca và Chốt kèm dặn dò nếu chưa có API với khóa nhận ca, quyền bác sĩ và chuyển trạng thái tương đương. Kiểm khả năng mở ca pending và gửi dặn dò trước khi phát hành luồng bác sĩ. Nếu bỏ phân loại cũ, mất bộ câu hỏi chọn mẫu và tích hợp F22 tương ứng. |
| **F08 · Theo dõi do bệnh nhân nhập** | `GET/PUT /exams/{id}/patient-follow-up` chỉ có ở controller cũ. Backend mới có ngày tái khám, tóm tắt, kế hoạch và dặn dò trong phiên. | Giữ xem thông tin tái khám từ phiên. Ẩn ghi tuân thủ, lý do, tác dụng phụ, đáp ứng, câu hỏi và ảnh đính kèm của bệnh nhân khi thiếu hợp đồng thay thế. [Spec F08](../spec/features/encounters-follow-up.spec.md) |
| **F12 · Hỗ trợ quyết định** | `GET /exams/{id}/decision-support` có từ phần cũ; tiến độ trước pull ghi chỉ đọc phân nhóm đã lưu. | Giữ hiển thị chẩn đoán được lưu qua API chính thức. Nếu bỏ route cũ thì ẩn panel phụ thuộc vào route này. |
| **F14 · Quản lý cả phiên test** | API đích có đọc/upsert theo cặp hồ sơ và phiên khám, cùng CRUD kết quả theo thiết kế mới. Không thấy route liệt kê phiên test độc lập hoặc xóa cả phiên tương đương. | Mở kết quả từ phiên khám MAN. Tạm ẩn nút xóa cả session và danh sách riêng nếu chưa có hợp đồng. Xóa từng kết quả theo quyền. |
| **F15 · AAS7** | `GET /aas7-scores/patient/{id}`, `POST /aas7-scores`, `PUT /aas7-scores/{id}` chỉ có ở `DailyScoresController` cũ. | Giữ UAS7, ẩn khu vực đọc/ghi AAS dựa vào ba route cũ. Ghi nhận form AAS còn chờ duyệt chuyên môn theo tiến độ. [Spec F15](../spec/features/daily-scores.spec.md) |
| **F16 · Hoạt động bệnh/PROMs** | `GET/PUT /activity-assessments`, `GET/PUT /proms` có từ phần cũ. Chưa thấy API thay thế trong lần pull. | Nếu gỡ, mất đọc/ghi đánh giá hoạt động và điểm UCT, AECT, ACT, DLQI, CU-Q2oL theo phiên. Giữ lịch sử UAS7 ở nơi có thể đọc từ nguồn mới. [Spec F16](../spec/features/activity-proms.spec.md) |
| **F17 · Chỉ định xét nghiệm** | `GET/POST /lab-requests` có từ phần cũ; backend mới sửa `/lab-results`. | Giữ phần gửi/đọc kết quả đã được backend hỗ trợ. Nếu gỡ route cũ, ẩn chỉ định và danh sách yêu cầu xét nghiệm. Tích hợp HIS là phạm vi riêng. |
| **F19 · Mở tệp cũ và ảnh trong câu trả lời** | `GET /attachments/{id}/content`, `POST /answer-images`, `GET /answer-images/{answer_id}`, `DELETE /answer-images/{id}` chỉ có ở controller cũ. | Upload/liệt kê/xóa theo kho mới. Chỉ bật xem ảnh khi URL hợp lệ và được kiểm soát truy cập. Ẩn gắn/gỡ và hiển thị ảnh câu trả lời F05/F22 nếu backend chưa thay thế ba route. Tệp upload trước đây cần chuyển dữ liệu hoặc cơ chế đọc do backend cung cấp. [Spec F19](../spec/features/attachments.spec.md) |
| **F20 · Trạng thái phân tích ảnh** | `GET /lesion-photos/{id}/analysis` thuộc controller cũ. API CRUD ảnh mới chưa có route phân tích tương đương. | Giữ theo dõi đợt/vị trí/ảnh và mốc tiến triển nếu qua nghiệm thu tệp. Ẩn trạng thái/kết quả phân tích khi thiếu dữ liệu thật; tiến độ cũ chưa có dịch vụ AI nhận ảnh và ghi kết quả. [Spec F20](../spec/features/lesion-tracking.spec.md) |
| **F21 · Inbox, push và deep link** | `/notifications*`, binding thiết bị, tùy chọn và worker Expo có từ phần cũ. | Nếu gỡ toàn bộ, mất inbox, trạng thái đã đọc, tùy chọn và push. Nếu giữ API được backend tiếp nhận, vẫn phải kiểm sự kiện tái khám/kết quả/đơn thuốc đến inbox và link mở đúng ID sau cutover. [Spec F21](../spec/features/push-notifications.spec.md) |
| **F22 · Mẫu động** | `/templates*` và `GET/PUT /medical-records/{id}/answers` là các route của phần cũ còn trong code. | Nếu gỡ, mất quản trị mẫu/phần/câu hỏi, snapshot mẫu và đọc/ghi câu trả lời. Ẩn đường vào từ F05/F07, giữ dữ liệu đã lưu để chuyển đổi hoặc khôi phục. [Spec F22](../spec/features/dynamic-forms.spec.md) |
| **F23 · Quản lý khoa và lọc phòng theo khoa** | `/departments` và `/rooms` cũ còn trong code. `/clinics` chính thức chỉ gắn chi nhánh. | Khi gỡ API cũ, ẩn CRUD khoa và chọn/lọc phòng theo khoa. Kiểm ảnh hưởng tới phân công nhân sự F24 và phòng mặc định của F08. |
| **F24 · Phân công và danh mục quyền** | `POST /admin/users/assign` còn ở controller cũ. `POST /permissions`, `DELETE /permissions/{id}`, `GET /permissions/me` đã bị bỏ. DTO role mới không có cấu trúc role cha như UI cũ. | Giữ cấp vai trò và cập nhật chi nhánh. Ẩn phân công khoa/phòng, tạo/xóa quyền danh mục và cây vai trò cha. Giữ xem/sửa quyền có sẵn, thêm/gỡ quyền trên role theo hợp đồng mới. Kiểm lại menu và quy tắc vào bệnh án vốn đọc quyền phiên. |

Với F04, F05, F06, F12, F16, chỉ định F17, F21 và F22, quyết định cần ghi trên từng route là **phía backend tiếp nhận hợp đồng hiện tại**, **cung cấp hợp đồng thay thế**, hoặc **gỡ thao tác khỏi bản phát hành**. Kế hoạch mặc định dùng phương án cuối khi chưa có API được backend xác nhận. Các thao tác có thay thế, như tạo bệnh án và tạo phiên khám, vẫn cần đi được qua UI thật sau khi ẩn phần không có API.

## 4. Thứ tự thực hiện và tiêu chí hoàn thành

### Bước 0 · Chốt danh mục API và chuẩn bị môi trường

1. Tạo nhánh triển khai từ `1ced4d3`. Ghi bảng method/path, quyền, query, DTO, kiểu ID, envelope, mã lỗi và caller. Đối chiếu controller/DTO với OpenAPI lấy từ backend QA sau khi dọn trùng, rồi rà fixture trong `spec/features`.
2. Chốt từng dòng mục 3 cho phạm vi phát hành. Ưu tiên xác nhận ba điểm chặn hành trình chính là cấp tài khoản, chọn bệnh nhân và xử lý bệnh án pending. Chốt cách xử lý dữ liệu lịch sử sẽ không còn màn hình để đọc.
3. Dùng QA riêng với PostgreSQL, Redis và local storage/MinIO. Sao lưu và phục hồi thử bản sao dữ liệu QA có bệnh án, ảnh, đơn, test, quyền và chu kỳ cũ. Kiểm cả DB mới từ `init.sql` và DB đã áp dụng migration trước pull.

### Bước 1 · Gỡ trùng backend theo từng nhóm

1. Chuyển các route ở mục 2.1 sang controller đích. Rà bean injection và service/repository dùng chung trước khi xóa mã. Với controller trộn nghiệp vụ, ví dụ `DailyScoresController` có cả UAS và AAS, tách quyết định cho từng handler theo mục 3.
2. Dọn cả các cặp trùng chức năng khác URL: `/provocation-test*`, `/rooms` và cấu hình `/departments` theo quyết định F23. Rà `SecurityConfig`, annotation quyền, OpenAPI và mọi job/trigger hay deep link còn dùng đường dẫn hoặc DTO cũ.
3. Khởi động Spring với application context đầy đủ. Nghiệm thu có một handler cho mỗi route đã chọn, không có bean trùng, OpenAPI khớp code. Chạy kiểm thử backend và smoke HTTP bằng tài khoản admin, bác sĩ, điều dưỡng và bệnh nhân theo đúng ma trận quyền.
4. Giữ schema và dữ liệu cũ trong đợt cắt API. Với F19, chuyển blob cũ từ `attachment_content` nếu có sang kho đích, giữ `attachment_id` và quan hệ ảnh nếu có thể. Đối soát số tệp, checksum, metadata và ảnh mẫu; kiểm URL từ thiết bị và quyền truy cập người dùng khác. Với dữ liệu F14, F15, F20, F23 và F24, so sánh bản ghi cũ được đọc qua API đích trước/sau chuyển và giữ liên kết gốc. [Migration backend](../backend/sql/migrations/)

### Bước 2 · Đổi mobile theo thứ tự phụ thuộc

1. **F01–F03, F24**. Sửa `auth`, `recovery`, `profile`, `admin-rbac` và cổng quyền trong `nativeSession.ts`/`App.tsx`. Chốt đăng nhập/đăng xuất, khôi phục mật khẩu, login ID, ID người bệnh và phân quyền trước khi mở màn lâm sàng.
2. **F23, F06–F09**. Chuyển selector phòng khám và luồng tìm/chọn bệnh nhân theo quyền được xác nhận. Đổi adapter `medical-records`, `encounters`, `clinical-history`; kiểm tạo bệnh án → tạo/mở phiên → đọc lại bệnh sử → lịch sử. Ẩn nhận/chốt ca và follow-up bệnh nhân theo quyết định mục 3.
3. **F10–F18**. Đổi payload và mapper sinh hiệu/khám/chẩn đoán, chi tiết tổn thương, test kích thích, UAS7, kết quả, đơn và ngừng thuốc. Kiểm đối chiếu ID của dữ liệu có từ trước. Cập nhật UI cho lưu theo nhiều bước ở F14, phân trang khi có và vùng hiển thị AAS/PROMs theo phạm vi đã chốt.
4. **F19–F22 và F04–F05**. Đổi upload và hiển thị ảnh sau khi kiểm kho đích, rồi nối ảnh tổn thương. Rà nút ảnh, form, nháp, inbox và deep link phụ thuộc vào route cũ; ẩn đúng tính năng và có trạng thái rõ cho link cũ. Bật lại phần được nhóm backend tiếp nhận sau khi chạy HTTP/E2E đạt.
5. Tìm toàn bộ route cũ trong `remote.ts`, repo, state, navigation, thông báo, mock và Maestro. Cập nhật test/fake theo DTO đích. Nếu đổi schema cache hoặc dữ liệu chờ đồng bộ, tăng phiên bản theo từng feature, giữ tách nguồn và tài khoản, xử lý nháp cũ rõ ràng. Không gửi lại mutation cho API đã gỡ hoặc dùng dữ liệu mock thay kết quả remote khi offline.

### Bước 3 · Nghiệm thu trước khi phát hành

| Nhóm | Tiêu chí nghiệm thu trên QA remote |
|---|---|
| Hợp đồng và quyền | Toàn bộ route giữ lại có test happy path và truy cập sai role/chủ. Bao phủ số vs chuỗi ID, phân trang, 401/403/404/409, body lỗi. Role menu đúng; backend tự kiểm quyền kể cả khi gọi trực tiếp. |
| Hành trình cốt lõi | Đăng nhập bằng số điện thoại và username nếu UI bật, đổi/khôi phục mật khẩu, bác sĩ chọn đúng bệnh nhân có account ID khác person ID, tạo/mở bệnh án và phiên CAP/MAN qua phòng khám mới, lưu và đọc lại các trường nghiệp vụ. |
| Lịch sử và thao tác ghi | Mở dữ liệu cũ trên bản sao DB, giữ điểm UAS và chu kỳ 7 ngày, mở test MAN và đơn cũ, lưu lần lượt từng kết quả test. Kiểm double tap, timeout sau khi server đã ghi, retry có tải lại, và trạng thái nửa chừng nếu một bước lưu thất bại. |
| Tệp và thông báo | Upload, mở ảnh cũ/mới, xóa có ràng buộc và từ chối tài khoản khác. Test F05/F22 có ảnh nếu còn bật. Nếu giữ F21, kiểm các trigger, token theo thiết bị và deep link khi phiên hợp lệ hoặc hết hạn. |
| Phần tạm ẩn | Không còn nút hoặc đường vào từ notification/deep link dẫn đến API đã bỏ. Người dùng vẫn xem được phần dữ liệu được hỗ trợ. Ghi thay đổi vào spec và ghi chú phát hành theo đúng quyết định mục 3. |
| Kiểm thử app | Chạy `npm --prefix mobile run check`; chạy các flow [Maestro](../.maestro/) remote liên quan trên Android và kiểm iOS theo acceptance criteria trong spec. Kiểm offline, logout và đổi tài khoản để phát hiện cache lẫn nguồn. Lưu bằng chứng HTTP và E2E. |

### Bước 4 · Phát hành và quay lui

1. Phát hành backend và mobile theo cặp hợp đồng đã nghiệm thu. Nếu còn bản mobile cũ đang hoạt động, xác định cách chuyển phiên bản trước khi xóa API mà bản đó cần. Hướng ưu tiên là nâng phiên bản ứng dụng hoặc dùng môi trường API chuyển tiếp do phía backend sở hữu.
2. Chạy thử theo nhóm người dùng QA, theo dõi lỗi khởi động, 401/403/404/405/409 theo route và luồng lỗi upload/đọc ảnh. Nếu lỗi ở đăng nhập, quyền, mở dữ liệu lịch sử hoặc phát sinh ghi sai hồ sơ, dừng triển khai.
3. Quay lui về cặp build mobile/backend đã chạy được cùng nhau. Đối soát dữ liệu đã ghi sau cutover, giữ bản sao DB và các object mới trước khi áp dụng bất kỳ phục hồi nào. Dọn migration, fixture và dữ liệu cũ trong đợt sau khi có bằng chứng không còn đọc hoặc ghi chúng.

## 5. Kết quả triển khai ngày 07/12/2026

Thay đổi nằm trên nhánh `backend-api-cutover`, tách từ `1ced4d3`. Backend giữ controller chính thức cho 47 cặp method/path đã trùng. Mobile đã chuyển các lời gọi có hợp đồng thay thế và giữ fixture cho kiểm thử nội bộ. Phạm vi ẩn trên remote theo mục 3. Các bảng và bản ghi nghiệp vụ cũ vẫn có thể dùng cho đối soát hoặc chuyển dữ liệu.

| Hành trình | Hành vi sau cutover |
|---|---|
| Tài khoản và hồ sơ | Dùng số điện thoại hoặc tên đăng nhập. Quản trị viên cấp tài khoản. Người dùng cập nhật hồ sơ và đổi/khôi phục mật khẩu theo quyền backend. Màn hồ sơ HIS riêng và tự đăng ký chỉ còn trong môi trường nội bộ. |
| Bệnh án và phiên khám | Bác sĩ có thể nhập mã người bệnh khi tạo hồ sơ. Chi nhánh xác định danh sách phòng khám. Tạo phiên CAP/MAN lưu cả dữ liệu phiên gốc và bản ghi cùng loại, nên các API khám chi tiết có thể dùng phiên mới. Nhận/chốt ca, tóm tắt, phân loại và luồng hẹn tái khám cũ đã ẩn. |
| Theo dõi lâm sàng | Giữ các trường sinh hiệu, khám, bệnh sử, chẩn đoán, kết quả xét nghiệm, UAS7, đơn thuốc và tổn thương có trong hợp đồng chính thức. Test kích thích ghi chuẩn bị phiên rồi thêm/sửa/xóa từng kết quả. Mobile yêu cầu đọc lại khi một lần lưu có thể đã ghi một phần. UAS7 phân biệt bệnh án mạn hợp lệ với chu kỳ có thể chấm hôm nay. [Migration UAS7](../backend/sql/migrations/backend-api-cutover-uas7.sql) khôi phục ràng buộc một điểm mỗi người bệnh mỗi ngày sau migration F15 cũ. Nếu có điểm trùng giữa các chu kỳ, migration dừng để đối soát trước khi đổi ràng buộc. |
| Đơn thuốc | Dùng ID bệnh án cho đơn mới và `/stop-instructions` cho ngừng thuốc. [Migration SQL](../backend/sql/migrations/backend-api-cutover-prescriptions.sql) cho phép đơn mới thiếu ID phiên, giữ khóa ngoại và ID phiên của đơn đã ghi. |
| Tệp và ảnh | Dùng multipart và `file_url` từ backend. Mobile chỉ tải ảnh từ cùng origin qua phiên đã xác thực. Upload, liệt kê, xóa và chặn người bệnh khác đã qua HTTP QA. Còn cần thử mở ảnh từ thiết bị với kho đích. |
| Quản trị | Giữ cấp/đổi vai trò, quyền trên vai trò và cập nhật chi nhánh nhân viên. Phòng khám thuộc chi nhánh. Gán khoa/phòng, tạo hoặc xóa quyền danh mục và cây phân cấp vai trò cũ đã ẩn. |

### Kiểm tra đã chạy

- Spring khởi động với cấu hình QA PostgreSQL 16 và Redis. OpenAPI có 74 đường dẫn. Danh mục đối chiếu có các route chính thức và bỏ các route đã nghỉ.
- Maven với JDK 25 trên database kiểm thử riêng đạt 965 bài. Bộ HTTP trên backend đang chạy đạt 41 bước với tài khoản tổng hợp, gồm từ chối sai quyền, cấp người/tài khoản, cập nhật chi nhánh, bệnh án và phiên CAP/MAN, bệnh sử, test kích thích, đơn thuốc, tệp và UAS7.
- `npm.cmd --prefix mobile run check` đạt TypeScript và 324 bài test mobile. 15 phép kiểm thử gọi backend QA bằng adapter TypeScript đã qua. Đã cập nhật kịch bản Maestro remote cho hồ sơ, mật khẩu, chi nhánh/phòng khám, quản trị và đường vào các tính năng đã ẩn. APK debug đã build và chạy trên Pixel_8 với backend QA. Hai luồng Maestro đã đạt. Luồng thứ nhất kiểm đăng nhập bằng tên tài khoản, đăng xuất và trạng thái ẩn tự đăng ký, sàng lọc. Luồng thứ hai kiểm mở danh sách chi nhánh, tải phòng khám từ backend và xác nhận phòng khám đã chọn.

### Điều kiện còn lại để phát hành

1. Nghiệm thu mở ảnh qua URL cùng origin có xác thực trên thiết bị. Kiểm kê blob trong `attachment_content` trên bản sao dữ liệu thật, chuyển sang kho đích theo ID, đối soát số tệp, checksum và quyền truy cập. Môi trường local hiện sinh URL kho riêng, nên kiểm tra upload qua HTTP chưa chứng minh thiết bị mở được ảnh.
2. Kiểm dữ liệu lịch sử từ bản sao dữ liệu đang dùng, nháp ngoại tuyến và nâng cấp từ bản app cũ. Các thay đổi schema mới chỉ được áp dụng trên cơ sở dữ liệu QA. Chạy các migration đơn thuốc và UAS7 trên bản sao trước khi đưa cặp build backend/mobile vào phát hành. Migration UAS7 đã chạy hai lần liên tiếp trên QA sau khi áp dụng migration F15 cũ. Ca kiểm tra có điểm trùng đã dừng đúng lỗi và rollback giữ dữ liệu QA. Kiểm tra trùng theo người bệnh và ngày trước khi phát hành.
3. Mở rộng nghiệm thu UI remote trên Android và chạy bộ nghiệm thu trên iOS, gồm mở/tạo bệnh án, mở phiên, đổi tài khoản, mất mạng và quyền theo vai trò. Áp dụng bước 4 sau khi các luồng này và kiểm tra kho ảnh đạt.
