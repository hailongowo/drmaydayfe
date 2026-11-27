# Kế hoạch F14 · Nghiệm pháp kích thích (`provocation-tests`)

**Duyệt triển khai ngày 2026-11-27**  
Codex CLI · GPT-6.2 Sol Medium · phiên `01a21bab-f80e-7052-98d5-2014c3790286` · [Prompt F14](F14-provocation-tests.prompt.md).

- Áp dụng QA opt-in với nguồn Auth mock. Dùng ánh xạ tài khoản → mã nhân viên QA tường minh, kiểm phân công trên chi tiết phiên F08 và có fixture hai ID khác nhau. Quyền đọc danh mục QA dành cho bác sĩ và admin. Chỉ bác sĩ phụ trách mới truy cập kết quả phiên MAN.
- Duyệt xóa kết quả có xác nhận trong QA mock. Duyệt thời gian/ngưỡng tùy chọn khi chưa ghi, đủ ba NRS cho dòng đã ghi nhận và trường đo cố định theo schema của các loại đã đối chiếu. Loại admin tạo chỉ dùng metadata và các trường kết quả chung đã có. Nguồn phân công, quyền nhân viên, quy tắc trường về lâm sàng và chính sách xóa dữ liệu thật chờ hợp đồng triển khai backend.
- Xác nhận quyền online trước khi tạo bằng chứng quyền cho cache. Lần mở offline chỉ dùng bằng chứng còn hạn, cùng tài khoản, vai trò, nguồn và cặp phiên–bệnh án. 403/404 phải vô hiệu dữ liệu tương ứng. Kiểm lại trường hợp mở sau cold start bằng test và ghi riêng nghiệm thu thiết bị.
- Đối soát ghi dựa trên khóa tài nguyên và bản dữ liệu trước ghi. Trạng thái còn mơ hồ tiếp tục chờ đối soát. Mọi thay đổi giới hạn ở F14 và các điểm tích hợp đã nêu.

**Mục tiêu.** Trong app React Native/Expo và TypeScript hiện tại, bác sĩ phụ trách mở phiên khám mạn, ghi nhận tình trạng ngừng thuốc, chọn loại nghiệm pháp, nhập kết quả, ngưỡng và ba điểm NRS, rồi mở lại đúng phiên để đối chiếu dữ liệu đã lưu. Admin có khu vực QA riêng để quản lý danh mục. Phạm vi triển khai gồm F14 và phần nối cần thiết với F08, F12 và vòng đời phiên đăng nhập.

## 1. Điểm vào, ngữ cảnh và quyền

- **Luồng chính:** F08 → chi tiết phiên khám → Tab B → **Nghiệm pháp kích thích**. F08 truyền `{ examId, recordId }` từ `ExamDetail` đã tải. Nhãn phiên phục vụ hiển thị. F14 đọc lại chi tiết qua repository F08, kiểm đúng `examId`, `recordId`, `loaiBenhAn === 'MAN'` và bác sĩ phụ trách. Query/body F14 dùng `phien_kham_id = examId`. PUT giữ nguyên liên kết phiên. GET chi tiết, PUT và DELETE kiểm cả `ma_phien_nghiem_phap` lẫn phiên sở hữu bản ghi. Phiên CAP, ID không tồn tại hoặc cặp phiên–hồ sơ mâu thuẫn bị chặn trước khi đọc kết quả hoặc ghi.
- **Bác sĩ phụ trách:** Đề xuất QA dùng `ExamDetail.bacSi.maBacSi` từ nguồn F08 dùng chung làm căn cứ phân công của phiên, qua ánh xạ rõ ràng từ tài khoản QA sang mã bác sĩ. Mock F08 hiện seed cả hai là `42`; SQL lại khai `phienkham.ma_bac_si` là FK tới `nhanvien.ma_nhan_vien`. Fixture kiểm quyền phải có ca account ID khác mã nhân viên. Thiếu ánh xạ hoặc phân công thì chặn. Cần chốt với backend nguồn phân công chính thức, gồm cách xử lý khi bác sĩ của phiên khác bác sĩ nhận hồ sơ F07. Quyền nhận ca của F07 và quyền mở phiên của F08 không tự cấp quyền F14.
- **Ngữ cảnh F12:** Sau khi xác thực quyền theo phiên, đọc dữ liệu đã xác nhận qua `DiagnosesRepository.loadRecordDiagnosis` theo `recordId`, kiểm lại ID và loại `MAN`. Hiển thị chỉ đọc `chan_doan_chinh` (`CSU`, `CIndU`, `CSU + CIndU`, …) và các cờ CIndU đã lưu: da vẽ nổi, cholinergic, lạnh, adrenergic, nước, ánh sáng, cảm ứng khác và mô tả. F12 chưa có cờ nóng riêng. Chẩn đoán trống hoặc lỗi tải có trạng thái riêng và vẫn cho ghi nhận trên phiên MAN đã xác thực. Phản hồi F12 sai ID/loại chỉ được báo lỗi dữ liệu, không được dùng để điền form. Kết quả F14 không cập nhật F12/A0, chọn bài test tự động hay suy diễn chẩn đoán. Dùng chung instance nguồn QA để thấy lần lưu F12 mới nhất. Cặp seed dùng cho luồng chính là **F08 `82` → hồ sơ `61` → F12 `61/MAN`**. F08 và F12 gán loại khác nhau cho hồ sơ `62` và `63`, nên kế hoạch giữ nguyên seed hiện có và có ca kiểm tra lệch cặp.
- **Danh mục và mở trực tiếp:** Trang chủ QA có mục quản trị danh mục cho `admin`. Bác sĩ đọc danh mục khi nhập trên phiên được giao. `drmayday://provocation-tests` vào qua guard của `AuthFlow`. Admin vào danh mục. Bác sĩ quay về chọn phiên ở F08 nếu chưa có ngữ cảnh hợp lệ. Nếu route mang ID, xử lý ID như đầu vào chưa xác thực và chạy lại toàn bộ kiểm tra. Khi mở từ Back, foreground, cold start hoặc thông báo F21 cũ dẫn qua F08, kiểm lại nguồn build, phiên đăng nhập, vai trò và quyền theo đối tượng trước khi hiển thị. Khi offline, chỉ đọc cache cùng phiên đăng nhập đã có xác nhận quyền còn hạn. Lượt này giữ nguyên đích thông báo F21.

## 2. API, nguồn và mapper

Đối chiếu sheet **ĐẶC TẢ API** dòng 119–130, Spring controller mappings, DTO, `SecurityConfig`, `UserPrincipal` và `backend/sql/init.sql`. Excel có tiêu đề hai nhóm và ô tiến độ. Backend có ba entity/repository `ProvocationTestType`, `ProvocationTestSession`, `ProvocationTestResult` cùng các bảng tương ứng, nhưng cả 10 thao tác đều thiếu controller mapping và DTO HTTP. `anyRequest().authenticated()` chỉ xác thực yêu cầu ở lớp URL. F14 chưa có kiểm quyền nghiệp vụ phía backend. Controller/DTO chẩn đoán mạn là nguồn đối chiếu F12, nằm ngoài 10 thao tác F14.

Chỉ bật `featureSource["provocation-tests"] = "mock"` khi `EXPO_PUBLIC_AUTH_SOURCE=mock` và `EXPO_PUBLIC_PROVOCATION_TESTS_QA=1`. Luồng theo phiên còn cần F08 QA bật. F12 chỉ cấp ngữ cảnh từ nguồn mock tương thích. Bản remote ẩn điểm vào, chặn route trực tiếp và trả `unsupported` ở ranh giới DataSource với cả 10 thao tác, phát **0 HTTP F14**, kể cả khi cấu hình nhầm cờ QA.

| Thao tác | Method/path | Phân loại | Nguồn | Quyền và mapper |
|---|---|---|---|---|
| Tạo loại | `POST /api/v1/provocation-test-types` | `[MISSING]` | QA mock | `admin`. Mã hóa `TypeWrite`, đọc `TypeDto`, `201/1001`. |
| Liệt kê loại | `GET /api/v1/provocation-test-types` | `[MISSING]` | QA mock | Nhân viên có quyền đọc danh mục. Đọc `TypeDto[]`, gồm `[]`, `200/1000`. |
| Đọc loại | `GET /api/v1/provocation-test-types/{id}` | `[MISSING]` | QA mock | Cùng quyền liệt kê. Chuẩn hóa ID, đọc `TypeDto`, `200/1000`. |
| Sửa loại | `PUT /api/v1/provocation-test-types/{id}` | `[MISSING]` | QA mock | `admin`. ID + `TypeWrite` → `TypeDto`, `200/1000`. |
| Xóa loại | `DELETE /api/v1/provocation-test-types/{id}` | `[MISSING]` | QA mock | `admin`. ID → xác nhận `{}`, `200/1000`. Loại đang được tham chiếu trả `409` QA theo FK SQL. |
| Tạo kết quả phiên | `POST /api/v1/provocation-tests` | `[MISSING]` | QA mock | Bác sĩ phụ trách MAN. `SessionWrite` → `SessionDto`, `201/1001`. Một bản ghi F14 mỗi phiên F08 theo khóa unique SQL. |
| Liệt kê kết quả phiên | `GET /api/v1/provocation-tests?phien_kham_id={examId}` | `[MISSING]` | QA mock | Bác sĩ phụ trách MAN. Query bắt buộc, đọc `SessionDto[]` và kiểm liên kết từng bản ghi, `200/1000`. |
| Đọc kết quả | `GET /api/v1/provocation-tests/{id}` | `[MISSING]` | QA mock | Bác sĩ phụ trách MAN của bản ghi. ID → `SessionDto`, `200/1000`. |
| Sửa kết quả | `PUT /api/v1/provocation-tests/{id}` | `[MISSING]` | QA mock | Bác sĩ phụ trách MAN của bản ghi. ID + `SessionWrite` → `SessionDto`, `200/1000`. Từ chối đổi phiên qua body. |
| Xóa kết quả | `DELETE /api/v1/provocation-tests/{id}` | `[MISSING]` | QA mock | Bác sĩ phụ trách MAN của bản ghi. ID → xác nhận `{}`, `200/1000`. Xóa cả tập kết quả trong cùng thao tác mock sau khi xác nhận trên UI. |

Đề xuất quyền đọc danh mục QA ban đầu cho `admin` và `bac_si`. `dieu_duong` chưa có grant F14 trong seed. `benh_nhan` và role lạ bị chặn. Quyền quản trị danh mục không cấp quyền đọc nội dung phiên. Guard phải có ở UI, route và mock cho từng thao tác, kể cả khi gọi bằng ID trực tiếp.

## 3. Ánh xạ STT 49–97

Giữ envelope và tên trường của §4, bổ sung các trường bên dưới vào **hợp đồng mock QA** để ghi và đọc lại đầy đủ. `TypeDto` giữ `ma_nghiem_phap`, `ten_nghiem_phap`, `phuong_phap_thuc_hien`, `thoi_gian_chuan`. `SessionDto` giữ mã bản ghi, ID phiên, hai cờ và `results[]`. Chuẩn hóa ID miền thành chuỗi, giữ kiểu wire theo fixture và kiểm kiểu trước khi ghi cache.

| STT | Ghi nhận | Mapper đề xuất |
|---|---|---|
| 49–52 | Hai cờ đã ngừng thuốc và số ngày tương ứng | 49/51 → `ngung_khang_histamine`/`ngung_corticoid`. 50/52 → `thoi_gian_ngung_histamine`/`thoi_gian_ngung_corticoid` theo tên cột SQL. Số hữu hạn, không âm, giữ phần thập phân theo `NUMERIC(8,2)`. Khi chuyển sang **Không**, xóa giá trị khỏi form/nháp và ghi `null` trong payload cập nhật để xóa thời gian cũ. Giữ phân biệt `0` và chưa ghi. |
| 53–57 | Da vẽ nổi, Fric score | `nguong_gia_tri_so` + `diem` |
| 58–62 | Cholinergic, thời gian xuất hiện | `nguong_gia_tri_so` + `phut` |
| 63–67 | TempTest nóng, ngưỡng nhiệt độ | `nguong_gia_tri_so` + `degC` |
| 68–72 | TempTest lạnh, vùng nhiệt độ | `nguong_gia_tri_so` + `degC`, kiểu số theo bảng biến |
| 73–77 | Test cục đá, ngưỡng thời gian | `nguong_gia_tri_so` + `phut` |
| 78–82 | Áp lực chậm, ngưỡng áp lực | `nguong_gia_tri_so` + `kg` |
| 83–87 | Ánh sáng, bước sóng | `nguong_gia_tri_chu` + `nm`. Giữ văn bản theo DOCX STT 84 và đơn vị theo Data Dictionary tr. 7. |
| 88–92 | Do nước, thời gian xuất hiện | `nguong_gia_tri_so` + `phut` |
| 93–97 | Căn nguyên khác, tên test/phương pháp | `can_nguyen_khac_ten` bắt buộc sau khi trim khi loại là **Căn nguyên khác**. Dùng loại ổn định theo ID/schema QA, tương ứng `la_can_nguyen_khac` trong SQL. Không có trường ngưỡng riêng cho nhóm này. |

Mỗi dòng đều giữ `loai_nghiem_phap`, `ket_qua` (`Duong tinh`/`Am tinh`) và ba trường độc lập `diem_ngua_nrs`, `diem_dau_nrs`, `diem_bong_rat_nrs`. Kiểm từng điểm là số nguyên `0–10`. Đơn vị lấy từ schema theo ID loại; đổi loại xóa bộ giá trị của dòng đang sửa, gồm kết quả, ngưỡng, NRS và tên phương pháp cũ. Các dòng khác giữ nguyên. Sửa nhãn danh mục không đổi nghĩa của dữ liệu đã lưu. Dữ liệu đọc sai kiểu, sai đơn vị hoặc chứa đồng thời hai dạng ngưỡng phải báo lỗi và giữ bản xác nhận còn quyền truy cập.

Các cờ ngừng thuốc, số ngày, ngưỡng và NRS là **ghi nhận quan sát**. `phuong_phap_thuc_hien` và `thoi_gian_chuan` là metadata danh mục QA. Form ghi kết quả không chuyển các giá trị này thành hướng dẫn làm nghiệm pháp, lịch ngừng thuốc hay khuyến nghị điều trị. Fixture dùng giá trị tổng hợp.

## 4. Thứ tự triển khai và dấu hiệu xong

| Task | File dự kiến | Dấu hiệu xong |
|---|---|---|
| **1. Data/DTO và fixture** | `mobile/src/provocation-tests/{contracts,mock,remote}.ts`, `mobile/.env.example` | Port đủ 10 thao tác. Round-trip đủ STT 49–97, enum, đơn vị, null và số `0`. Mock dùng nguồn chi tiết F08 hiện hành, gồm phiên vừa tạo, bác sĩ khác, MAN và CAP. Có `happy` 250 ms, `slow` 2 s, `empty`, lỗi §4, malformed và mất mạng trước/sau ghi. Adapter remote trả `unsupported` cục bộ. |
| **2. Repository/cache** | `mobile/src/provocation-tests/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts` | Kiểm HTTP/code, DTO và liên kết trước khi xuất bản. Slot AES-256-GCM riêng, có schema version, phân vùng theo môi trường/nguồn/tài khoản/vai trò và tài nguyên, kèm thời điểm tải và xác nhận quyền. Kết quả 5 phút/24 giờ, danh mục không chứa PII 24 giờ/7 ngày theo quy tắc chung, nháp và trạng thái ghi chưa rõ tối đa 24 giờ. Tải nền khi nối mạng. 403/404 xác nhận mất quyền/tài nguyên thì vô hiệu cache liên quan. |
| **3. State/logic** | `mobile/src/provocation-tests/state.ts`, `mobile/src/nativeSession.ts`, `mobile/src/auth/{session,sessionStore}.ts` | Wiring nguồn F08/F12 dùng chung và vòng đời `activate/open/leave/refresh/stop`. Tạo khóa F14 cho cả phiên đã lưu từ bản cũ. Validate trước mutation, khóa gửi từ lần bấm đầu, hủy callback thuộc phiên hoặc đích cũ. Logout offline dọn khóa, cache, nháp, trạng thái chờ và route. |
| **4. UI/navigation** | `mobile/src/provocation-tests/ProvocationTestsScreen.tsx`, `mobile/src/encounters/EncountersScreen.tsx`, `mobile/src/App.tsx`, guard route trong `mobile/src/auth/session.ts` | Luồng Tab B → ghi nhận → lưu → mở lại. Admin CRUD danh mục từ màn QA riêng. Đủ Loading, Populated, Empty, Error và Offline Cached. Phân biệt rỗng `200/1000` với chưa có dữ liệu trên máy. Hiện giờ tải, giữ form khi có lỗi dịch vụ và chặn ghi offline. Chỉ thay phần giữ chỗ F14 ở Tab B. |
| **5. Verification** | `mobile/tests/provocation-tests.test.mjs`, export `mobile/dist/f14-qa/` và `mobile/dist/f14-remote/`. `CHECKPOINTS.md` ở lượt triển khai. | Chạy `npm.cmd run check` và export iOS/Android cho hai cấu hình. Ghi riêng kết quả tự động/mock, backend và thiết bị thật. Cập nhật đúng một dòng F14 theo bằng chứng. |

**Mất phản hồi sau ghi.** Giữ trạng thái **Chưa xác nhận** và khóa gửi lại theo tài nguyên. Đối soát POST kết quả bằng GET theo `phien_kham_id` và khóa unique, so toàn bộ payload chuẩn hóa. PUT đọc lại đúng ID. DELETE đối chiếu bằng GET danh sách còn được phép và xác nhận ID đã biến mất. POST danh mục đối chiếu theo tên duy nhất, dữ liệu trước ghi và nội dung đã gửi. Nếu không phân biệt được trùng dữ liệu với ghi thành công, giữ trạng thái chưa xác nhận. Không tự phát lại mutation khi reconnect hoặc cold start. Mock lưu thay đổi trong RAM của tiến trình QA, nên một lần khởi động nguội offline kiểm được cache đã xác nhận trên máy. Mock reset sau khi kill không phải bằng chứng rằng lần ghi trước chưa xảy ra.

## 5. Kiểm thử và điều kiện hoàn thành

**Tự động và mock**

- Kiểm đủ 10 thao tác theo vai trò. Bao phủ admin bị chặn khỏi nội dung phiên, bác sĩ khác bị chặn ở list/detail/write, khác account ID và mã nhân viên, ID chéo phiên, thiếu phân công, truy cập trực tiếp và build remote phát 0 HTTP F14.
- Kiểm F08 `82/61/MAN`, CAP, ID giả và cặp sai. Kiểm F12 đã lưu, trống, sai ID/loại và lỗi đọc. Xác nhận F14 không gửi mutation F12.
- Round-trip hai dòng khác đơn vị và các nhóm STT 49–97. Kiểm đổi loại, giữ văn bản bước sóng và tên phương pháp khác. Cho qua NRS `0` và `10`; chặn `-1`, `11`, số lẻ, thời gian âm và đơn vị sai với **0 mutation**. Kiểm cả hai cờ khi chuyển **Có → Không → Có**, gồm tải lại sau PUT và không phục hồi giá trị đã xóa.
- Kiểm empty, `400/2003`, `401/3002`, `403/3106`, `404/2006`, `500/9999`, malformed, xóa loại đang được dùng và trùng bản ghi theo phiên. Với `slow`, hai lần bấm chỉ phát một mutation. Kiểm mất mạng trước ghi, `offline-after` cho tạo/sửa/xóa, đối soát còn mơ hồ và callback đến sau logout.
- Kiểm cache cùng chủ và đúng scope, hết hạn, phiên hết hạn, cold start có/không có cache, 403 làm mất quyền đọc bản lưu, logout offline và đổi tài khoản. Back, deep link và đích thông báo cũ không khôi phục dữ liệu riêng tư.

**Backend QA.** Snapshot hiện tại chỉ đủ bằng chứng tĩnh cho phân loại `[MISSING]`. Khi có triển khai backend, chạy lại contract cho đủ 10 thao tác với JWT thật, chú trọng cấp quyền theo đối tượng, liên kết MAN và round-trip trường bổ sung. Export remote và test `unsupported` xác minh hành vi của app với snapshot hiện tại.

**iPhone và Android thật.** Cài bản QA ký trên từng máy, ghi model, OS, build, vai trò, nguồn và trạng thái mạng. Chạy luồng bác sĩ phụ trách và admin, chặn bác sĩ khác/CAP, lưu hai dòng khác đơn vị rồi mở lại. Với `slow`, xoay màn hình, background/foreground và bấm lưu hai lần. Sau khi tải dữ liệu, bật chế độ máy bay, kill app và cold start để kiểm cache, giờ tải và chặn ghi. Lặp với máy chưa có cache. Logout offline rồi thử Back, deep link và thông báo lịch hẹn cũ, kể cả sau khi nối mạng hoặc đăng nhập tài khoản khác. Ghi kết quả remote riêng khi có bản cài tương ứng.

**Điều kiện hoàn thành.** Mười thao tác QA qua kiểm thử, dữ liệu STT 49–97 đọc lại đầy đủ, guard theo phiên và vai trò hoạt động ở mọi điểm vào, bản remote an toàn khi F14 chưa có API và có bằng chứng nghiệm thu trên cả hai thiết bị thật. Nếu chưa có bằng chứng thiết bị, checkpoint giữ **Chờ kiểm thử**. Nghiệm thu tích hợp backend cần contract và kiểm quyền thật.

**Quyết định cần duyệt.** Chốt nguồn phân công và quyền đọc danh mục của nhân viên ngoài seed, chính sách xóa kết quả khi có triển khai thật, cùng quy tắc bắt buộc hoặc độ chính xác của trường đo theo từng loại. Cho QA, đề xuất số ngày và ngưỡng có thể để trống khi chưa ghi, giữ kiểu và đơn vị theo nguồn, yêu cầu đủ ba điểm NRS theo DTO mock và dùng cấu hình trường cố định theo loại. Nếu cần trường đo của loại danh mục mới hoặc hướng dẫn thực hiện, cần nguồn chuyên môn và hợp đồng được duyệt.
