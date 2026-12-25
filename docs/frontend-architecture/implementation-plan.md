# Kế hoạch giao việc · 43 task

[Đồ thị](task-dependencies.md) · [Kiến trúc](frontend-architecture.md) · [Rủi ro](technical-risks.md) · [Swagger UI](http://160.191.46.107:8090/swagger-ui/index.html#/) · [Cách đối chiếu API](api-integration-architecture.md#tra-cứu-api)

## Điều kiện bắt buộc của từng phiếu

- Khi kiểm thử luồng cần đăng nhập, dùng tài khoản QA đúng vai trò từ [danh sách tài khoản kiểm thử](usable_accounts.txt) theo [chiến lược kiểm thử](testing-strategy.md).

Các trường dưới đây áp dụng **cho từng ID**, cộng với nội dung riêng. Đích là kết quả của tiêu đề theo phạm vi và AC ghi ở phiếu. Trạng thái ban đầu TODO, chưa chạy. Chỉ nhận việc khi dependency đạt. Ghi BLOCKED nếu thiếu điều kiện kiểm chứng, không tự mở luồng khác.

- Đọc [spec](../frontend-specification/frontend-specification.md), [quyền](../frontend-specification/permission-matrix.md), [luồng](../frontend-specification/adjusted-user-flows.md), [navigation](../frontend-specification/navigation-specification.md), [cấu trúc](project-structure.md), [UI](design-system-architecture.md), [API](api-integration-architecture.md) và [stack](technology-stack.md). Link F chỉ input, output, validation và lỗi bắt buộc. Link màn chỉ AC và tương tác. A là method/path chính xác ở [bảng endpoint](api-integration-architecture.md#endpoint), số A là tham chiếu, không tự gọi tất cả trong một request.
- Ngoài phạm vi từng phiếu gồm mọi hành động ngoài phần giao, toàn bộ [G và KT bị hoãn](../frontend-specification/gap-analysis.md), thay backend, dữ liệu giả runtime và module native mới. Khi F xuất hiện ở task hạ tầng chỉ làm phần ghi rõ. Không bật nút đích chưa có. Tất cả = 18 màn, F01–39 và endpoint được phép trong phụ lục, chỉ kiểm thử ở phase 7.
- Mỗi slice gồm route/guard, screen, hook, DTO, mapper, validation, tải/rỗng/lỗi/thành công, cập nhật cache và test cạnh module trong mobile/src, theo [chiến lược test](testing-strategy.md). AC gồm kết quả kiểm tay ghi riêng, AC màn liên quan trong phạm vi bước, ca sai quyền và lỗi mạng, lệnh xanh. Từ 12 chạy **Q** ở mobile và khởi động **G** cho kiểm tay. 11 dùng lệnh riêng trước khi có Q. Xác minh [Go 58](expo-go-compatibility.md) trên AVD cho tác động runtime đến hết P71, hạ tầng thuần dùng test host rồi xác nhận qua task tích hợp ghi rõ. Cấm tự chuyển build.
- Phase 5 chọn F14 vì cả N và B có thể đọc và sửa dữ liệu của mình mà không cần bệnh án, chu kỳ, SMS hay MinIO. Đây là phép thử GET → form → PUT → đọc lại sau khi nền móng đăng nhập hoạt động. Chỉ mở phase 6 khi cả hai vai trò qua 51.

**Quy trình từ 14/12/2026** · P11–P71 kiểm tự động trên host (Q từ P12), G chỉ trên Android Emulator (AVD) bằng Expo Go SDK 58. Agent tự chạy backend thật trên Docker Desktop cục bộ và mở app theo [hướng dẫn](../../mobile/README.md#cài-và-chạy). P43, P51 và P71 cần các AC áp dụng trên AVD, kể cả M01 từ trong ứng dụng. Ca riêng phần cứng hoặc iOS ghi chờ P72, không tính đạt. P72 là QA cuối trên Android thật và iPhone thật. Kết quả hai máy ở các biên bản cũ chỉ phản ánh lần chạy đã ghi.

> [!NOTE]
> **Cập nhật kiến trúc (12/2026):** Toàn bộ phân hệ **Bác sĩ (`DOCTOR`)** và **Quản trị viên (`ADMIN`)** đã được tách sang ứng dụng Web [web/](../../web/README.md) (`drmayday-doctor-web`). Ứng dụng [mobile/](../../mobile/README.md) hiện phục vụ riêng **Bệnh nhân (`PATIENT`)** và chặn đăng nhập Bác sĩ (hướng dẫn sang Web). Các mục Phase 8 phía Bệnh nhân (`P802`–`P805`) đã triển khai trong `mobile/`, các mục phía Bác sĩ (`P801`, `P806`–`P808`) cùng toàn bộ phân hệ Quản trị đã triển khai trong `web/`. Các ca QA phần cứng trên Android thật và iPhone thật vẫn chờ P72.

## Phase 1 · Khởi tạo

[Biên bản ngày 14/12/2026](../../mobile/README.md#kiểm-chứng-p11-và-p12) · Đã mở và xoay ứng dụng trên AVD Pixel 8 và iPhone 15 Pro Max. A54 trả mã 1000 từ cả hai thiết bị khi kiểm tra ngoài ứng dụng.

### P11 · Khởi tạo mobile

Dùng template 58 đã kiểm tra trong thư mục tạm sạch, hợp nhất vào mobile giữ .gitignore. npm, strict, Router entry, orientation default, chỉ T làm điểm vào. Khai báo biến URL.

- Phụ thuộc không có · COMPLETED · `npm ls`, `npx expo install --check`, G · Go 58 AVD
- Màn — · hạ tầng chung · API —
- Module dự kiến `package.json, package-lock.json, app.json, tsconfig.json, .env.example` · Rủi ro Lệch bản Go
- Kiểm tay và điều kiện đạt — Xóa demo, mở T tối thiểu trong Expo Go trên Android Emulator qua ADB, xoay không khóa, ghi runtime và lock.

### P12 · Công cụ và kiểm tra tự động

Đặt scripts theo testing-strategy, typecheck extends expo/tsconfig.base. Kiểm peer, preset và render async.

- Phụ thuộc P11 · COMPLETED · Q + G · Go 58 AVD
- Màn — · hạ tầng chung · API —
- Module dự kiến `eslint.config.js, .editorconfig, jest.config.js, test/setup.ts, package.json` · Rủi ro Peer renderer
- Kiểm tay và điều kiện đạt — Render Text trong test, thử lỗi type và lint có chủ đích rồi hoàn nguyên, chạy lại sạch.

## Phase 2 · Nền tảng API

[Biên bản P21–P23](../../mobile/README.md#kiểm-chứng-p21-đến-p23) · Đã kiểm tra A54 qua Expo Go trên AVD Pixel 8 và iPhone 15 Pro Max, kể cả khi mất mạng.

### P21 · Cấu hình và hợp đồng

Validate origin theo môi trường. Định nghĩa envelope, decoder và registry chỉ các A trong phụ lục. DTO chi tiết đi với slice.

- Phụ thuộc P12 · COMPLETED · Q + G · Go 58 AVD
- Màn — · hạ tầng chung · API toàn bảng
- Module dự kiến `core/config, core/http/contracts, test/contracts` · Rủi ro Sai kiểu lồng
- Kiểm tay và điều kiện đạt — Thử URL trống, sai scheme, data thiếu, Void, 200 sai code và binary. So registry với spec.

### P22 · Transport và cache

Tách raw và client có port phiên. Chuẩn hóa lỗi, abort, timeout, single-flight GET, phân trang và generation.

- Phụ thuộc P21 · COMPLETED · Q + G · Go 58 AVD
- Màn — · hạ tầng chung · API —
- Module dự kiến `core/http, core/query, test/network` · Rủi ro Đua request
- Kiểm tay và điều kiện đạt — Giả lập hai subscriber, đổi chủ giữa request và mất mạng sau PUT. Một GET, không nhận phản hồi cũ, một PUT.

### P23 · Kết nối Java thật

Đọc A54 công khai và kiểm bộ khóa bằng transport trong smoke test. Dùng khung T hiện có để hiển thị trạng thái tải qua hook, chưa mở chọn dấu hiệu.

- Phụ thuộc P22 · COMPLETED · Q + G · Go 58 AVD
- Màn [T](../frontend-specification/screen-inventory.md#t) · [F01](../frontend-specification/api-mapping.md#f01) · API A54
- Module dự kiến `features/triage/api/config, test/integration/config` · Rủi ro Firewall và TLS
- Kiểm tay và điều kiện đạt — So cấu hình từ máy chủ và AVD, ngắt mạng báo lỗi an toàn, không ghi nội dung.

## Phase 3 · Phiên và điều hướng

### P31 · Kho phiên và phục hồi

Đặt coordinator, timer, rotation và port trước UI, kiểm dữ liệu A05 bằng test. Che đa nhiệm.

- Phụ thuộc P22 · COMPLETED · Q + G · Go 58 AVD · [105 test và kiểm đa nhiệm](../../mobile/README.md#kiểm-chứng-phase-3). Khôi phục phiên thật ở P33.
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F07](../frontend-specification/api-mapping.md#f07) · API A05
- Module dự kiến `core/session, platform/vault, features/auth/api/refresh` · Rủi ro Keychain còn dữ liệu
- Kiểm tay và điều kiện đạt — Dùng test đồng thời và file hỏng, chỉ một refresh, sai tag khóa đọc. Xác nhận khôi phục thật ở P33.

### P32 · Cây route và kiểm quyền

Tạo layout, khai báo kiểu và guard. Chỉ mount route có phần đã làm, root tab chưa có feature chỉ là khung tiêu đề. Test guard bằng fixture ngoài runtime.

- Phụ thuộc P31 · COMPLETED · Q + G · Go 58 AVD · [114 test và intent ngoài](../../mobile/README.md#kiểm-chứng-phase-3)
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [J](../frontend-specification/screen-inventory.md#j) [H](../frontend-specification/screen-inventory.md#h) [D](../frontend-specification/screen-inventory.md#d) [A](../frontend-specification/screen-inventory.md#a) · [F06](../frontend-specification/api-mapping.md#f06) [F07](../frontend-specification/api-mapping.md#f07) · API A03 → A05
- Module dự kiến `app, navigation, core/policy` · Rủi ro Router tự đăng ký file
- Kiểm tay và điều kiện đạt — Thử intent ngoài và sai role trong test, không thấy dữ liệu. Back và reset không về cây trước.

### P33 · Đăng nhập và thoát

Nối L và nút thoát A với coordinator, dùng control RN tối thiểu. Trước khi có T đầy đủ chỉ kiểm trực tiếp lối nhân viên và test cây N cô lập.

- Phụ thuộc P23, P32 · COMPLETED · Q + G · Go 58 AVD · [122 test, Java 2/2 và hai thiết bị](../../mobile/README.md#kiểm-chứng-phase-3)
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [A](../frontend-specification/screen-inventory.md#a) [J](../frontend-specification/screen-inventory.md#j) [D](../frontend-specification/screen-inventory.md#d) · [F06](../frontend-specification/api-mapping.md#f06) [F07](../frontend-specification/api-mapping.md#f07) [F11](../frontend-specification/api-mapping.md#f11) [F12](../frontend-specification/api-mapping.md#f12) · API A03 → A05 → A04
- Module dự kiến `features/auth, features/account/session, navigation` · Rủi ro KT3
- Kiểm tay và điều kiện đạt — Đăng nhập B, sai mật khẩu, khởi động lại, logout offline rồi online, kiểm phiên cũ không phục hồi. Kiểm N thật ở 43.

## Phase 4 · Nền tảng UI và tích hợp cổng vào

### P41 · Token và bố cục

Nạp font, [icon theo mẫu SVG](../assets/svg/README.md), safe area, ScreenFrame, TextBlock, ActionButton, StatusPanel, ConfirmDialog.

- Phụ thuộc P12 · COMPLETED theo ngoại lệ người dùng duyệt · Q đạt, xoay trên hai máy · [Biên bản P41](../../mobile/README.md#kiểm-chứng-p41)
- Màn — · hạ tầng chung · API —
- Module dự kiến `design, shared/ui, assets` · Rủi ro Font thiếu glyph
- Kiểm tay và điều kiện đạt — Xoay dọc và ngang, kiểm vùng an toàn và cuộn đến hành động cuối.

### P42 · Control và danh sách

Hoàn tất nhóm 2 trong design system, thay control tối thiểu trên L/A, giữ hành vi auth.

- Phụ thuộc P41, P33 · COMPLETED theo ngoại lệ người dùng duyệt · [157 test, G hai máy, đổi tab khi chưa lưu trong Jest](../../mobile/README.md#kiểm-chứng-p42)
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [A](../frontend-specification/screen-inventory.md#a) [J](../frontend-specification/screen-inventory.md#j) [H](../frontend-specification/screen-inventory.md#h) [D](../frontend-specification/screen-inventory.md#d) · [F06](../frontend-specification/api-mapping.md#f06) [F11](../frontend-specification/api-mapping.md#f11) [F12](../frontend-specification/api-mapping.md#f12) · API A03 → A04
- Module dự kiến `shared/forms, shared/ui, navigation/RootTabs, features/auth` · Rủi ro Bàn phím iOS
- Kiểm tay và điều kiện đạt — Xoay khi đang nhập trên L và kiểm tra giữ nội dung. Đổi tab khi sheet bẩn, thử ngày hủy và lỗi cuối trang trong test.

### P43 · Cổng sàng lọc và gắn phiên

Hoàn tất cổng trước nghiệm thu P51. Chỉ dùng gói được duyệt. Chặn phát hành khi thiếu gói, không thêm bypass.

- Phụ thuộc P42 · **COMPLETED** · [Kiểm chứng P43](../../mobile/README.md#kiểm-chứng-p43) · AVD qua luồng N/B và M01 ngoại tuyến. Người dùng xác nhận hai ca mở trình gọi bằng số thử an toàn và thiết bị thiếu trình gọi. Java QA qua A53 sau A05. G03 vẫn chỉ nhận tạo mới 201/1000, khóa gửi lại và cập nhật 200.
- Màn [T](../frontend-specification/screen-inventory.md#t) [L](../frontend-specification/screen-inventory.md#l) [J](../frontend-specification/screen-inventory.md#j) [D](../frontend-specification/screen-inventory.md#d) · [F01](../frontend-specification/api-mapping.md#f01) [F02](../frontend-specification/api-mapping.md#f02) [F03](../frontend-specification/api-mapping.md#f03) [F04](../frontend-specification/api-mapping.md#f04) [F05](../frontend-specification/api-mapping.md#f05) · API A54 → A56 → A57 → A53
- Module dự kiến `features/triage, platform/dialer, navigation` · Rủi ro G03 G04
- Kiểm tay và điều kiện đạt — Thử M01. Với số thử an toàn đã duyệt, nhấn “Đồng ý gọi” để mở ngay trình gọi và dừng tại đó. Kiểm từ chối, thiết bị thiếu trình gọi, luồng âm tính đăng nhập N gắn đúng một lần và B không gắn. Không gọi thật.

## Phase 5 · Lát cắt đầu tiên

### P51 · Xem và sửa hồ sơ cá nhân

Nối tab A, GET, mapper, sheet sửa, validate theo R, PUT, invalidation, test tích hợp cả hai role.

- **COMPLETED trong phạm vi F14** · 14/12/2026. P43 đã nghiệm thu. [Biên bản P51](../../mobile/README.md#kiểm-chứng-p51) ghi Q, Java QA và kiểm F14 trên AVD cho cả N/B.
- Nghiệm thu · P43 đạt đầy đủ, Q + G trên Go 58 AVD, N và B đều qua F14 theo đường vào hợp lệ. Chưa đạt thì giữ Phase 6 đóng.
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F14](../frontend-specification/api-mapping.md#f14) · API A12 → A13
- Module `features/account/person` · Chỉ gửi ngày sinh do người dùng chọn đầy đủ. Đối chiếu năm sau ghi.
- Kiểm tay và điều kiện đạt — Đổi một trường địa chỉ, kiểm payload tối thiểu, đóng mở A đọc lại, thử trống, sai chủ và timeout. Năm sinh giữ nguyên.

## Phase 6 · Triển khai tính năng

### P601 · Đăng ký bệnh nhân

Nối R vào L.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [L](../frontend-specification/screen-inventory.md#l) [R](../frontend-specification/screen-inventory.md#r) · [F08](../frontend-specification/api-mapping.md#f08) · API A06
- Module dự kiến `features/auth/register` · Rủi ro Trùng tài khoản
- Kiểm tay và điều kiện đạt — Thử sai xác nhận, trùng số rồi đăng ký hợp lệ, về L không tự login.

### P602 · Khôi phục mật khẩu

Form hai bước trong F.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [L](../frontend-specification/screen-inventory.md#l) [F](../frontend-specification/screen-inventory.md#f) · [F09](../frontend-specification/api-mapping.md#f09) · API A02 → A07
- Module dự kiến `features/auth/recovery` · Rủi ro KT6
- Kiểm tay và điều kiện đạt — Thử số lạ và đã có, mã sai, hết hạn, Back và đặt lại trên AVD với mã từ kênh SMS kiểm thử được duyệt. Kiểm nhận SMS trên điện thoại thật ở P72.

### P603 · Đổi mật khẩu

Sheet riêng từ A.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [A](../frontend-specification/screen-inventory.md#a) [L](../frontend-specification/screen-inventory.md#l) · [F10](../frontend-specification/api-mapping.md#f10) · API A01
- Module dự kiến `features/account/password` · Rủi ro 1007
- Kiểm tay và điều kiện đạt — Thử sai mật khẩu hiện tại rồi đổi thành công, không còn cache cũ.

### P604 · Hành chính bệnh nhân

Nạp song song hồ sơ cá nhân, lưu riêng.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F15](../frontend-specification/api-mapping.md#f15) · API A10 → A11
- Module dự kiến `features/account/patient` · Rủi ro Sai chủ
- Kiểm tay và điều kiện đạt — Thử sai số liên hệ, đổi nghề, lỗi A10 vẫn thấy A12.

### P605 · Đơn vị bác sĩ

Nhóm chỉ đọc.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F16](../frontend-specification/api-mapping.md#f16) · API A08
- Module dự kiến `features/account/doctor` · Rủi ro Thiếu person_id
- Kiểm tay và điều kiện đạt — Thử B có và thiếu branch, N không gọi A08.

### P606 · Hồ sơ ngoại tuyến

Lưu từng nhóm hợp lệ, kiểm hạn và xóa khi mất quyền.

- Phụ thuộc P604, P605 · TODO · Q + G · Go 58 AVD
- Màn [T](../frontend-specification/screen-inventory.md#t) [A](../frontend-specification/screen-inventory.md#a) · [F13](../frontend-specification/api-mapping.md#f13) · API —
- Module dự kiến `features/account/snapshot, platform/vault` · Rủi ro Hết hạn offline
- Kiểm tay và điều kiện đạt — Chạy M03, đổi role và sửa ciphertext, không lộ bản trước.

### P607 · Điều kiện nhật ký

Nạp khi focus và qua ngày.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [J](../frontend-specification/screen-inventory.md#j) · [F17](../frontend-specification/api-mapping.md#f17) · API A87 → A86
- Module dự kiến `features/diary/today, shared/clinical/WeekStrip` · Rủi ro KT4
- Kiểm tay và điều kiện đạt — Thử thiếu MAN, thiếu chu kỳ, thiếu ID và điểm 0. Lỗi khác rỗng.

### P608 · Ghi điểm mới

Mở E tạo khi chưa chấm.

- Phụ thuộc P607 · TODO · Q + G · Go 58 AVD
- Màn [J](../frontend-specification/screen-inventory.md#j) [E](../frontend-specification/screen-inventory.md#e) · [F19](../frontend-specification/api-mapping.md#f19) · API A87 → A85
- Module dự kiến `features/diary/entry` · Rủi ro Trùng ngày
- Kiểm tay và điều kiện đạt — Nhập 0/0, nhấn đôi, gửi một lần, J đọc tổng thật.

### P609 · Sửa hôm nay

Thêm mode sửa cùng form.

- Phụ thuộc P608 · TODO · Q + G · Go 58 AVD
- Màn [J](../frontend-specification/screen-inventory.md#j) [E](../frontend-specification/screen-inventory.md#e) · [F20](../frontend-specification/api-mapping.md#f20) · API A87 → A86 → A91
- Module dự kiến `features/diary/entry` · Rủi ro ID khác tên
- Kiểm tay và điều kiện đạt — Đổi ngày khi nền, chặn lưu cũ rồi sửa đúng ID, kiểm J.

### P610 · Danh sách bệnh án

B lọc và phân trang.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [D](../frontend-specification/screen-inventory.md#d) · [F22](../frontend-specification/api-mapping.md#f22) · API A71
- Module dự kiến `features/records/list` · Rủi ro G22
- Kiểm tay và điều kiện đạt — Đổi bộ lọc lúc trang 2 đang tải, cuộn cuối, bỏ trang cũ.

### P611 · Không gian bệnh án

Dựng W và sheet chuyển tuyến.

- Phụ thuộc P610 · TODO · Q + G · Go 58 AVD
- Màn [D](../frontend-specification/screen-inventory.md#d) [W](../frontend-specification/screen-inventory.md#w) · [F23](../frontend-specification/api-mapping.md#f23) · API A71 → A75
- Module dự kiến `features/records/workspace, shared/clinical/RecordHeader` · Rủi ro G23 KT5
- Kiểm tay và điều kiện đạt — Đổi hồ sơ CAP/MAN, sửa chẩn đoán tuyến trước, kiểm D và cuộn W.

### P612 · Tiền sử gia đình

Bổ sung nhóm B trong W.

- Phụ thuộc P611 · TODO · Q + G · Go 58 AVD
- Màn [W](../frontend-specification/screen-inventory.md#w) · [F39](../frontend-specification/api-mapping.md#f39) · API A71 → A75
- Module dự kiến `features/records/family` · Rủi ro G39 KT7
- Kiểm tay và điều kiện đạt — Thử Co thiếu mô tả và chuyển trạng thái cần xóa, chặn mất dữ liệu.

### P613 · Chu kỳ cũ

Dùng chung WeekStrip, W chỉ đọc MAN.

- Phụ thuộc P607, P611 · TODO · Q + G · Go 58 AVD
- Màn [J](../frontend-specification/screen-inventory.md#j) [W](../frontend-specification/screen-inventory.md#w) · [F18](../frontend-specification/api-mapping.md#f18) · API A88 → A86
- Module dự kiến `features/diary/history` · Rủi ro Lẫn patient_id
- Kiểm tay và điều kiện đạt — Mở cùng chu kỳ từ hai vai trò, ngày thiếu khác 0, B không có sửa.

### P614 · Lịch sử khám

Một danh sách dùng hai ngữ cảnh.

- Phụ thuộc P611 · TODO · Q + G · Go 58 AVD
- Màn [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) · [F21](../frontend-specification/api-mapping.md#f21) · API A70
- Module dự kiến `features/visits/history, shared/clinical/VisitRow` · Rủi ro KT3
- Kiểm tay và điều kiện đạt — Thử hai hồ sơ cùng ngày, W chỉ thấy lượt đúng hồ sơ, H rỗng về J.

### P615 · Chi tiết lần khám

Nối VisitRow tới V.

- Phụ thuộc P614 · TODO · Q + G · Go 58 AVD
- Màn [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) [V](../frontend-specification/screen-inventory.md#v) · [F24](../frontend-specification/api-mapping.md#f24) · API A65
- Module dự kiến `features/visits/detail` · Rủi ro DTO lồng
- Kiểm tay và điều kiện đạt — Thử lệch record, thiếu ngày hẹn và N không thấy dữ liệu dành cho B.

### P616 · Tạo lượt

Cho tạo từ W kể cả chưa có lượt.

- Phụ thuộc P615 · TODO · Q + G · Go 58 AVD
- Màn [W](../frontend-specification/screen-inventory.md#w) [X](../frontend-specification/screen-inventory.md#x) [V](../frontend-specification/screen-inventory.md#v) · [F25](../frontend-specification/api-mapping.md#f25) · API A60
- Module dự kiến `features/visits/form` · Rủi ro Timeout tạo
- Kiểm tay và điều kiện đạt — Thử sốt thiếu nhiệt độ, hẹn trước ngày khám, tạo hợp lệ rồi Back.

### P617 · Sửa lượt và ngày hẹn

Mode sửa từ V.

- Phụ thuộc P616 · TODO · Q + G · Go 58 AVD
- Màn [V](../frontend-specification/screen-inventory.md#v) [X](../frontend-specification/screen-inventory.md#x) · [F26](../frontend-specification/api-mapping.md#f26) · API A65 → A72
- Module dự kiến `features/visits/form` · Rủi ro KT10
- Kiểm tay và điều kiện đạt — Thử bỏ sốt khi đã lưu nhiệt độ, sửa ngày hẹn hợp lệ rồi xem V và H/W.

### P618 · Lần đo

Nối MeasurementGroup vào V và Y.

- Phụ thuộc P615 · TODO · Q + G · Go 58 AVD
- Màn [V](../frontend-specification/screen-inventory.md#v) [Y](../frontend-specification/screen-inventory.md#y) · [F27](../frontend-specification/api-mapping.md#f27) · API A68 → A59
- Module dự kiến `features/vitals` · Rủi ro G27
- Kiểm tay và điều kiện đạt — Thử SpO₂ 101, HA bằng nhau, số thập phân dấu phẩy rồi lưu và kiểm giờ.

### P619 · Đọc nghiệm pháp

TestBlock chỉ ở MAN cho B.

- Phụ thuộc P615 · TODO · Q + G · Go 58 AVD
- Màn [V](../frontend-specification/screen-inventory.md#v) · [F28](../frontend-specification/api-mapping.md#f28) · API A124
- Module dự kiến `features/stimulation/read` · Rủi ro Thiếu phiên
- Kiểm tay và điều kiện đạt — Thử CAP, MAN có kết quả và 404, không hiển thị âm tính giả.

### P620 · Thông tin phiên test

Kiểm phụ trách trước mở và lưu.

- Phụ thuộc P619 · TODO · Q + G · Go 58 AVD
- Màn [V](../frontend-specification/screen-inventory.md#v) [O](../frontend-specification/screen-inventory.md#o) · [F38](../frontend-specification/api-mapping.md#f38) · API A65 → A124 → A125
- Module dự kiến `features/stimulation/form` · Rủi ro Quyền lượt
- Kiểm tay và điều kiện đạt — Đổi Có sang Không, thử sai bác sĩ, kiểm ngày ẩn không gửi và tải lại V.

### P621 · Danh sách đơn

Nối theo hồ sơ, dùng DrugRows.

- Phụ thuộc P614 · TODO · Q + G · Go 58 AVD
- Màn [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) [Q](../frontend-specification/screen-inventory.md#q) · [F29](../frontend-specification/api-mapping.md#f29) · API A95
- Module dự kiến `features/prescriptions/list` · Rủi ro G29
- Kiểm tay và điều kiện đạt — Thử hai đơn cùng ngày và trang đủ 20, kiểm không ghép theo lượt.

### P622 · Đọc chỉ dẫn

Mở theo đơn đang chọn.

- Phụ thuộc P621 · TODO · Q + G · Go 58 AVD
- Màn [Q](../frontend-specification/screen-inventory.md#q) · [F34](../frontend-specification/api-mapping.md#f34) · API A95 → A96
- Module dự kiến `features/prescriptions/instructions` · Rủi ro Sai prescription_id
- Kiểm tay và điều kiện đạt — Đổi đơn khi tải, bảng rỗng không suy từ ghi chú.

### P623 · Lập đơn

Chọn danh mục hoặc tên riêng.

- Phụ thuộc P621 · TODO · Q + G · Go 58 AVD
- Màn [Q](../frontend-specification/screen-inventory.md#q) [Z](../frontend-specification/screen-inventory.md#z) · [F35](../frontend-specification/api-mapping.md#f35) · API A129 → A94
- Module dự kiến `features/prescriptions/form` · Rủi ro KT8
- Kiểm tay và điều kiện đạt — Thử dòng có cả hai tên, thiếu liều, thêm nhiều dòng rồi lưu và kiểm Q.

### P624 · Sửa đơn

Sửa đúng đơn từ bản mới.

- Phụ thuộc P623 · TODO · Q + G · Go 58 AVD
- Màn [Q](../frontend-specification/screen-inventory.md#q) [Z](../frontend-specification/screen-inventory.md#z) · [F36](../frontend-specification/api-mapping.md#f36) · API A95 → A97
- Module dự kiến `features/prescriptions/form` · Rủi ro Mất dòng
- Kiểm tay và điều kiện đạt — Đổi dòng giữa, cuộn và lưu, kiểm đủ mảng và xung đột.

### P625 · Thay chỉ dẫn

Giao dịch và xác nhận riêng.

- Phụ thuộc P622, P624 · TODO · Q + G · Go 58 AVD
- Màn [Q](../frontend-specification/screen-inventory.md#q) [Z](../frontend-specification/screen-inventory.md#z) · [F37](../frontend-specification/api-mapping.md#f37) · API A96 → A98
- Module dự kiến `features/prescriptions/instructions` · Rủi ro Thay toàn bộ
- Kiểm tay và điều kiện đạt — Hủy thay, nhập Khac thiếu chi tiết, lỗi sau lưu đơn chỉ thử bước bảng sau đối chiếu.

### P626 · Đọc album

Đi theo MAN, dùng PhotoViewer.

- Phụ thuộc P607, P614 · TODO · Q + G · Go 58 AVD
- Màn [J](../frontend-specification/screen-inventory.md#j) [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) [G](../frontend-specification/screen-inventory.md#g) · [F30](../frontend-specification/api-mapping.md#f30) · API A115 → A113 → A114 → A101 → A102
- Module dự kiến `features/gallery/read, platform/media` · Rủi ro KT2 KT6
- Kiểm tay và điều kiện đạt — Thử URL hết hạn, ảnh sai hồ sơ, URL ký từ MinIO trên AVD và B chỉ xem.

### P627 · So sánh ảnh

Lọc ngày tại máy.

- Phụ thuộc P626 · TODO · Q + G · Go 58 AVD
- Màn [G](../frontend-specification/screen-inventory.md#g) · [F33](../frontend-specification/api-mapping.md#f33) · API —
- Module dự kiến `features/gallery/compare` · Rủi ro Bộ nhớ
- Kiểm tay và điều kiện đạt — Thử thiếu giờ và khác vị trí, zoom hai ảnh hợp lệ rồi trở lại đúng cuộn.

### P628 · Đợt và vị trí

Hai bước độc lập cho N.

- Phụ thuộc P626 · TODO · Q + G · Go 58 AVD
- Màn [G](../frontend-specification/screen-inventory.md#g) · [F31](../frontend-specification/api-mapping.md#f31) · API A103 → A104
- Module dự kiến `features/gallery/location` · Rủi ro Trùng đợt
- Kiểm tay và điều kiện đạt — Thử nhãn trắng, lỗi bước hai rồi dùng lại đợt đã tạo.

### P629 · Chọn, tải và gắn ảnh

PhotoPicker và UploadProgress, dọn file khi kết thúc.

- Phụ thuộc P628 · TODO · Q + G · Go 58 AVD
- Màn [G](../frontend-specification/screen-inventory.md#g) [C](../frontend-specification/screen-inventory.md#c) · [F32](../frontend-specification/api-mapping.md#f32) · API A99 → A105
- Module dự kiến `features/gallery/capture, platform/media` · Rủi ro KT2 HEIC
- Kiểm tay và điều kiện đạt — Chạy M06, thử hủy, quá cỡ và kiểm A114 trước thử lại liên kết.

## Phase 7 · Tích hợp và QA

### P71 · Hồi quy tích hợp hai vai trò

Đối chiếu tất cả slice và quyền với backend thật, không thêm chức năng.

- Phụ thuộc P601, P602, P603, P606, P609, P612, P613, P617, P618, P620, P625, P627, P629 và P43 đã nghiệm thu (G04, M01) · TODO · Q + G · Go 58 AVD
- Màn tất cả · F01–39 · API toàn bảng
- Module dự kiến `test/integration, test/flows` · Rủi ro Dữ liệu thử thiếu
- Kiểm tay và điều kiện đạt — B tạo lượt và đơn, N đọc lại H/V/Q. N ghi điểm và ảnh, B mở W. Đổi chủ và thử 403.

### P72 · QA cuối trên Android thật và iPhone thật

Kiểm UI, hiệu năng, bảo mật, vòng đời, tổng hợp kết quả. Chỉ đề xuất phát hành khi P71 và P72 đạt, đủ AC bắt buộc và không còn rủi ro an toàn chưa xử lý.

- Phụ thuộc P71, giữ G04 và kiểm lại M01 · TODO · Q + G · Go 58 trên cả hai máy thật
- Màn tất cả · F01–39 · API toàn bảng
- Module dự kiến `test/evidence, test/regression` · Rủi ro G04 T7
- Kiểm tay và điều kiện đạt — Chạy M01–07 và toàn bộ AC trên hai máy, kiểm log và file, ghi rõ giới hạn chưa đạt. Trong M07, xoay dọc và ngang khi đang sửa biểu mẫu, kiểm tra dữ liệu nhập, lỗi và các nút thao tác.

## Phase 8 · Mở rộng luồng Bệnh nhân & Bác sĩ (API mới sau `69d5562`)

Triển khai các API nghiệp vụ Bệnh nhân (N) và Bác sĩ (B) đã sẵn sàng ở backend nhưng chưa nối đủ trên frontend (không mở các API Admin/RBAC/Chi nhánh/Danh mục ghi và không mở phần nộp server `F44–45`, `F59–62`).

### P801 · Hoàn tất 3 API đã đăng ký trong `registry.ts` nhưng chưa có caller

Nối form ghi kết quả CLS (`A93`), form ghi bảng hoạt động bệnh (`CL02`) cho bác sĩ trên màn `K` ([ClinicalDataScreen.tsx](../../mobile/src/features/clinical/ClinicalDataScreen.tsx)), và nạp lại câu trả lời đã lưu (`FB03`) trên màn `I` (bệnh nhân mở lại hồ sơ) và màn `B` (bác sĩ xem bản tự khai).

- Phụ thuộc P71 · IMPLEMENTED (N trong `mobile/`, B trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [K](../frontend-specification/screen-inventory.md#k) [I](../frontend-specification/screen-inventory.md#i) [B](../frontend-specification/screen-inventory.md#b) · [F42](../frontend-specification/api-mapping.md#f42) [F43](../frontend-specification/api-mapping.md#f43) [F48](../frontend-specification/api-mapping.md#f48) [F53](../frontend-specification/api-mapping.md#f53) [F57](../frontend-specification/api-mapping.md#f57) · API A93, CL02, FB03
- Module dự kiến `features/clinical, features/intake, features/records` · Rủi ro Sai quyền N/B
- Kiểm tay và điều kiện đạt — B ghi CLS (`A93`) và bảng hoạt động bệnh (`CL02`) đọc lại khớp trên N; N đóng/mở lại tự khai thấy lại đáp án từ `FB03`; N không thấy nút ghi.

### P802 · Ảnh đại diện hồ sơ cá nhân

Thêm tải lên (`AV01`), xóa (`AV02`) và hiển thị ảnh đại diện (`AV03` qua `avatar_url`) trên màn `A` cho cả N và B.

- Phụ thuộc P51 · IMPLEMENTED (N trong `mobile/`, B & Admin trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [A](../frontend-specification/screen-inventory.md#a) · [F14](../frontend-specification/api-mapping.md#f14) · API AV01, AV02, AV03
- Module dự kiến `features/account/person, platform/media` · Rủi ro URL ký hết hạn, quá cỡ tệp
- Kiểm tay và điều kiện đạt — Tải ảnh hợp lệ, đọc lại `A12` hiện `avatar_url`, xóa ảnh về mặc định, không gửi Bearer vào URL ký.

### P803 · Sửa, xóa đợt, vị trí, ảnh tổn thương & tệp đính kèm

Bổ sung thao tác đổi tên/xóa đợt (`A109`, `A106`, `A112`), đổi tên/xóa vị trí (`A110`, `A107`), sửa/xóa ảnh tổn thương (`A111`, `A108`) và xóa tệp không còn tham chiếu (`A100`) cho N trên màn `G`/`C`.

- Phụ thuộc P629 · IMPLEMENTED (`mobile/` cho N) · Q + G · Go 58 AVD
- Màn [G](../frontend-specification/screen-inventory.md#g) [C](../frontend-specification/screen-inventory.md#c) · [F31](../frontend-specification/api-mapping.md#f31) [F32](../frontend-specification/api-mapping.md#f32) · API A100, A106–112
- Module dự kiến `features/gallery` · Rủi ro Xóa đợt còn con (1005)
- Kiểm tay và điều kiện đạt — Xóa yêu cầu `ConfirmDialog`; xóa đợt còn vị trí hiển thị lỗi 1005 rõ ràng; B không thấy nút sửa/xóa.

### P804 · Đăng ký token thông báo & Lịch sử sàng lọc cờ đỏ

Bổ sung đăng ký device token (`N04`) trong luồng `N` (khi có token hợp lệ) và xem lịch sử các phiên báo động đỏ ở chế độ chỉ đọc (`A55`) từ `H` (cho N) và `W` (cho B).

- Phụ thuộc P71 · IMPLEMENTED (N trong `mobile/`, B trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [N](../frontend-specification/screen-inventory.md#n) [H](../frontend-specification/screen-inventory.md#h) [W](../frontend-specification/screen-inventory.md#w) · [F49](../frontend-specification/api-mapping.md#f49) [F63](../frontend-specification/api-mapping.md#f63) · API N04, A55
- Module dự kiến `features/notifications, features/triage` · Rủi ro Lộ phiên người khác (403)
- Kiểm tay và điều kiện đạt — N chỉ thấy phiên đỏ của mình; B xem được theo bệnh nhân hợp lệ; không có nút sửa phiên cũ.

### P805 · Ảnh đính kèm câu trả lời & danh sách template tự khai

Bổ sung nạp danh sách mẫu đang hoạt động (`FB05`) và tải/xem/xóa ảnh đính kèm theo câu trả lời form động (`AI01`, `AI02`, `AI03`) trong luồng tự khai `I` và màn xem của bác sĩ `B`.

- Phụ thuộc P801 · IMPLEMENTED (N trong `mobile/`, B trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [I](../frontend-specification/screen-inventory.md#i) [B](../frontend-specification/screen-inventory.md#b) · [F40](../frontend-specification/api-mapping.md#f40) [F41](../frontend-specification/api-mapping.md#f41) [F42](../frontend-specification/api-mapping.md#f42) · API FB05, AI01, AI02, AI03
- Module dự kiến `features/intake, features/records` · Rủi ro Tệp ảnh lớn, mất liên kết answer_id
- Kiểm tay và điều kiện đạt — N đính ảnh vào câu hỏi có hỗ trợ ảnh, xem lại và xóa được; B xem ảnh ở chế độ chỉ đọc.

### P806 · Tạo hồ sơ từ danh bạ, chi tiết bệnh án, bối cảnh/tiền sử & chẩn đoán

Cho phép B tạo hồ sơ đầu tiên từ danh bạ bệnh nhân đã đối chiếu (`A61` từ màn `S`), nạp chi tiết bệnh án (`A69`) trên màn `B`, và cập nhật độc lập bối cảnh dị ứng (`A78`), nhiễm trùng CAP (`A81`), đợt cũ MAN (`A82`), tiền sử bản thân (`A83`) và chẩn đoán xác định CAP/MAN (`A76`/`A79`).

- Phụ thuộc P801 · IMPLEMENTED (N trong `mobile/`, B trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [S](../frontend-specification/screen-inventory.md#s) [W](../frontend-specification/screen-inventory.md#w) [B](../frontend-specification/screen-inventory.md#b) · [F50](../frontend-specification/api-mapping.md#f50) [F53](../frontend-specification/api-mapping.md#f53) [F58](../frontend-specification/api-mapping.md#f58) · API A61, A69, A76, A78, A79, A81, A82, A83
- Module dự kiến `features/patients, features/records` · Rủi ro Ghi đè trường không đổi
- Kiểm tay và điều kiện đạt — Lưu từng khối độc lập rồi tải lại `A69`; tạo hồ sơ từ `S` chuyển sang `W` đúng mã mới.

### P807 · Khám lâm sàng CAP/MAN & Bảng tổn thương lặp

Bổ sung form cập nhật khám lâm sàng theo thể CAP (`A77`) / MAN (`A80`) trên màn `K` và màn bảng tổn thương lặp `M` (`A133` danh mục đặc điểm sẩn, `A67` danh sách, `A58` thêm, `A74` sửa, `A63` xóa).

- Phụ thuộc P801 · IMPLEMENTED (N trong `mobile/`, B trong `web/`) · Q + G · Go 58 AVD / Web
- Màn [K](../frontend-specification/screen-inventory.md#k) [M](../frontend-specification/screen-inventory.md#m) [V](../frontend-specification/screen-inventory.md#v) · [F55](../frontend-specification/api-mapping.md#f55) [F56](../frontend-specification/api-mapping.md#f56) · API A77, A80, A133, A67, A58, A74, A63
- Module dự kiến `features/clinical, features/lesions` · Rủi ro Lệch payload CAP vs MAN
- Kiểm tay và điều kiện đạt — Thêm/sửa/xóa dòng tổn thương theo đúng `record_type`; lưu khám CAP/MAN rồi đọc lại `A65`.

### P808 · Kết quả chi tiết nghiệm pháp kích thích CIndU

Mở rộng màn `O` để bác sĩ phụ trách lượt MAN nạp danh mục loại nghiệm pháp (`A119`), thêm hàng loạt (`A121`), sửa (`A123`) và xóa (`A122`) từng dòng kết quả nghiệm pháp.

- Phụ thuộc P620 · IMPLEMENTED (`web/` cho B) · Web build & test
- Màn [O](../frontend-specification/screen-inventory.md#o) [V](../frontend-specification/screen-inventory.md#v) · [F54](../frontend-specification/api-mapping.md#f54) · API A119, A121, A122, A123
- Module dự kiến `features/stimulation` · Rủi ro Vi phạm XOR ngưỡng, NRS ngoài 0–10
- Kiểm tay và điều kiện đạt — Thêm, sửa, xóa dòng kết quả trên phiên test đã tồn tại, nạp lại `A124` khớp dữ liệu; chặn gửi đồng thời cả `numeric_threshold` và `text_threshold`.
