# Kế hoạch giao việc · 43 task

[Đồ thị](task-dependencies.md) · [Kiến trúc](frontend-architecture.md) · [Rủi ro](technical-risks.md) · [Swagger UI](http://160.191.46.107:8090/swagger-ui/index.html#/) · [Cách đối chiếu API](api-integration-architecture.md#tra-cứu-api)

## Điều kiện bắt buộc của từng phiếu

Các trường dưới đây áp dụng **cho từng ID**, cộng với nội dung riêng. Đích là kết quả của tiêu đề theo phạm vi và AC ghi ở phiếu. Trạng thái ban đầu TODO, chưa chạy. Chỉ nhận việc khi dependency đạt. Ghi BLOCKED nếu thiếu điều kiện kiểm chứng, không tự mở luồng khác.

- Đọc [spec](../frontend-specification/frontend-specification.md), [quyền](../frontend-specification/permission-matrix.md), [luồng](../frontend-specification/adjusted-user-flows.md), [navigation](../frontend-specification/navigation-specification.md), [cấu trúc](project-structure.md), [UI](design-system-architecture.md), [API](api-integration-architecture.md) và [stack](technology-stack.md). Link F chỉ input, output, validation và lỗi bắt buộc. Link màn chỉ AC và tương tác. A là method/path chính xác ở [bảng endpoint](api-integration-architecture.md#endpoint), số A là tham chiếu, không tự gọi tất cả trong một request.
- Ngoài phạm vi từng phiếu gồm mọi hành động ngoài phần giao, toàn bộ [G và KT bị hoãn](../frontend-specification/gap-analysis.md), thay backend, dữ liệu giả runtime và module native mới. Khi F xuất hiện ở task hạ tầng chỉ làm phần ghi rõ. Không bật nút đích chưa có. Tất cả = 18 màn, F01–39 và endpoint được phép trong phụ lục, chỉ kiểm thử ở phase 7.
- Mỗi slice gồm route/guard, screen, hook, DTO, mapper, validation, tải/rỗng/lỗi/thành công, cập nhật cache và test cạnh module trong mobile/src, theo [chiến lược test](testing-strategy.md). AC gồm kết quả kiểm tay ghi riêng, AC màn liên quan trong phạm vi bước, ca sai quyền và lỗi mạng, lệnh xanh. Từ 12 chạy **Q** ở mobile và khởi động **G** cho kiểm tay. 11 dùng lệnh riêng trước khi có Q. Xác minh [Go 58](expo-go-compatibility.md) trên Android và iPhone cho tác động runtime, hạ tầng thuần dùng test host rồi xác nhận qua task tích hợp ghi rõ. Cấm tự chuyển build.
- Phase 5 chọn F14 vì cả N và B có thể đọc và sửa dữ liệu của mình mà không cần bệnh án, chu kỳ, SMS hay MinIO. Đây là phép thử GET → form → PUT → đọc lại sau khi nền móng đăng nhập hoạt động. Chỉ mở phase 6 khi cả hai vai trò qua 51.

Theo xác nhận của người dùng ngày 14/12/2026, dùng Android Emulator thay Android thật ở mọi bước kiểm thử Android. Ghi rõ model AVD, OS, Expo Go và giới hạn chưa kiểm được trên máy ảo. iOS vẫn dùng iPhone thật.

## Phase 1 · Khởi tạo

[Biên bản ngày 14/12/2026](../../mobile/README.md#kiểm-chứng-p11-và-p12) · Đã mở và xoay ứng dụng trên AVD Pixel 8 và iPhone 15 Pro Max. A54 trả mã 1000 từ cả hai thiết bị khi kiểm tra ngoài ứng dụng.

### P11 · Khởi tạo mobile

Dùng template 58 đã kiểm tra trong thư mục tạm sạch, hợp nhất vào mobile giữ .gitignore. npm, strict, Router entry, orientation default, chỉ T làm điểm vào. Khai báo biến URL.

- Phụ thuộc không có · COMPLETED · `npm ls`, `npx expo install --check`, G · Go 58 Android/iOS
- Màn — · hạ tầng chung · API —
- Module dự kiến `package.json, package-lock.json, app.json, tsconfig.json, .env.example` · Rủi ro Lệch bản Go
- Kiểm tay và điều kiện đạt — Xóa demo, mở T tối thiểu trong Expo Go trên iPhone thật và Android Emulator (mở URL của QR qua ADB), xoay không khóa, ghi runtime và lock.

### P12 · Công cụ và kiểm tra tự động

Đặt scripts theo testing-strategy, typecheck extends expo/tsconfig.base. Kiểm peer, preset và render async.

- Phụ thuộc P11 · COMPLETED · Q + G · Go 58 Android/iOS
- Màn — · hạ tầng chung · API —
- Module dự kiến `eslint.config.js, .editorconfig, jest.config.js, test/setup.ts, package.json` · Rủi ro Peer renderer
- Kiểm tay và điều kiện đạt — Render Text trong test, thử lỗi type và lint có chủ đích rồi hoàn nguyên, chạy lại sạch.

## Phase 2 · Nền tảng API

[Biên bản P21–P23](../../mobile/README.md#kiểm-chứng-p21-đến-p23) · Đã kiểm tra A54 qua Expo Go trên AVD Pixel 8 và iPhone 15 Pro Max, kể cả khi mất mạng.

### P21 · Cấu hình và hợp đồng

Validate origin theo môi trường. Định nghĩa envelope, decoder và registry chỉ các A trong phụ lục. DTO chi tiết đi với slice.

- Phụ thuộc P12 · COMPLETED · Q + G · Go 58 Android/iOS
- Màn — · hạ tầng chung · API toàn bảng
- Module dự kiến `core/config, core/http/contracts, test/contracts` · Rủi ro Sai kiểu lồng
- Kiểm tay và điều kiện đạt — Thử URL trống, sai scheme, data thiếu, Void, 200 sai code và binary. So registry với spec.

### P22 · Transport và cache

Tách raw và client có port phiên. Chuẩn hóa lỗi, abort, timeout, single-flight GET, phân trang và generation.

- Phụ thuộc P21 · COMPLETED · Q + G · Go 58 Android/iOS
- Màn — · hạ tầng chung · API —
- Module dự kiến `core/http, core/query, test/network` · Rủi ro Đua request
- Kiểm tay và điều kiện đạt — Giả lập hai subscriber, đổi chủ giữa request và mất mạng sau PUT. Một GET, không nhận phản hồi cũ, một PUT.

### P23 · Kết nối Java thật

Đọc A54 công khai và kiểm bộ khóa bằng transport trong smoke test. Dùng khung T hiện có để hiển thị trạng thái tải qua hook, chưa mở chọn dấu hiệu.

- Phụ thuộc P22 · COMPLETED · Q + G · Go 58 Android/iOS
- Màn [T](../frontend-specification/screen-inventory.md#t) · [F01](../frontend-specification/api-mapping.md#f01) · API A54
- Module dự kiến `features/triage/api/config, test/integration/config` · Rủi ro Firewall và TLS
- Kiểm tay và điều kiện đạt — So cấu hình từ máy chủ và hai thiết bị, ngắt mạng báo lỗi an toàn, không ghi nội dung.

## Phase 3 · Phiên và điều hướng

### P31 · Kho phiên và phục hồi

Đặt coordinator, timer, rotation và port trước UI, kiểm dữ liệu A05 bằng test. Che đa nhiệm.

- Phụ thuộc P22 · COMPLETED · Q + G · Go 58 Android/iOS · [105 test và kiểm đa nhiệm](../../mobile/README.md#kiểm-chứng-phase-3). Khôi phục phiên thật ở P33.
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F07](../frontend-specification/api-mapping.md#f07) · API A05
- Module dự kiến `core/session, platform/vault, features/auth/api/refresh` · Rủi ro Keychain còn dữ liệu
- Kiểm tay và điều kiện đạt — Dùng test đồng thời và file hỏng, chỉ một refresh, sai tag khóa đọc. Xác nhận khôi phục thật ở P33.

### P32 · Cây route và kiểm quyền

Tạo layout, khai báo kiểu và guard. Chỉ mount route có phần đã làm, root tab chưa có feature chỉ là khung tiêu đề. Test guard bằng fixture ngoài runtime.

- Phụ thuộc P31 · COMPLETED · Q + G · Go 58 Android/iOS · [114 test và intent ngoài](../../mobile/README.md#kiểm-chứng-phase-3)
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [J](../frontend-specification/screen-inventory.md#j) [H](../frontend-specification/screen-inventory.md#h) [D](../frontend-specification/screen-inventory.md#d) [A](../frontend-specification/screen-inventory.md#a) · [F06](../frontend-specification/api-mapping.md#f06) [F07](../frontend-specification/api-mapping.md#f07) · API A03 → A05
- Module dự kiến `app, navigation, core/policy` · Rủi ro Router tự đăng ký file
- Kiểm tay và điều kiện đạt — Thử intent ngoài và sai role trong test, không thấy dữ liệu. Back và reset không về cây trước.

### P33 · Đăng nhập và thoát

Nối L và nút thoát A với coordinator, dùng control RN tối thiểu. Trước khi có T đầy đủ chỉ kiểm trực tiếp lối nhân viên và test cây N cô lập.

- Phụ thuộc P23, P32 · COMPLETED · Q + G · Go 58 Android/iOS · [122 test, Java 2/2 và hai thiết bị](../../mobile/README.md#kiểm-chứng-phase-3)
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [A](../frontend-specification/screen-inventory.md#a) [J](../frontend-specification/screen-inventory.md#j) [D](../frontend-specification/screen-inventory.md#d) · [F06](../frontend-specification/api-mapping.md#f06) [F07](../frontend-specification/api-mapping.md#f07) [F11](../frontend-specification/api-mapping.md#f11) [F12](../frontend-specification/api-mapping.md#f12) · API A03 → A05 → A04
- Module dự kiến `features/auth, features/account/session, navigation` · Rủi ro KT3
- Kiểm tay và điều kiện đạt — Đăng nhập B, sai mật khẩu, khởi động lại, logout offline rồi online, kiểm phiên cũ không phục hồi. Kiểm N thật ở 43.

## Phase 4 · Nền tảng UI và tích hợp cổng vào

### P41 · Token và bố cục

Nạp font, [icon theo mẫu SVG](../assets/svg/README.md), safe area, ScreenFrame, TextBlock, ActionButton, StatusPanel, ConfirmDialog.

- Phụ thuộc P12 · COMPLETED theo ngoại lệ người dùng duyệt · Q đạt, xoay trên hai máy. Kiểm focus khi tích hợp hộp thoại, chữ lớn và TalkBack/VoiceOver ở P72 · [Biên bản P41](../../mobile/README.md#kiểm-chứng-p41)
- Màn — · hạ tầng chung · API —
- Module dự kiến `design, shared/ui, assets` · Rủi ro Font thiếu glyph
- Kiểm tay và điều kiện đạt — Xoay và tăng chữ 200%, đo chạm và tương phản, đóng hộp thoại trả focus.

### P42 · Control và danh sách

Hoàn tất nhóm 2 trong design system, thay control tối thiểu trên L/A, giữ hành vi auth.

- Phụ thuộc P41, P33 · COMPLETED theo ngoại lệ người dùng duyệt · [157 test, G hai máy, đổi tab khi chưa lưu trong Jest](../../mobile/README.md#kiểm-chứng-p42) · Chuyển đọc L bằng TalkBack và VoiceOver sang P72
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [A](../frontend-specification/screen-inventory.md#a) [J](../frontend-specification/screen-inventory.md#j) [H](../frontend-specification/screen-inventory.md#h) [D](../frontend-specification/screen-inventory.md#d) · [F06](../frontend-specification/api-mapping.md#f06) [F11](../frontend-specification/api-mapping.md#f11) [F12](../frontend-specification/api-mapping.md#f12) · API A03 → A04
- Module dự kiến `shared/forms, shared/ui, navigation/RootTabs, features/auth` · Rủi ro Bàn phím iOS
- Kiểm tay và điều kiện đạt — Đọc L bằng TalkBack và VoiceOver, đổi tab khi sheet bẩn, thử ngày hủy và lỗi cuối trang trong test.

### P43 · Cổng sàng lọc và gắn phiên

Hoàn tất cổng trước nghiệm thu P51. Chỉ dùng gói được duyệt. Chặn phát hành khi thiếu gói, không thêm bypass.

- Phụ thuộc P42 · **BLOCKED** · [Kiểm chứng P43](../../mobile/README.md#kiểm-chứng-p43) · G04 đã có Bước 0 và số 115 được duyệt. Trên AVD đã kiểm A54 → cảnh báo, A54 → A56 âm tính → L và khóa gửi khi mất kết nối API. Bước 0 dùng dự phòng. Đã thử số mock 0000000000 trực tiếp trên Google Dialer qua ADB. Chưa kiểm từ Expo Go, M01 chưa đạt. Đã có mã F01–05 trong phạm vi P43. G03 chỉ nhận tạo mới 201/1000, khóa gửi lại và cập nhật 200. A03/A05 và A53 đã qua trên Java QA với N. Chưa kiểm tra toàn luồng N trên Go. Không chặn phát triển độc lập P51.
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [J](../frontend-specification/screen-inventory.md#j) [D](../frontend-specification/screen-inventory.md#d) · [F01](../frontend-specification/api-mapping.md#f01) [F02](../frontend-specification/api-mapping.md#f02) [F03](../frontend-specification/api-mapping.md#f03) [F04](../frontend-specification/api-mapping.md#f04) [F05](../frontend-specification/api-mapping.md#f05) · API A54 → A56 → A57 → A53
- Module dự kiến `features/triage, platform/dialer, navigation` · Rủi ro G03 G04
- Kiểm tay và điều kiện đạt — Thử M01, từ chối và không có dialer, đi âm tính đăng nhập N gắn đúng một lần, B không gắn. Không gọi thật.

## Phase 5 · Lát cắt đầu tiên

### P51 · Xem và sửa hồ sơ cá nhân

Nối tab A, GET, mapper, sheet sửa, validate theo R, PUT, invalidation, test tích hợp cả hai role.

- Bắt đầu · **READY** về kỹ thuật, chưa triển khai. P42 cùng nền phiên, quyền, cache, form và hợp đồng A12/A13 đã qua [checklist](testing-strategy.md#kiểm-soát-p51). Có thể phát triển khi G04 và M01 còn mở.
- Nghiệm thu · P43 đạt đầy đủ, Q + G trên Go 58 Android/iOS, N và B đều qua F14 theo đường vào hợp lệ. Chưa đạt thì giữ Phase 6 đóng.
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F14](../frontend-specification/api-mapping.md#f14) · API A12 → A13
- Module dự kiến `features/account/person` · Rủi ro Đọc năm ghi ngày
- Kiểm tay và điều kiện đạt — Đổi một trường địa chỉ, kiểm payload tối thiểu, đóng mở A đọc lại, thử trống, sai chủ và timeout. Năm sinh giữ nguyên.

## Phase 6 · Triển khai tính năng

### P601 · Đăng ký bệnh nhân

Nối R vào L.

- Phụ thuộc P51 · TODO · Q + G · Go 58 Android/iOS
- Màn [L](../frontend-specification/screen-inventory.md#l) [R](../frontend-specification/screen-inventory.md#r) · [F08](../frontend-specification/api-mapping.md#f08) · API A06
- Module dự kiến `features/auth/register` · Rủi ro Trùng tài khoản
- Kiểm tay và điều kiện đạt — Thử sai xác nhận, trùng số rồi đăng ký hợp lệ, về L không tự login.

### P602 · Khôi phục mật khẩu

Form hai bước trong F.

- Phụ thuộc P51 · TODO · Q + G · Go 58 Android/iOS
- Màn [L](../frontend-specification/screen-inventory.md#l) [F](../frontend-specification/screen-inventory.md#f) · [F09](../frontend-specification/api-mapping.md#f09) · API A02 → A07
- Module dự kiến `features/auth/recovery` · Rủi ro KT6
- Kiểm tay và điều kiện đạt — Thử số lạ và đã có, mã sai, hết hạn, Back và đặt lại với SMS kiểm thử.

### P603 · Đổi mật khẩu

Sheet riêng từ A.

- Phụ thuộc P51 · TODO · Q + G · Go 58 Android/iOS
- Màn [A](../frontend-specification/screen-inventory.md#a) [L](../frontend-specification/screen-inventory.md#l) · [F10](../frontend-specification/api-mapping.md#f10) · API A01
- Module dự kiến `features/account/password` · Rủi ro 1007
- Kiểm tay và điều kiện đạt — Thử sai mật khẩu hiện tại rồi đổi thành công, không còn cache cũ.

### P604 · Hành chính bệnh nhân

Nạp song song hồ sơ cá nhân, lưu riêng.

- Phụ thuộc P51 · TODO · Q + G · Go 58 Android/iOS
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F15](../frontend-specification/api-mapping.md#f15) · API A10 → A11
- Module dự kiến `features/account/patient` · Rủi ro Sai chủ
- Kiểm tay và điều kiện đạt — Thử sai số liên hệ, đổi nghề, lỗi A10 vẫn thấy A12.

### P605 · Đơn vị bác sĩ

Nhóm chỉ đọc.

- Phụ thuộc P51 · TODO · Q + G · Go 58 Android/iOS
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F16](../frontend-specification/api-mapping.md#f16) · API A08
- Module dự kiến `features/account/doctor` · Rủi ro Thiếu person_id
- Kiểm tay và điều kiện đạt — Thử B có và thiếu branch, N không gọi A08.

### P606 · Hồ sơ ngoại tuyến

Lưu từng nhóm hợp lệ, kiểm hạn và xóa khi mất quyền.

- Phụ thuộc P604, P605 · TODO · Q + G · Go 58 Android/iOS
- Màn [T](../frontend-specification/screen-inventory.md#t) [A](../frontend-specification/screen-inventory.md#a) · [F13](../frontend-specification/api-mapping.md#f13) · API —
- Module dự kiến `features/account/snapshot, platform/vault` · Rủi ro Hết hạn offline
- Kiểm tay và điều kiện đạt — Chạy M03, đổi role và sửa ciphertext, không lộ bản trước.

### P607 · Điều kiện nhật ký

Nạp khi focus và qua ngày.

- Phụ thuộc P51 · TODO · Q + G · Go 58 Android/iOS
- Màn [J](../frontend-specification/screen-inventory.md#j) · [F17](../frontend-specification/api-mapping.md#f17) · API A87 → A86
- Module dự kiến `features/diary/today, shared/clinical/WeekStrip` · Rủi ro KT4
- Kiểm tay và điều kiện đạt — Thử thiếu MAN, thiếu chu kỳ, thiếu ID và điểm 0. Lỗi khác rỗng.

### P608 · Ghi điểm mới

Mở E tạo khi chưa chấm.

- Phụ thuộc P607 · TODO · Q + G · Go 58 Android/iOS
- Màn [J](../frontend-specification/screen-inventory.md#j) [E](../frontend-specification/screen-inventory.md#e) · [F19](../frontend-specification/api-mapping.md#f19) · API A87 → A85
- Module dự kiến `features/diary/entry` · Rủi ro Trùng ngày
- Kiểm tay và điều kiện đạt — Nhập 0/0, nhấn đôi, gửi một lần, J đọc tổng thật.

### P609 · Sửa hôm nay

Thêm mode sửa cùng form.

- Phụ thuộc P608 · TODO · Q + G · Go 58 Android/iOS
- Màn [J](../frontend-specification/screen-inventory.md#j) [E](../frontend-specification/screen-inventory.md#e) · [F20](../frontend-specification/api-mapping.md#f20) · API A87 → A86 → A91
- Module dự kiến `features/diary/entry` · Rủi ro ID khác tên
- Kiểm tay và điều kiện đạt — Đổi ngày khi nền, chặn lưu cũ rồi sửa đúng ID, kiểm J.

### P610 · Danh sách bệnh án

B lọc và phân trang.

- Phụ thuộc P51 · TODO · Q + G · Go 58 Android/iOS
- Màn [D](../frontend-specification/screen-inventory.md#d) · [F22](../frontend-specification/api-mapping.md#f22) · API A71
- Module dự kiến `features/records/list` · Rủi ro G22
- Kiểm tay và điều kiện đạt — Đổi bộ lọc lúc trang 2 đang tải, cuộn cuối, bỏ trang cũ.

### P611 · Không gian bệnh án

Dựng W và sheet chuyển tuyến.

- Phụ thuộc P610 · TODO · Q + G · Go 58 Android/iOS
- Màn [D](../frontend-specification/screen-inventory.md#d) [W](../frontend-specification/screen-inventory.md#w) · [F23](../frontend-specification/api-mapping.md#f23) · API A71 → A75
- Module dự kiến `features/records/workspace, shared/clinical/RecordHeader` · Rủi ro G23 KT5
- Kiểm tay và điều kiện đạt — Đổi hồ sơ CAP/MAN, sửa chẩn đoán tuyến trước, kiểm D và cuộn W.

### P612 · Tiền sử gia đình

Bổ sung nhóm B trong W.

- Phụ thuộc P611 · TODO · Q + G · Go 58 Android/iOS
- Màn [W](../frontend-specification/screen-inventory.md#w) · [F39](../frontend-specification/api-mapping.md#f39) · API A71 → A75
- Module dự kiến `features/records/family` · Rủi ro G39 KT7
- Kiểm tay và điều kiện đạt — Thử Co thiếu mô tả và chuyển trạng thái cần xóa, chặn mất dữ liệu.

### P613 · Chu kỳ cũ

Dùng chung WeekStrip, W chỉ đọc MAN.

- Phụ thuộc P607, P611 · TODO · Q + G · Go 58 Android/iOS
- Màn [J](../frontend-specification/screen-inventory.md#j) [W](../frontend-specification/screen-inventory.md#w) · [F18](../frontend-specification/api-mapping.md#f18) · API A88 → A86
- Module dự kiến `features/diary/history` · Rủi ro Lẫn patient_id
- Kiểm tay và điều kiện đạt — Mở cùng chu kỳ từ hai vai trò, ngày thiếu khác 0, B không có sửa.

### P614 · Lịch sử khám

Một danh sách dùng hai ngữ cảnh.

- Phụ thuộc P611 · TODO · Q + G · Go 58 Android/iOS
- Màn [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) · [F21](../frontend-specification/api-mapping.md#f21) · API A70
- Module dự kiến `features/visits/history, shared/clinical/VisitRow` · Rủi ro KT3
- Kiểm tay và điều kiện đạt — Thử hai hồ sơ cùng ngày, W chỉ thấy lượt đúng hồ sơ, H rỗng về J.

### P615 · Chi tiết lần khám

Nối VisitRow tới V.

- Phụ thuộc P614 · TODO · Q + G · Go 58 Android/iOS
- Màn [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) [V](../frontend-specification/screen-inventory.md#v) · [F24](../frontend-specification/api-mapping.md#f24) · API A65
- Module dự kiến `features/visits/detail` · Rủi ro DTO lồng
- Kiểm tay và điều kiện đạt — Thử lệch record, thiếu ngày hẹn và N không thấy dữ liệu dành cho B.

### P616 · Tạo lượt

Cho tạo từ W kể cả chưa có lượt.

- Phụ thuộc P615 · TODO · Q + G · Go 58 Android/iOS
- Màn [W](../frontend-specification/screen-inventory.md#w) [X](../frontend-specification/screen-inventory.md#x) [V](../frontend-specification/screen-inventory.md#v) · [F25](../frontend-specification/api-mapping.md#f25) · API A60
- Module dự kiến `features/visits/form` · Rủi ro Timeout tạo
- Kiểm tay và điều kiện đạt — Thử sốt thiếu nhiệt độ, hẹn trước ngày khám, tạo hợp lệ rồi Back.

### P617 · Sửa lượt và ngày hẹn

Mode sửa từ V.

- Phụ thuộc P616 · TODO · Q + G · Go 58 Android/iOS
- Màn [V](../frontend-specification/screen-inventory.md#v) [X](../frontend-specification/screen-inventory.md#x) · [F26](../frontend-specification/api-mapping.md#f26) · API A65 → A72
- Module dự kiến `features/visits/form` · Rủi ro KT10
- Kiểm tay và điều kiện đạt — Thử bỏ sốt khi đã lưu nhiệt độ, sửa ngày hẹn hợp lệ rồi xem V và H/W.

### P618 · Lần đo

Nối MeasurementGroup vào V và Y.

- Phụ thuộc P615 · TODO · Q + G · Go 58 Android/iOS
- Màn [V](../frontend-specification/screen-inventory.md#v) [Y](../frontend-specification/screen-inventory.md#y) · [F27](../frontend-specification/api-mapping.md#f27) · API A68 → A59
- Module dự kiến `features/vitals` · Rủi ro G27
- Kiểm tay và điều kiện đạt — Thử SpO₂ 101, HA bằng nhau, số thập phân dấu phẩy rồi lưu và kiểm giờ.

### P619 · Đọc nghiệm pháp

TestBlock chỉ ở MAN cho B.

- Phụ thuộc P615 · TODO · Q + G · Go 58 Android/iOS
- Màn [V](../frontend-specification/screen-inventory.md#v) · [F28](../frontend-specification/api-mapping.md#f28) · API A124
- Module dự kiến `features/stimulation/read` · Rủi ro Thiếu phiên
- Kiểm tay và điều kiện đạt — Thử CAP, MAN có kết quả và 404, không hiển thị âm tính giả.

### P620 · Thông tin phiên test

Kiểm phụ trách trước mở và lưu.

- Phụ thuộc P619 · TODO · Q + G · Go 58 Android/iOS
- Màn [V](../frontend-specification/screen-inventory.md#v) [O](../frontend-specification/screen-inventory.md#o) · [F38](../frontend-specification/api-mapping.md#f38) · API A65 → A124 → A125
- Module dự kiến `features/stimulation/form` · Rủi ro Quyền lượt
- Kiểm tay và điều kiện đạt — Đổi Có sang Không, thử sai bác sĩ, kiểm ngày ẩn không gửi và tải lại V.

### P621 · Danh sách đơn

Nối theo hồ sơ, dùng DrugRows.

- Phụ thuộc P614 · TODO · Q + G · Go 58 Android/iOS
- Màn [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) [Q](../frontend-specification/screen-inventory.md#q) · [F29](../frontend-specification/api-mapping.md#f29) · API A95
- Module dự kiến `features/prescriptions/list` · Rủi ro G29
- Kiểm tay và điều kiện đạt — Thử hai đơn cùng ngày và trang đủ 20, kiểm không ghép theo lượt.

### P622 · Đọc chỉ dẫn

Mở theo đơn đang chọn.

- Phụ thuộc P621 · TODO · Q + G · Go 58 Android/iOS
- Màn [Q](../frontend-specification/screen-inventory.md#q) · [F34](../frontend-specification/api-mapping.md#f34) · API A95 → A96
- Module dự kiến `features/prescriptions/instructions` · Rủi ro Sai prescription_id
- Kiểm tay và điều kiện đạt — Đổi đơn khi tải, bảng rỗng không suy từ ghi chú.

### P623 · Lập đơn

Chọn danh mục hoặc tên riêng.

- Phụ thuộc P621 · TODO · Q + G · Go 58 Android/iOS
- Màn [Q](../frontend-specification/screen-inventory.md#q) [Z](../frontend-specification/screen-inventory.md#z) · [F35](../frontend-specification/api-mapping.md#f35) · API A129 → A94
- Module dự kiến `features/prescriptions/form` · Rủi ro KT8
- Kiểm tay và điều kiện đạt — Thử dòng có cả hai tên, thiếu liều, thêm nhiều dòng rồi lưu và kiểm Q.

### P624 · Sửa đơn

Sửa đúng đơn từ bản mới.

- Phụ thuộc P623 · TODO · Q + G · Go 58 Android/iOS
- Màn [Q](../frontend-specification/screen-inventory.md#q) [Z](../frontend-specification/screen-inventory.md#z) · [F36](../frontend-specification/api-mapping.md#f36) · API A95 → A97
- Module dự kiến `features/prescriptions/form` · Rủi ro Mất dòng
- Kiểm tay và điều kiện đạt — Đổi dòng giữa, cuộn và lưu, kiểm đủ mảng và xung đột.

### P625 · Thay chỉ dẫn

Giao dịch và xác nhận riêng.

- Phụ thuộc P622, P624 · TODO · Q + G · Go 58 Android/iOS
- Màn [Q](../frontend-specification/screen-inventory.md#q) [Z](../frontend-specification/screen-inventory.md#z) · [F37](../frontend-specification/api-mapping.md#f37) · API A96 → A98
- Module dự kiến `features/prescriptions/instructions` · Rủi ro Thay toàn bộ
- Kiểm tay và điều kiện đạt — Hủy thay, nhập Khac thiếu chi tiết, lỗi sau lưu đơn chỉ thử bước bảng sau đối chiếu.

### P626 · Đọc album

Đi theo MAN, dùng PhotoViewer.

- Phụ thuộc P607, P614 · TODO · Q + G · Go 58 Android/iOS
- Màn [J](../frontend-specification/screen-inventory.md#j) [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) [G](../frontend-specification/screen-inventory.md#g) · [F30](../frontend-specification/api-mapping.md#f30) · API A115 → A113 → A114 → A101 → A102
- Module dự kiến `features/gallery/read, platform/media` · Rủi ro KT2 KT6
- Kiểm tay và điều kiện đạt — Thử URL hết hạn, ảnh sai hồ sơ, máy thật qua LAN và B chỉ xem.

### P627 · So sánh ảnh

Lọc ngày tại máy.

- Phụ thuộc P626 · TODO · Q + G · Go 58 Android/iOS
- Màn [G](../frontend-specification/screen-inventory.md#g) · [F33](../frontend-specification/api-mapping.md#f33) · API —
- Module dự kiến `features/gallery/compare` · Rủi ro Bộ nhớ
- Kiểm tay và điều kiện đạt — Thử thiếu giờ và khác vị trí, zoom hai ảnh hợp lệ rồi trở lại đúng cuộn.

### P628 · Đợt và vị trí

Hai bước độc lập cho N.

- Phụ thuộc P626 · TODO · Q + G · Go 58 Android/iOS
- Màn [G](../frontend-specification/screen-inventory.md#g) · [F31](../frontend-specification/api-mapping.md#f31) · API A103 → A104
- Module dự kiến `features/gallery/location` · Rủi ro Trùng đợt
- Kiểm tay và điều kiện đạt — Thử nhãn trắng, lỗi bước hai rồi dùng lại đợt đã tạo.

### P629 · Chọn, tải và gắn ảnh

PhotoPicker và UploadProgress, dọn file khi kết thúc.

- Phụ thuộc P628 · TODO · Q + G · Go 58 Android/iOS
- Màn [G](../frontend-specification/screen-inventory.md#g) [C](../frontend-specification/screen-inventory.md#c) · [F32](../frontend-specification/api-mapping.md#f32) · API A99 → A105
- Module dự kiến `features/gallery/capture, platform/media` · Rủi ro KT2 HEIC
- Kiểm tay và điều kiện đạt — Chạy M06, thử hủy, quá cỡ và kiểm A114 trước thử lại liên kết.

## Phase 7 · Tích hợp và QA

### P71 · Hồi quy tích hợp hai vai trò

Đối chiếu tất cả slice và quyền với backend thật, không thêm chức năng.

- Phụ thuộc P601, P602, P603, P606, P609, P612, P613, P617, P618, P620, P625, P627, P629 và P43 đã nghiệm thu (G04, M01) · TODO · Q + G · Go 58 Android/iOS
- Màn tất cả · F01–39 · API toàn bảng
- Module dự kiến `test/integration, test/flows` · Rủi ro Dữ liệu thử thiếu
- Kiểm tay và điều kiện đạt — B tạo lượt và đơn, N đọc lại H/V/Q. N ghi điểm và ảnh, B mở W. Đổi chủ và thử 403.

### P72 · Nghiệm thu thiết bị

Kiểm UI, hiệu năng, bảo mật, vòng đời, tổng hợp kết quả. Chỉ đề xuất phát hành khi P71 và P72 đạt, đủ AC bắt buộc và không còn rủi ro an toàn chưa xử lý.

- Phụ thuộc P71, giữ G04 và kiểm lại M01 · TODO · Q + G · Go 58 Android/iOS
- Màn tất cả · F01–39 · API toàn bảng
- Module dự kiến `test/evidence, test/regression` · Rủi ro G04 T7
- Kiểm tay và điều kiện đạt — Chạy M01–07 và toàn bộ AC trên hai máy, kiểm log và file, ghi rõ giới hạn chưa đạt. Bao gồm ngoại lệ P41–42 đã duyệt chuyển sang M07, kiểm chữ 200%, TalkBack và VoiceOver trên L, đối chiếu focus hộp thoại sau khi tích hợp.
