# DrMayDay · Kiến trúc mobile

Đề xuất kỹ thuật ngày 14/12/2026, chưa khởi tạo ứng dụng. Bắt đầu từ [kế hoạch](implementation-plan.md), [đồ thị](task-dependencies.md) và [rủi ro](technical-risks.md). Đối chiếu [stack](technology-stack.md), [Expo Go](expo-go-compatibility.md), [thư mục](project-structure.md), [HTTP](api-integration-architecture.md), [UI](design-system-architecture.md), [kho SVG](../assets/svg/README.md) và [kiểm thử](testing-strategy.md).

## Căn cứ và phạm vi

Đã đối chiếu [tổng quan](../frontend-specification/frontend-specification.md), [63 mục](../frontend-specification/feature-scope.md), [luồng](../frontend-specification/adjusted-user-flows.md), [18 màn](../frontend-specification/screen-inventory.md), [navigation](../frontend-specification/navigation-specification.md), [quyền](../frontend-specification/permission-matrix.md), [hành động](../frontend-specification/api-mapping.md), [134 API](../frontend-specification/api-capability-matrix.md), [gap](../frontend-specification/gap-analysis.md), [component](../frontend-specification/component-inventory.md), [mobile](../frontend-specification/mobile-requirements.md). Chỉ F01–39, gồm 28 đầy đủ, 4 cục bộ và 7 giới hạn tại G03/04/22/23/27/29/39. F40–63 không có route, nút, query hoặc task.

Nguồn trong docs đã đọc theo nội dung liên quan gồm [UI](../DrMayDay-Mobile-UI.html), [tiêu chí](../tieuchi.txt), Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx, Giao_dien_Benh_nhan_BA_man_chot.docx, Thiet_ke_giao_dien_Bac_si_BA_man_chot.docx, Bang_bien_Bac_si_v2.docx, Mobile_app_mockup_slide_deck 2.pptx.pdf và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Dùng văn bản trích từ Office/PDF để đối chiếu, theo luồng đã điều chỉnh khi mockup rộng hơn phạm vi.

[API chính thức](../../backend/API_SPECIFICATION.md) quyết định wire contract. Đối chiếu tĩnh 134/134 method/path với ma trận. Đọc cấu hình backend README, pom, Maven wrapper, Dockerfile, compose, .env.example, application.yml và kiểm tra chọn lọc AuthServiceImpl, LoginResponse, MedicalRecordController, AttachmentServiceImpl. mobile chỉ có .gitignore. Không suy từ API quản trị sang quyền mobile.

## Ranh giới module

```mermaid
flowchart TD
  Entry[Router entry và providers] --> Nav[Layout và guard]
  Entry --> Session[Session coordinator]
  Nav --> Screen[Feature screens]
  Nav --> Policy[Policy thuần]
  Screen --> Hook[Hook và reducer của feature]
  Screen --> UI[Shared UI]
  UI --> Tokens[Design tokens]
  Hook --> Policy
  Hook --> Query[Cache theo phiên]
  Hook --> Repo[Endpoint và mapper]
  Hook --> Device[Platform adapters]
  Repo --> Client[HTTP và decoder]
  Client --> Port[Session port]
  Session --> Port
  Session --> Device
  Session --> Auth[Auth transport công khai]
  Auth --> Raw[Raw fetch]
  Client --> Raw
```

Mũi tên là chiều phụ thuộc. Entry tiêm implementation vào port. A05 đi raw để không gọi lại interceptor. Cache nhận hàm load, không import repository. Screen chọn UI theo view model, hook giữ điều kiện F và gọi endpoint. Kiểm tra quyền thuần dùng chung trước điều hướng, dựng action và gửi request. Backend quyết định cuối. Không nhân đôi feature theo vai trò.

## Điều hướng và tham số

Dùng [Protected routes](https://docs.expo.dev/router/advanced/protected/) trong Stack gốc. Entry index là T. Đổi generation thì unmount cây riêng và tạo navigator mới. Chặn URL ngoài vào dữ liệu ngay khi xử lý intent và kiểm lại nguồn điều hướng trong bộ nhớ, kể cả khi ứng dụng đang mở. Không lưu navigation state xuống đĩa. Khi guard sai chủ động replace về cha hợp lệ, không phụ thuộc hành vi mặc định của Router.

|Nhóm|Route và kiểu params theo ID trong inventory|
|---|---|
|Public Stack|T Alert, L Login, R Register, F Recovery đều undefined. L mở R/F và quay lại L|
|Patient Tabs|J Diary stack → E DailyEntry {cycleId: Id, scoreId?: Id} hoặc G. H History stack → V/Q/G. A Account. J/H/A undefined|
|Doctor Tabs|D Records undefined → W Workspace {recordId: Id}. W → G/V/X/Q. A Account undefined|
|Dùng chung trong stack gọi|V Visit {recordId: Id, examId: Id}. Q Prescriptions và G Gallery {recordId: Id}. Chỉ N từ G → C Capture {recordId: Id, episodeId: Id, locationId: Id}|
|Chỉ B|X VisitForm {recordId: Id, examId?: Id} từ W/V. Y Vitals và O TestSession {recordId: Id, examId: Id} từ V. Z PrescriptionForm {recordId: Id, prescriptionId?: Id} từ Q|

Dùng typed routes và một bảng RouteParams nội bộ, wrapper tạo href với đầy đủ group cha. Id là string đã chuẩn hóa theo schema endpoint, từ chối mảng, rỗng, số âm, tràn và ID lạ. Không truyền DTO, chủ phiên, token, ảnh, câu trả lời hay cờ cấp quyền. Thiếu ID tùy chọn chỉ cho tạo từ action tạo rõ ràng. Guard kiểm tra cha trong cache hiện hành. H/J mất cha về H/J, B về D. Đổi record hủy con và sheet. W giữ offset theo record và thẻ A/B/D/C, CAP ẩn D, D nội bộ mở G rồi trả về đúng thẻ.

Modal nội bộ cho cảnh báo và xác nhận gọi T, chỉnh A/W, thêm đợt/vị trí G, xem ảnh, bỏ sửa và thay bảng Z. Android ưu tiên bàn phím → Modal.onRequestClose → bước số của F → pop → tab chính → hệ điều hành. Đóng xác nhận T giữ cảnh báo. iOS dùng cùng kiểm tra dirty cho nút và vuốt, tắt gesture khi bẩn/bận và cho hủy qua nút có xác nhận. Đổi hoặc chạm lại tab cũng kiểm tra trước khi rời hoặc về đầu. Không cản reset bảo mật. X mới replace V, sửa X/Y/O pop về V, Z về Q, E về J, C về G. Không phát lại ghi khi focus.

## Phát triển và nghiệm thu F14

Sau P42, [điều kiện kỹ thuật P51](testing-strategy.md#kiểm-soát-p51) cho phép phát triển riêng tab A với A12/A13 theo tài khoản hiện tại. Việc tách lịch không thay cây route, quyền hay cổng T. Khi thiếu G04, chỉ kiểm nhánh N bằng test cô lập trong phạm vi được phép. Không tạo lối vào N qua nhân viên, URL hoặc dữ liệu giả trong ứng dụng.

P43 đã nghiệm thu theo G04, M01 và các AC sàng lọc. P51 đã nghiệm thu F14 cho N và B. Các phiếu Phase 6 bắt đầu theo phụ thuộc. P71 và P72 giữ các điều kiện này đến khi [xét phát hành](task-dependencies.md).

## Phiên và dữ liệu

|Loại|Nơi giữ, cập nhật và kết thúc|
|---|---|
|Server|Cache RAM theo generation, tài khoản và vai trò. Hook subscribe snapshot bất biến. Ghi thành công làm mới theo [bảng API](api-integration-architecture.md). Không copy sang Context|
|Auth|Coordinator là chủ duy nhất của token và timer. Context chỉ phát trạng thái, định danh tối thiểu, role và action. Kho bí mật phục hồi khi mở lạnh|
|Client chung|Provider của root giữ trạng thái T, UUID, lối vào và AppState. Xóa dữ liệu gắn chủ khi đổi phiên. Cấu hình công khai được duyệt tách riêng|
|Local|useState cho lớp phủ, lọc, vị trí cuộn và preview. Reset theo ID cha hoặc unmount|
|Form|useReducer giữ baseline, draft, dirty, lỗi và submitting. Không ghi đĩa. Refresh không đè draft, cho đối chiếu khi xung đột. Xóa bí mật khi rời|
|Bền|Không yêu cầu tùy chọn cá nhân bền. Ngoại lệ F13 lưu riêng hồ sơ A kèm thời điểm, không persist toàn cache|

1. Mở lạnh hiện T ngay cả khi đang đọc kho. Không mở dữ liệu trước kiểm tra phiên. Lối nhân viên trước khi trả lời cho tới L hoặc phục hồi B. N đi nhầm phải quay T. T âm tính rõ và A56 tạo mới 201/1000 hợp lệ mới qua cổng online. Nguy cơ giữ cảnh báo. Offline âm tính chỉ mở A đọc theo F13 và quay T.
2. A03 kiểm loại Bearer, cặp token, TTL giây theo AuthServiceImpl, user_id, person_id, is_active=true và role_name theo KT3. Dùng PATIENT/DOCTOR, alias benh_nhan/bac_si đã đối chiếu với A03/A05 trên Java QA. Không nhận role qua nhãn hoặc tham số. Role lạ hoặc inactive hủy phiên về L. Không giữ password. N gắn duy nhất UUID application_session_id của lượt vừa nhập bằng A53 sau xác thực, so patient_id với chủ và screening_id với A56. Lỗi giữ tại cổng, xung đột không ghi đè. B không gắn. Thành công N → J, B → D.
3. Tính hạn từ lúc bắt đầu request cộng TTL, kiểm lại khi resume, trước fetch và khi timer hết. Access hết hạn khóa UI, còn refresh và online thì A05 một lần, nếu không còn refresh hợp lệ kết thúc phiên. Offline không gia hạn. Không dùng snapshot để xác thực. Khi giờ máy bất thường yêu cầu online. Xem [xử lý lỗi](api-integration-architecture.md).
4. Một promise refresh theo generation. Kiểm lại chủ và generation trước commit. Thay cả cặp, hạn và user trong cùng bản ghi, chỉ công bố sau ghi thành công. Đổi vai trò hủy cache và cây, kiểm lại quyền trước dựng mới. Đổi chủ ngoài dự kiến hủy phiên. Refresh bị từ chối hoặc không xác định sau gửi thì khóa và yêu cầu đăng nhập, không lặp token. Khi chỉ mất kết nối trước gửi vẫn cho F13 nếu access còn hạn.
5. Logout chụp tạm token cần cho A04, tăng generation và che ngay, hủy GET, vô hiệu callback cũ, xóa khóa, file, cache, preview, form và stack về T. Online gửi A04 riêng một lần với Bearer và refresh_token, chỉ 1000 xác nhận thu hồi. Offline không hàng đợi. A01 thành công bắt đăng nhập lại. Khi mất quyền xóa cả bản lưu liên quan.
6. Kho theo môi trường và namespace app, SecureStore giữ khóa ngẫu nhiên từng phiên và con trỏ version nhỏ. Mã hóa riêng phiên và snapshot bằng AES-GCM của expo-crypto với nonce mới mỗi lần. FileSystem ghi ciphertext tên ngẫu nhiên, ghi xong và đọc kiểm tra rồi chuyển con trỏ, dọn phiên bản cũ. Tuần tự hóa ghi và logout, vô hiệu khóa trước dọn. Kiểm tra schema, môi trường, user_id/person_id/role và hạn khi mở. Thiếu file, sai tag, sai chủ hoặc lỗi xóa phải khóa đọc, dọn lại và báo lỗi. Không dựa vào gỡ app để xóa Keychain. Chỉ cache phần A từ GET thành công, không ảnh. Cập nhật sau ghi bằng phản hồi hợp lệ và đọc lại. Không log nội dung.
