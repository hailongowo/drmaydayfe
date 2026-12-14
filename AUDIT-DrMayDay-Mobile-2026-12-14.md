# DrMayDay Mobile · Kiểm toán triển khai ngày 14/12/2026

**Quyết định đề xuất — Giữ P43 ở BLOCKED. Chưa mở P51.** Nhánh main tại bf0de2f cộng toàn bộ thay đổi cục bộ trước audit. Bản này chỉ ghi nhận bằng chứng, không sửa ứng dụng.

## A. Tóm tắt điều hành

- Phase 4. Có mã riêng cho 11/43 task (25,58%). Ba task có đủ bằng chứng theo AC riêng (6,98%). 10 task ghi COMPLETED, trong đó P41–42 có ngoại lệ. Kết quả này đo số task có mã, không đo công sức.
- 9/39 F có ít nhất một phần mã nghiệp vụ, gồm F01–07 và F11–12. T, L và A có tương tác. J, H, D chỉ có tiêu đề. 12 route còn lại chưa có. Chưa có bằng chứng E2E xuyên vai trò trên bản hiện tại.
- 46/46 cặp method và path tìm thấy trong Java. 7 thao tác có chỗ gọi, 4 có đường chạy khi cấu hình hợp lệ, 3 chờ gói duyệt. 39 thao tác chưa có slice. Java và tài liệu còn lệch. A53 chưa được xác minh với tài khoản N thật.
- **1 P0, 2 P1, 2 P2, 0 P3** trong mã và tài liệu mobile. P0 là lỗi tiềm ẩn trong nhánh hiện bị khóa. G04 là điều kiện chặn phát hành độc lập. Mục D tách riêng chênh lệch hợp đồng, không cộng hai lần.
- Các bước host trong Q đạt, kiểm tra Expo chỉ có giá trị offline. Integration trả 1 vì thiếu đầu vào test. Không có thiết bị kết nối để chạy G. Không có căn cứ cho phép phát hành.

## B. Tiến độ và phụ thuộc

Đối chiếu AGENTS.md, implementation-plan.md dòng 7–14, task-dependencies.md và testing-strategy.md. Chấp nhận biên bản có bước, kết quả và môi trường cho AC nền móng không bị thay đổi, kết hợp kiểm tra source và chạy lại host. Không mang kết quả runtime cũ sang các luồng đã đổi. Nếu yêu cầu chạy lại G trên đúng working tree thì **0 task có G mới**. VERIFIED ở đây là theo phạm vi từng phiếu, không phải nghiệm thu feature.

Mẫu số 43 phiếu trừ 0 DEFERRED. Tử số có mã gồm VERIFIED 3 + IMPLEMENTED 6 + INCORRECT 1 + BLOCKED có mã 1. VERIFIED = 3/43. BLOCKED tổng 2 gồm P43 và P51. NOT STARTED 31 gồm P601–629, P71, P72. PARTIAL, UNKNOWN, DEFERRED đều 0. Ưu tiên BLOCKED cho phiếu đang làm và phiếu kế tiếp chưa đủ điều kiện. Các phiếu xa chưa có deliverable giữ NOT STARTED và ghi dependency. Mỗi phiếu đếm một lần, không gán phần trăm cho phần làm dở.

| Phase | Mốc | Có mã / tổng | VERIFIED / tổng | Điều kiện còn mở |
|---|---|---|---|---|
| 1 | Khởi tạo | 2/2 · 100% | 2/2 · 100% | G lịch sử |
| 2 | API | 3/3 · 100% | 1/3 · 33,33% | P22, P23 |
| 3 | Phiên và điều hướng | 3/3 · 100% | 0/3 · 0% | Kiểm lại với P43 |
| 4 | UI và cổng | 3/3 · 100% | 0/3 · 0% | P43, ngoại lệ P72 |
| 5 | Hồ sơ | 0/1 · 0% | 0/1 · 0% | P43 |
| 6 | Nghiệp vụ | 0/29 · 0% | 0/29 · 0% | P51 cả N và B |
| 7 | QA | 0/2 · 0% | 0/2 · 0% | 13 đầu cuối → P71 → P72 |

Dòng kế hoạch nằm cạnh ID. Cột cuối liệt kê đầu vào bắt buộc, kể cả đầu vào có bằng chứng lịch sử. Với các phiếu chưa có mã, cột AC là ca cần thực hiện ngoài AC chung, quyền, lỗi mạng, Q và G hai nền tảng. Tên module sau chữ “Thiếu” lấy từ kế hoạch, đã kiểm tra thêm cây route và chỗ gọi API.

| Phase | Task ID | Deliverable | Trạng thái | Bằng chứng | AC còn thiếu hoặc kết quả | Blocker / phụ thuộc |
|---|---|---|---|---|---|---|
| 1 | P11 · L20 | Khởi tạo mobile | VERIFIED | package.json:5–25, tsconfig.json:4, app.json:5–11, lock v3, README:96–107 | Đã có biên bản xoay, mở T hai OS | không có |
| 1 | P12 · L29 | Công cụ và kiểm tra tự động | VERIFIED | package.json:9–17, jest.config.js, README:97–99, 16 suite | Đã có test âm lint và TS, render, Q chạy lại | P11 |
| 2 | P21 · L42 | Cấu hình và hợp đồng | VERIFIED | environment.ts:1–20, registry.ts:10–56, decode.ts:33–58, registry.test.ts:14–48 | Đủ AC host trong phạm vi registry, DTO theo slice | P12 |
| 2 | P22 · L51 | Transport và cache | INCORRECT | client.ts:51–115, cache.ts:14–52, pages.ts:19–41, client.test.ts:24–138 | 401 khi ghi và snapshot sau invalidate, P1-002 và P2-001 | P21 |
| 2 | P23 · L60 | Kết nối Java thật | IMPLEMENTED | useConfigStatus.ts:12–44, integration/config.test.ts:5–12, README:122–126 | So phiên bản hai máy sau thay đổi P43, integration hiện bị khóa | P22 |
| 3 | P31 · L71 | Kho phiên và phục hồi | IMPLEMENTED | coordinator.ts:33–140, vault/index.ts:23–49, coordinator.test.ts, README:134–137 | Tái kiểm resume/rotation cùng gate, lỗi 401 ghi | P22 |
| 3 | P32 · L80 | Cây route và kiểm quyền | IMPLEMENTED | RootStack.tsx:10–18, RootTabs.tsx:31–48, RootStack.test.tsx:23–158, README:141–142 | Kiểm lại vòng refresh → T → cây riêng khi có cảnh báo | P31 |
| 3 | P33 · L89 | Đăng nhập và thoát | IMPLEMENTED | LoginScreen.tsx:22–64, session.ts:5–12, README:148–151 | B từng qua, chưa chạy lại Back, khôi phục, logout hai OS với provider mới. N thuộc P43 | P23, P32 |
| 4 | P41 · L100 | Token và bố cục | IMPLEMENTED | design/tokens/index.ts, ScreenFrame.tsx, Foundation.test.tsx, README:174–185 | Ngoại lệ P72 về focus, chữ 200%, trình đọc | P12 |
| 4 | P42 · L109 | Control và danh sách | IMPLEMENTED | FormSheet.tsx:49–103, Controls.test.tsx, ResourceList.test.tsx, README:204–214 | Đọc L hai nền tảng dời P72, sheet thật chờ P51 | P41, P33 |
| 4 | P43 · L118 | Cổng sàng lọc và gắn phiên | BLOCKED | gate.ts:24–138, Questionnaire.tsx:14–104, api/screening.ts:19–62, gate.test.tsx, README:222–246 | G04, M01, G03, A53 N thật, iPhone và các lỗi mục F | P42 + G04, KT3 |
| 5 | P51 · L129 | Xem và sửa hồ sơ cá nhân F14 | BLOCKED | Thiếu features/account/person và test slice | Đổi một trường địa chỉ, kiểm payload tối thiểu, đóng mở A đọc lại, thử trống, sai chủ và timeout. Năm sinh giữ nguyên. | P43 |
| 6 | P601 · L140 | Đăng ký bệnh nhân F08 | NOT STARTED | Thiếu features/auth/register và test slice | Thử sai xác nhận, trùng số rồi đăng ký hợp lệ, về L không tự login. | P51 |
| 6 | P602 · L149 | Khôi phục mật khẩu F09 | NOT STARTED | Thiếu features/auth/recovery và test slice | Thử số lạ và đã có, mã sai, hết hạn, Back và đặt lại với SMS kiểm thử. | P51 |
| 6 | P603 · L158 | Đổi mật khẩu F10 | NOT STARTED | Thiếu features/account/password và test slice | Thử sai mật khẩu hiện tại rồi đổi thành công, không còn cache cũ. | P51 |
| 6 | P604 · L167 | Hành chính bệnh nhân F15 | NOT STARTED | Thiếu features/account/patient và test slice | Thử sai số liên hệ, đổi nghề, lỗi A10 vẫn thấy A12. | P51 |
| 6 | P605 · L176 | Đơn vị bác sĩ F16 | NOT STARTED | Thiếu features/account/doctor và test slice | Thử B có và thiếu branch, N không gọi A08. | P51 |
| 6 | P606 · L185 | Hồ sơ ngoại tuyến F13 | NOT STARTED | Thiếu features/account/snapshot và test slice | Chạy M03, đổi role và sửa ciphertext, không lộ bản trước. | P604, P605 |
| 6 | P607 · L194 | Điều kiện nhật ký F17 | NOT STARTED | Thiếu features/diary/today và test slice | Thử thiếu MAN, thiếu chu kỳ, thiếu ID và điểm 0. Lỗi khác rỗng. | P51 |
| 6 | P608 · L203 | Ghi điểm mới F19 | NOT STARTED | Thiếu features/diary/entry và test slice | Nhập 0/0, nhấn đôi, gửi một lần, J đọc tổng thật. | P607 |
| 6 | P609 · L212 | Sửa hôm nay F20 | NOT STARTED | Thiếu features/diary/entry và test slice | Đổi ngày khi nền, chặn lưu cũ rồi sửa đúng ID, kiểm J. | P608 |
| 6 | P610 · L221 | Danh sách bệnh án F22 | NOT STARTED | Thiếu features/records/list và test slice | Đổi bộ lọc lúc trang 2 đang tải, cuộn cuối, bỏ trang cũ. | P51 |
| 6 | P611 · L230 | Không gian bệnh án F23 | NOT STARTED | Thiếu features/records/workspace và test slice | Đổi hồ sơ CAP/MAN, sửa chẩn đoán tuyến trước, kiểm D và cuộn W. | P610 |
| 6 | P612 · L239 | Tiền sử gia đình F39 | NOT STARTED | Thiếu features/records/family và test slice | Thử Co thiếu mô tả và chuyển trạng thái cần xóa, chặn mất dữ liệu. | P611 |
| 6 | P613 · L248 | Chu kỳ cũ F18 | NOT STARTED | Thiếu features/diary/history và test slice | Mở cùng chu kỳ từ hai vai trò, ngày thiếu khác 0, B không có sửa. | P607, P611 |
| 6 | P614 · L257 | Lịch sử khám F21 | NOT STARTED | Thiếu features/visits/history và test slice | Thử hai hồ sơ cùng ngày, W chỉ thấy lượt đúng hồ sơ, H rỗng về J. | P611 |
| 6 | P615 · L266 | Chi tiết lần khám F24 | NOT STARTED | Thiếu features/visits/detail và test slice | Thử lệch record, thiếu ngày hẹn và N không thấy dữ liệu dành cho B. | P614 |
| 6 | P616 · L275 | Tạo lượt F25 | NOT STARTED | Thiếu features/visits/form và test slice | Thử sốt thiếu nhiệt độ, hẹn trước ngày khám, tạo hợp lệ rồi Back. | P615 |
| 6 | P617 · L284 | Sửa lượt và ngày hẹn F26 | NOT STARTED | Thiếu features/visits/form và test slice | Thử bỏ sốt khi đã lưu nhiệt độ, sửa ngày hẹn hợp lệ rồi xem V và H/W. | P616 |
| 6 | P618 · L293 | Lần đo F27 | NOT STARTED | Thiếu features/vitals và test slice | Thử SpO₂ 101, HA bằng nhau, số thập phân dấu phẩy rồi lưu và kiểm giờ. | P615 |
| 6 | P619 · L302 | Đọc nghiệm pháp F28 | NOT STARTED | Thiếu features/stimulation/read và test slice | Thử CAP, MAN có kết quả và 404, không hiển thị âm tính giả. | P615 |
| 6 | P620 · L311 | Thông tin phiên test F38 | NOT STARTED | Thiếu features/stimulation/form và test slice | Đổi Có sang Không, thử sai bác sĩ, kiểm ngày ẩn không gửi và tải lại V. | P619 |
| 6 | P621 · L320 | Danh sách đơn F29 | NOT STARTED | Thiếu features/prescriptions/list và test slice | Thử hai đơn cùng ngày và trang đủ 20, kiểm không ghép theo lượt. | P614 |
| 6 | P622 · L329 | Đọc chỉ dẫn F34 | NOT STARTED | Thiếu features/prescriptions/instructions và test slice | Đổi đơn khi tải, bảng rỗng không suy từ ghi chú. | P621 |
| 6 | P623 · L338 | Lập đơn F35 | NOT STARTED | Thiếu features/prescriptions/form và test slice | Thử dòng có cả hai tên, thiếu liều, thêm nhiều dòng rồi lưu và kiểm Q. | P621 |
| 6 | P624 · L347 | Sửa đơn F36 | NOT STARTED | Thiếu features/prescriptions/form và test slice | Đổi dòng giữa, cuộn và lưu, kiểm đủ mảng và xung đột. | P623 |
| 6 | P625 · L356 | Thay chỉ dẫn F37 | NOT STARTED | Thiếu features/prescriptions/instructions và test slice | Hủy thay, nhập Khac thiếu chi tiết, lỗi sau lưu đơn chỉ thử bước bảng sau đối chiếu. | P622, P624 |
| 6 | P626 · L365 | Đọc album F30 | NOT STARTED | Thiếu features/gallery/read và test slice | Thử URL hết hạn, ảnh sai hồ sơ, máy thật qua LAN và B chỉ xem. | P607, P614 |
| 6 | P627 · L374 | So sánh ảnh F33 | NOT STARTED | Thiếu features/gallery/compare và test slice | Thử thiếu giờ và khác vị trí, zoom hai ảnh hợp lệ rồi trở lại đúng cuộn. | P626 |
| 6 | P628 · L383 | Đợt và vị trí F31 | NOT STARTED | Thiếu features/gallery/location và test slice | Thử nhãn trắng, lỗi bước hai rồi dùng lại đợt đã tạo. | P626 |
| 6 | P629 · L392 | Chọn, tải và gắn ảnh F32 | NOT STARTED | Thiếu features/gallery/capture và test slice | Chạy M06, thử hủy, quá cỡ và kiểm A114 trước thử lại liên kết. | P628 |
| 7 | P71 · L403 | Hồi quy tích hợp hai vai trò F01–39 | NOT STARTED | Chỉ có 3 smoke test, thiếu test/flows | B tạo lượt và đơn, N đọc lại H/V/Q. N ghi điểm và ảnh, B mở W. Đổi chủ và thử 403. | P601, P602, P603, P606, P609, P612, P613, P617, P618, P620, P625, P627, P629 |
| 7 | P72 · L412 | Nghiệm thu thiết bị F01–39 | NOT STARTED | Thiếu test/evidence, test/regression | Chạy M01–07 và toàn bộ AC trên hai máy, kiểm log và file, ghi rõ giới hạn chưa đạt. Bao gồm ngoại lệ P41–42 đã duyệt chuyển sang M07, kiểm chữ 200%, TalkBack và VoiceOver trên L, đối chiếu focus hộp thoại sau khi tích hợp. | P71 |

Git cho thấy nền móng 9ccd4fd → 0431b43 → dc6016f → bf0de2f, sau đó P43 trong working tree. Không thấy phiếu sau P43 bị làm vượt thứ tự. Không suy thứ tự nội bộ trong cùng commit. P41 chỉ cần P12. P42 dựa trên P33 và P41 theo ngoại lệ đã duyệt. Cần mở lại P22 để sửa lỗi trước nghiệm thu P43. Không có phiếu TODO mới đủ điều kiện. Đã so khớp 43 ID và 60 cạnh phụ thuộc với task-dependencies.md. Các màn tiêu đề nằm trong P32, không tính thành triển khai phase 6.

## C. Ma trận F01–F39 và nghiệm thu màn

K là khách, N là người bệnh, B là bác sĩ. Cột quyền là điều kiện phải đạt theo permission-matrix.md:7–45. Với phần chưa làm, mã API là đích theo api-mapping.md, chưa có handler, request, mapper, trạng thái kết quả, guard tài nguyên hay test feature. Test trong bảng là tên rút gọn của suite, gồm cả integration có điều kiện. AC tham chiếu dòng trong screen-inventory.md. Không có AC màn nào được ký đạt trọn vẹn trên bản này.

| Feature / task | Màn hình | UI | Logic | API | Quyền | AC | Test | Trạng thái | Vấn đề |
|---|---|---|---|---|---|---|---|---|---|
| F01 Mở sàng lọc · P23, P43 | T | Trạng thái A54 | useConfigStatus → checkRemote | A54 | K · Trước định danh, dữ liệu vừa nhập | T:47 | config, BootstrapScreen | PARTIAL | Chưa có gói G04 |
| F02 Chọn dấu hiệu hoặc không có · P43 | T | Questionnaire ẩn | gate.select | Cục bộ | K · Cục bộ theo phiên, không cấp quyền API | T:47 | gate | BLOCKED | G04, P0-001 |
| F03 Gửi phiên mới · P43 | T | Tiếp tục ẩn | gate.send → submit → verify | A56 | K · Trước định danh, dữ liệu vừa nhập | T:47 | gate, triage | BLOCKED | G03, G04 |
| F04 Xác nhận và mở trình gọi · P43 | T | Modal ẩn | decide → dial → recordPress | A57 | K · Trước định danh, dữ liệu vừa nhập | T:47 | gate, triage | BLOCKED | G04, P0-001 |
| F05 Gắn phiên vừa nhập · P43 | L | L chờ gắn ẩn | provider → bind → attach | A53 | N · Phiên ẩn danh vừa nhập, chỉ N hiện tại | L:59 | RootStack, gate | BLOCKED | KT3, P1-001/002, chưa có test Java A53 |
| F06 Đăng nhập · P32, P33, P42 | L | L nhân viên | signIn → login → start | A03 | K · Trước định danh, dữ liệu vừa nhập | L:59 | LoginScreen, RootStack, session | PARTIAL | B có lối vào, N bị khóa |
| F07 Khôi phục hoặc hết hạn · P31, P32, P33 | A | Provider | restore → recheck → refresh | A05 | N+B · Tài khoản hiện tại, không nhận person_id ngoài phiên | A:95 | coordinator, vault, refresh | INCORRECT | 401 ghi bị bỏ qua, P1-002 |
| F08 Đăng ký · P601 | R | Thiếu | Thiếu | A06 | K · Trước định danh, dữ liệu vừa nhập | R:71 | — | NOT STARTED | Thiếu slice P601 |
| F09 Xin mã và đặt lại · P602 | F | Thiếu | Thiếu | A02 → A07 | K · Trước định danh, dữ liệu vừa nhập | F:83 | — | NOT STARTED | Thiếu slice P602 |
| F10 Đổi mật khẩu · P603 | A | Chỉ Logout | Thiếu | A01 | N+B · Tài khoản hiện tại, không nhận person_id ngoài phiên | A:95 | — | NOT STARTED | Thiếu slice P603 |
| F11 Đăng xuất trực tuyến · P33, P42 | A | A → Logout | signOut → reset + revoke | A04 | N+B · Tài khoản hiện tại, không nhận person_id ngoài phiên | A:95 | coordinator, session | IMPLEMENTED | Chưa chạy lại với P43 |
| F12 Thoát khi ngoại tuyến · P33, P42 | A | A → Logout | reset trước kết quả mạng | Cục bộ | N+B · Cục bộ theo phiên, không cấp quyền API | A:95 | coordinator, vault | IMPLEMENTED | Chưa có snapshot F13 để thử đổi chủ |
| F13 Đọc bản lưu hồ sơ · P606 | A | Chỉ Logout | Thiếu | Cục bộ | N+B · Cục bộ theo phiên, không cấp quyền API | A:95 | — | NOT STARTED | Thiếu slice P606 |
| F14 Xem và sửa cá nhân · P51 | A | Chỉ Logout | Thiếu | A12 → A13 | N+B · Tài khoản hiện tại, không nhận person_id ngoài phiên | A:95 | — | NOT STARTED | Thiếu slice P51 |
| F15 Bổ sung hành chính · P604 | A | Chỉ Logout | Thiếu | A10 → A11 | N · Tài khoản hiện tại, không nhận person_id ngoài phiên | A:95 | — | NOT STARTED | Thiếu slice P604 |
| F16 Xem đơn vị của tôi · P605 | A | Chỉ Logout | Thiếu | A08 | B · Tài khoản hiện tại, không nhận person_id ngoài phiên | A:95 | — | NOT STARTED | Thiếu slice P605 |
| F17 Kiểm tra hôm nay · P607 | J | Khung tab | Thiếu | A87 → A86 | N · N đang đăng nhập, chỉ chu kỳ của mình | J:107 | — | NOT STARTED | Thiếu slice P607 |
| F18 Xem chu kỳ cũ · P613 | J W | Khung tab | Thiếu | A88 → A86 | N+B · N sở hữu chu kỳ, B chỉ đọc tại W | J:107, W:155 | — | NOT STARTED | Thiếu slice P613 |
| F19 Tạo điểm · P608 | E | Thiếu | Thiếu | A87 → A85 | N · N sở hữu chu kỳ | E:119 | — | NOT STARTED | Thiếu slice P608 |
| F20 Sửa hôm nay · P609 | E | Thiếu | Thiếu | A87 → A86 → A91 | N · N sở hữu chu kỳ | E:119 | — | NOT STARTED | Thiếu slice P609 |
| F21 Mở lịch sử · P614 | H W | Khung tab | Thiếu | A70 | N+B · N tự thân hoặc B trong hồ sơ được phép | H:131, W:155 | — | NOT STARTED | Thiếu slice P614 |
| F22 Lọc và phân trang · P610 | D | Khung tab | Thiếu | A71 | B · Kết quả do máy chủ cho B, không suy quyền ngoài trang | D:143 | — | NOT STARTED | Thiếu slice P610 |
| F23 Xem và cập nhật chuyển tuyến · P611 | W | Thiếu | Thiếu | A71 → A75 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | W:155 | — | NOT STARTED | Thiếu slice P611 |
| F24 Đọc lần khám · P615 | V | Thiếu | Thiếu | A65 | N+B · N tự thân hoặc B trong hồ sơ được phép | V:167 | — | NOT STARTED | Thiếu slice P615 |
| F25 Tạo lượt · P616 | X | Thiếu | Thiếu | A60 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | X:179 | — | NOT STARTED | Thiếu slice P616 |
| F26 Sửa lượt và hẹn · P617 | X | Thiếu | Thiếu | A65 → A72 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | X:179 | — | NOT STARTED | Thiếu slice P617 |
| F27 Đọc và thêm lần đo · P618 | V Y | Thiếu | Thiếu | A68 → A59 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | V:167, Y:191 | — | NOT STARTED | Thiếu slice P618 |
| F28 Xem nghiệm pháp · P619 | V | Thiếu | Thiếu | A124 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | V:167 | — | NOT STARTED | Thiếu slice P619 |
| F29 Đọc đơn · P621 | Q | Thiếu | Thiếu | A95 | N+B · N tự thân hoặc B trong hồ sơ được phép | Q:203 | — | NOT STARTED | Thiếu slice P621 |
| F30 Mở album · P626 | G | Thiếu | Thiếu | A115 → A113 → A114 → A101 → A102 | N+B · N tự thân hoặc B trong hồ sơ được phép | G:215 | — | NOT STARTED | Thiếu slice P626 |
| F31 Tạo đợt và vị trí · P628 | G | Thiếu | Thiếu | A103 → A104 | N · N sở hữu đợt, vị trí và tệp cùng hồ sơ | G:215 | — | NOT STARTED | Thiếu slice P628 |
| F32 Tải và gắn ảnh · P629 | C | Thiếu | Thiếu | A99 → A105 | N · N sở hữu đợt, vị trí và tệp cùng hồ sơ | C:233 | — | NOT STARTED | Thiếu slice P629 |
| F33 Lọc và so sánh · P627 | G | Thiếu | Thiếu | Cục bộ | N+B · Cục bộ theo phiên, không cấp quyền API | G:215 | — | NOT STARTED | Thiếu slice P627 |
| F34 Xem chỉ dẫn ngừng thuốc · P622 | Q | Thiếu | Thiếu | A95 → A96 | N+B · N tự thân hoặc B trong hồ sơ được phép | Q:203 | — | NOT STARTED | Thiếu slice P622 |
| F35 Lập đơn · P623 | Z | Thiếu | Thiếu | A129 → A94 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | Z:245 | — | NOT STARTED | Thiếu slice P623 |
| F36 Sửa đơn · P624 | Z | Thiếu | Thiếu | A95 → A97 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | Z:245 | — | NOT STARTED | Thiếu slice P624 |
| F37 Thay bảng ngừng thuốc · P625 | Z | Thiếu | Thiếu | A96 → A98 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | Z:245 | — | NOT STARTED | Thiếu slice P625 |
| F38 Ghi thông tin phiên test · P620 | O | Thiếu | Thiếu | A65 → A124 → A125 | B · Đúng bác sĩ phụ trách lượt MAN | O:257 | — | NOT STARTED | Thiếu slice P620 |
| F39 Cập nhật tiền sử gia đình · P612 | W | Thiếu | Thiếu | A71 → A75 | B · Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | W:155 | — | NOT STARTED | Thiếu slice P612 |

### Checklist 18 màn

Áp dụng thêm screen-inventory.md:26–35 về trạng thái, bàn phím, lỗi, khóa gửi và định dạng. Tiêu chí dưới đây lấy từ đặc tả. Mỗi dòng chỉ rõ phạm vi đã kiểm.

| Màn | AC cần chứng minh | Bằng chứng / giới hạn |
|---|---|---|
| T · L47 | Mở lạnh không mạng phải đọc được cả bốn câu. Chọn một dấu hiệu chuyển tiêu điểm ngay, không đợi POST. Đóng hộp thoại không ghi đã gọi. | Jest qua với fixture. G04 chặn M01 |
| L · L59 | 1007 giữ định danh, xóa mật khẩu và đọc lỗi chung. Không vào nhầm cây khi role lạ. | Jest kiểm 1007 và role. Thiếu đọc lỗi trên máy |
| R · L71 | Mật khẩu lệch chặn gửi. 201 hợp lệ về L, không tạo phiên từ user_id. | Chưa có route, chưa kiểm runtime |
| F · L83 | Số đã đăng ký và chưa đăng ký cùng lời xác nhận. 1008 cho nhập lại hoặc xin mã, không lặp tự động. | Chưa có route, chưa kiểm runtime |
| A · L95 | Lỗi tải bảo hiểm vẫn đọc được phần cá nhân. Đổi tài khoản khi mất mạng không hiện dữ liệu cũ. | Có logout và reset. Thiếu hồ sơ, cache và bảo hiểm |
| J · L107 | Có ngày 0 và ngày thiếu phải hiện 0 và — khác nhau. Thiếu ID điểm đã ghi thì tải lại, không mở tạo. | diary.tsx:2 trả null |
| E · L119 | Nhập 0 và 0 gửi được. Đổi ngày hoặc chu kỳ lúc quay lại phải kiểm tra lại trước ghi. | Chưa có route, chưa kiểm runtime |
| H · L131 | Không có lượt thì về J hoặc A. Hai hồ sơ cùng ngày vẫn mở đúng exam_id. | history.tsx:2 trả null |
| D · L143 | Đổi lọc khi tải trang 2 phải bỏ phản hồi cũ. Không có ô tìm theo tên từ API quản trị. | records.tsx:2 trả null |
| W · L155 | Đổi thẻ rồi quay lại giữ cuộn. CAP ẩn D. Lịch sử có lượt khác record_id không được xuất hiện. | Chưa có route, chưa kiểm runtime |
| V · L167 | Sai record_id dừng hiển thị. Lỗi một nhóm không xóa ngày hẹn. N không có nút sửa. | Chưa có route, chưa kiểm runtime |
| X · L179 | Hẹn trước ngày khám bị chặn. Sau tạo hiển thị đúng mã mới, quay lại không gửi lại. | Chưa có route, chưa kiểm runtime |
| Y · L191 | SpO₂ ngoài 0–100 hoặc tâm trương bằng tâm thu phải mở đúng nhóm lỗi. 201 tải lại lịch đo. | Chưa có route, chưa kiểm runtime |
| Q · L203 | Hai đơn cùng ngày giữ riêng theo ID. Không gắn đơn vào một lượt chỉ vì trùng ngày. | Chưa có route, chưa kiểm runtime |
| G · L215 | URL hết hạn lấy lại theo attachment_id. Không ghép hai vị trí khác nhau. Ảnh thiếu giờ không dùng để xếp trước/sau. | Chưa có route, chưa kiểm runtime |
| C · L233 | Từ chối camera vẫn chọn được ảnh. 105 lỗi sau 99 thành công thì chỉ gửi liên kết khi đã kiểm tra trùng. | Chưa có route, chưa kiểm runtime |
| Z · L245 | Gửi cả danh sách khi sửa dòng. Không làm mất dòng ngoài màn hình. Lưu chỉ dẫn thất bại không tạo lại đơn. | Chưa có route, chưa kiểm runtime |
| O · L257 | Khi đổi Có thành Không, không gửi số ngày cũ. Sai bác sĩ ẩn lưu. | Chưa có route, chưa kiểm runtime |

## D. Đối chiếu backend

Nguồn quyết định là backend/API_SPECIFICATION.md (S). R là dòng mobile/src/core/http/contracts/registry.ts. Tên Java ở đây thuộc backend/src/main/java/com/example/drmayday. Bảng kết nối F ở C với wire, controller, service và mapper. Dòng S dẫn đến schema request, response và danh sách lỗi. Đã so method/path với annotation controller và kiểm registry bằng Jest. MISSING FRONTEND nghĩa là chỉ có khai báo hoặc tiện ích chung. Không dùng kết quả kiểm shape của object rỗng để kết luận DTO đúng.

| Feature | API | Backend contract | Frontend implementation | Kết quả | Severity / gap | File:line |
|---|---|---|---|---|---|---|
| F10 | A01 `PUT /api/v1/auth/change-password` | bearer · json → 200 void | Chỉ R | MISSING FRONTEND | — | S:11, R:11, AuthController.java:130, AuthServiceImpl.java:243 |
| F09 | A02 `POST /api/v1/auth/forgot-password` | public · json → 200 void | Chỉ R | MISSING FRONTEND | — | S:47, R:12, AuthController.java:103, AuthServiceImpl.java:164 |
| F06 | A03 `POST /api/v1/auth/login` | public · json → 200 object | session.ts:5–8 → credentials.ts:11–24 | PARTIAL MATCH | P1-001 | S:81, R:13, AuthController.java:66, AuthServiceImpl.java:74 |
| F11 | A04 `POST /api/v1/auth/logout` | bearer · json → 200 void | session.ts:10–12 → Void | MATCH | — | S:125, R:14, AuthController.java:89, AuthServiceImpl.java:148 |
| F07 | A05 `POST /api/v1/auth/refresh-token` | public · json → 200 object | refresh/index.ts:4–7 → credentials.ts:11–24 | PARTIAL MATCH | P1-001/002 | S:159, R:15, AuthController.java:77, AuthServiceImpl.java:97 |
| F08 | A06 `POST /api/v1/auth/register` | public · json → 201 object | Chỉ R | MISSING FRONTEND | — | S:198, R:16, AuthController.java:52, PatientRegistrationServiceImpl.java:51 |
| F09 | A07 `POST /api/v1/auth/reset-password` | public · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:254, R:17, AuthController.java:116, AuthServiceImpl.java:188 |
| F16 | A08 `GET /api/v1/profile/employee` | bearer · none → 200 object | Chỉ R | MISSING FRONTEND | — | S:293, R:18, ProfileController.java:72, ProfileServiceImpl.java:146 |
| F15 | A10 `GET /api/v1/profile/patient` | bearer · none → 200 object | Chỉ R | MISSING FRONTEND | — | S:368, R:19, ProfileController.java:52, ProfileServiceImpl.java:98 |
| F15 | A11 `PUT /api/v1/profile/patient` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:407, R:20, ProfileController.java:61, ProfileServiceImpl.java:108 |
| F14 | A12 `GET /api/v1/profile/person` | bearer · none → 200 object | Chỉ R | MISSING FRONTEND | — | S:458, R:21, ProfileController.java:32, ProfileServiceImpl.java:52 |
| F14 | A13 `PUT /api/v1/profile/person` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:499, R:22, ProfileController.java:41, ProfileServiceImpl.java:61 |
| F05 | A53 `POST /api/v1/triage/red-alert/{session_id}/attach-patient` | bearer · none → 200 object | api/screening.ts:60–62 → verify | UNVERIFIED | P1-002 | S:2023, R:23, RedFlagScreeningController.java:65, RedFlagScreeningServiceImpl.java:247 |
| F01 | A54 `GET /api/v1/triage/red-alert/config` | public · none → 200 object | useConfigStatus.ts:23 → config.ts:16–60 | MATCH | G04 tách riêng | S:2074, R:24, RedFlagScreeningController.java:37, RedFlagScreeningServiceImpl.java:58 |
| F03 | A56 `POST /api/v1/triage/red-alert` | public · json → 201 object | api/screening.ts:36–52 → verify | DOCUMENTATION DRIFT | G03 | S:2136, R:25, RedFlagScreeningController.java:43, RedFlagScreeningServiceImpl.java:93 |
| F04 | A57 `PUT /api/v1/triage/red-alert/{session_id}/emergency-call` | public · json → 200 object | api/screening.ts:54–58 → verify | PARTIAL MATCH | P2-002 | S:2200, R:26, RedFlagScreeningController.java:56, RedFlagScreeningServiceImpl.java:200 |
| F27 | A59 `POST /api/v1/vital-signs` | bearer · json → 201 object | Chỉ R | MISSING FRONTEND | G27 | S:2301, R:27, VitalSignsController.java:31, VitalSignsServiceImpl.java:48 |
| F25 | A60 `POST /api/v1/exams` | bearer · json → 201 object | Chỉ R | MISSING FRONTEND | — | S:2360, R:28, ExamController.java:29, ExamServiceImpl.java:43 |
| F24 F26 F38 | A65 `GET /api/v1/exams/{exam_id}` | bearer · none → 200 object | Chỉ R | MISSING FRONTEND | — | S:2567, R:29, ExamController.java:64, ExamServiceImpl.java:115 |
| F27 | A68 `GET /api/v1/vital-signs` | bearer · none → 200 list · query exam_id | Chỉ R | MISSING FRONTEND | G27 | S:2679, R:30, VitalSignsController.java:46, VitalSignsServiceImpl.java:110 |
| F21 | A70 `GET /api/v1/patients/{patient_id}/medical-records/history` | bearer · none → 200 list | Chỉ R | MISSING FRONTEND | KT3 | S:2741, R:31, PatientMedicalRecordController.java:48, MedicalRecordServiceImpl.java:260 |
| F22 F23 F39 | A71 `GET /api/v1/medical-records` | bearer · none → 200 object · query patient_id, record_type, status, page | Chỉ R | MISSING FRONTEND | G22 | S:2766, R:32, MedicalRecordController.java:34, MedicalRecordServiceImpl.java:133 |
| F26 | A72 `PUT /api/v1/exams/{exam_id}` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:2799, R:33, ExamController.java:77, ExamServiceImpl.java:147 |
| F23 F39 | A75 `PUT /api/v1/medical-records/{id}` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:2976, R:34, MedicalRecordController.java:67, MedicalRecordServiceImpl.java:191 |
| F19 | A85 `POST /api/v1/uas7-scores` | bearer · json → 201 object | Chỉ R | MISSING FRONTEND | — | S:3575, R:35, Uas7Controller.java:56, Uas7ServiceImpl.java:97 |
| F17 F18 F20 | A86 `GET /api/v1/uas7-cycles/{id}` | bearer · none → 200 object | Chỉ R | MISSING FRONTEND | — | S:3626, R:36, Uas7Controller.java:133, Uas7ServiceImpl.java:302 |
| F17 F19 F20 | A87 `GET /api/v1/uas7-scores/eligibility` | bearer · none → 200 object | Chỉ R | MISSING FRONTEND | KT4 | S:3665, R:37, Uas7Controller.java:44, Uas7ServiceImpl.java:64 |
| F18 | A88 `GET /api/v1/patients/{patient_id}/uas7-cycles` | bearer · none → 200 list | Chỉ R | MISSING FRONTEND | — | S:3701, R:38, Uas7Controller.java:120, Uas7ServiceImpl.java:273 |
| F20 | A91 `PUT /api/v1/uas7-scores/{uas7_score_id}` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:3805, R:39, Uas7Controller.java:71, Uas7ServiceImpl.java:165 |
| F35 | A94 `POST /api/v1/prescriptions` | bearer · json → 201 object | Chỉ R | MISSING FRONTEND | — | S:3963, R:40, PrescriptionController.java:41, PrescriptionServiceImpl.java:83 |
| F29 F34 F36 | A95 `GET /api/v1/prescriptions` | bearer · none → 200 list · query record_id, prescription_status, prescribed_from, prescribed_to, page, page_size | Chỉ R | MISSING FRONTEND | — | S:4021, R:41, PrescriptionController.java:51, PrescriptionServiceImpl.java:115 |
| F34 F37 | A96 `GET /api/v1/stop-instructions` | bearer · none → 200 object · query prescription_id | Chỉ R | MISSING FRONTEND | — | S:4059, R:42, PrescriptionController.java:88, PrescriptionServiceImpl.java:288 |
| F36 | A97 `PUT /api/v1/prescriptions/{prescription_id}` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:4096, R:43, PrescriptionController.java:69, PrescriptionServiceImpl.java:170 |
| F37 | A98 `PUT /api/v1/stop-instructions` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:4151, R:44, PrescriptionController.java:79, PrescriptionServiceImpl.java:250 |
| F32 | A99 `POST /api/v1/attachments` | bearer · multipart → 201 object | Chỉ R | MISSING FRONTEND | KT2 | S:4196, R:45, AttachmentController.java:32, AttachmentServiceImpl.java:51 |
| F30 | A101 `GET /api/v1/attachments` | bearer · none → 200 list · query record_id | Chỉ R | MISSING FRONTEND | KT2 | S:4286, R:46, AttachmentController.java:46, AttachmentServiceImpl.java:103 |
| F30 | A102 `GET /api/v1/files/attachments/{file_name}` | signed · none → 200 binary · query expires, signature | Chỉ R | MISSING FRONTEND | — | S:4324, R:47, LocalFileController.java:36, LocalStorageService.java:127 |
| F31 | A103 `POST /api/v1/lesion-episodes` | bearer · json → 201 object | Chỉ R | MISSING FRONTEND | — | S:4353, R:48, LesionEpisodeController.java:35, LesionEpisodeServiceImpl.java:60 |
| F31 | A104 `POST /api/v1/lesion-locations` | bearer · json → 201 object | Chỉ R | MISSING FRONTEND | — | S:4412, R:49, LesionLocationController.java:35, LesionLocationServiceImpl.java:56 |
| F32 | A105 `POST /api/v1/lesion-photos` | bearer · json → 201 object | Chỉ R | MISSING FRONTEND | — | S:4464, R:50, LesionPhotoController.java:35, LesionPhotoServiceImpl.java:77 |
| F30 | A113 `GET /api/v1/lesion-locations` | bearer · none → 200 list · query episode_id | Chỉ R | MISSING FRONTEND | — | S:4828, R:51, LesionLocationController.java:46, LesionLocationServiceImpl.java:85 |
| F30 | A114 `GET /api/v1/lesion-photos` | bearer · none → 200 list · query location_id, episode_id | Chỉ R | MISSING FRONTEND | — | S:4857, R:52, LesionPhotoController.java:46, LesionPhotoServiceImpl.java:121 |
| F30 | A115 `GET /api/v1/lesion-episodes` | bearer · none → 200 list · query chronic_record_id | Chỉ R | MISSING FRONTEND | — | S:4888, R:53, LesionEpisodeController.java:46, LesionEpisodeServiceImpl.java:127 |
| F28 F38 | A124 `GET /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session` | bearer · none → 200 object | Chỉ R | MISSING FRONTEND | — | S:5237, R:54, StimulationTestController.java:46, StimulationTestServiceImpl.java:90 |
| F38 | A125 `PUT /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session` | bearer · json → 200 object | Chỉ R | MISSING FRONTEND | — | S:5281, R:55, StimulationTestController.java:35, StimulationTestServiceImpl.java:63 |
| F35 | A129 `GET /api/v1/medicines` | bearer · none → 200 list · query treatment_group | Chỉ R | MISSING FRONTEND | — | S:5440, R:56, MedicineController.java:42, MedicineServiceImpl.java:79 |

### Bảy thao tác có mã gọi

Hai MATCH theo cấu trúc tĩnh, ba PARTIAL MATCH, một UNVERIFIED và một DOCUMENTATION DRIFT. Chưa phát hiện MISSING BACKEND trên 46 route. Không có DELETE hoặc HTTP 204 thành công trong tập này. Các thao tác trì hoãn nằm ngoài mẫu số. Không kết luận cả bảy đã chạy thật.

- **A03, A05**. AuthController.java:66–79, LoginRequest.java:6–13, LoginResponse.java:6–28 và AuthServiceImpl.java:74–140. POST công khai. A03 trim login_identifier, chặn trống cả hai trường, giữ nguyên password khi gửi. Service tra username rồi số hợp lệ, kiểm active và mật khẩu. A05 nhận refresh_token dùng một lần, kiểm phiên bản và active rồi cấp lại. Cả hai trả LoginResponse với Bearer, TTL giây và user lồng. credentials.ts:11–24 chỉ giữ khóa, TTL, role và trạng thái cần thiết, từ chối số không an toàn. **MISMATCH có điều kiện** với alias N trong Java, xem P1-001. KT3 chưa mô tả hết UserInfo. B có chứng cứ cũ tại README:148.
- **A04**. AuthController.java:89–94 nhận body tùy chọn. AuthServiceImpl.java:148–156 yêu cầu Bearer, thu hồi refresh cùng chủ nếu có và vô hiệu access. Mobile gửi cả hai, chỉ công nhận 200/1000 với data vắng hoặc null. SessionProvider.tsx:118–124 khóa trước, chỉ đổi thông báo theo generation còn đúng. Không có hàng đợi gửi sau.
- **A54**. GET công khai, không body. RedFlagScreeningServiceImpl.java:58–87 cấp phiên bản, lời, số và bốn câu. decodeConfig kiểm đúng tập khóa duy nhất, chuỗi, phiên bản tối đa 30. checkRemote so toàn bộ nội dung khi có gói. Tách trạng thái tải khỏi quyết định duyệt. BootstrapScreen.tsx:22–34 không tự dùng payload mạng làm nội dung ngoại tuyến.
- **A56**. UUID v4 mới, phiên bản, bốn boolean, hai thời điểm ISO UTC có offset và đúng thứ tự. Không nguy cơ bỏ xác nhận. Có nguy cơ mới gửi quyết định. RedFlagScreeningServiceImpl.java:93–194,320–367 kiểm cờ và thời gian, tính nguy cơ, tạo hoặc cập nhật theo UUID. verify kiểm khóa, ID dương, phiên bản, câu trả lời, chủ và cặp risk/routing. gate.ts:54–76 khóa lượt chưa rõ. Sai HTTP 200 không được coi là tạo mới. Xem chênh lệch dưới đây.
- **A57**. PUT công khai path UUID, hai cờ boolean, chỉ khi nhấn mới kèm số và thời điểm. Service:200–241,320–349 đòi phiên nguy cơ, xác nhận trước nhấn, số hợp lệ, có thể tự cấp giờ. Mã gọi dùng số đã duyệt, chỉ ghi sau khi có A56 phù hợp. dialer/open.ts:4–10 trả kết quả mở giao diện, không suy ra kết nối. Chưa kiểm nhấn thật. Xem P2-002.
- **A53**. POST Bearer không body, không query, path là application_session_id. RedFlagScreeningController.java:65–70 yêu cầu PATIENT. Service:247–266,414–426 lấy person_id có hồ sơ N, gắn khi trống, cùng chủ trả lại, khác chủ xung đột. verify so patient_id với personId, không dùng userId. gate.ts:122–136 giữ chủ khi thử tay. Chưa có integration Java cho A53.

### Transport, mã lỗi và vòng đời

environment.ts:1–20 giới hạn origin, HTTP chỉ development. raw.ts:11–31,55–101 encode segment và lọc query, giữ 0/false, Accept JSON, chỉ đặt Content-Type khi có JSON. A99 để native tạo boundary. A102 dùng nhánh raw riêng, kiểm origin và chữ ký, không Bearer. Chưa có caller ảnh. Timeout JSON 15 giây, media 60 giây gồm đọc body, có hủy. decode.ts:33–58 kiểm chuỗi code, message, data, số, Void, list, Blob. Phản hồi trống không phải JSON sẽ không thành công. Chưa thử redirect, DNS, blob hay multipart trên máy.


| Tình huống | Hành vi quan sát trong mã | Giới hạn |
|---|---|---|
| 400/1001, 401/1007 | decode.ts:43–48 lấy field_errors, trace_id. LoginScreen.tsx:13–19 báo chung, xóa bí mật ở dòng 38 | Chưa có form nghiệp vụ map lỗi từng field |
| 401/1002, 1008 | client.ts:62–76 chỉ refresh GET có xác thực một lần, coordinator.ts:84–103 đóng phiên nếu A05 lỗi | Ghi bị bỏ qua ở nhánh 1002. Không refresh public, A04 hay A05 |
| 403/1003, 404/1004, 409/1005 | A53 khóa gắn, không sang J. A56/57 không tự lặp | Chưa có màn tài nguyên để thử thu quyền, tải cha, đối soát |
| 422, 429/1006 | 422 không có nhánh riêng trong spec chung. Lỗi envelope đi RequestError, A53 chặn, L báo chung | Chưa có bộ đếm hạn A02. Không suy ra API đang gọi trả 422 |
| 5xx, timeout, mất mạng | A54 tải lại khi active. A53 cho thử tay cùng chủ. A56/57 báo chưa rõ. A04 chỉ xác nhận cục bộ khi lỗi | Không tự replay ghi. Chưa đối soát giao dịch nghiệp vụ |
| Sau ghi | A53/56/57 cập nhật RAM. A04 xóa phiên, cache. Chưa có luồng GET → PUT → GET | P51 là lần đầu kiểm invalidation thực, A71/A95 mới có pages.ts |

### Chênh lệch riêng giữa tài liệu và Java

1. **A56 · DOCUMENTATION DRIFT**. S:7,2156,2179 quy định thành công 1000, HTTP 201, lỗi 1001. S:2188 lại ghi tạo mới 201/1001. RedFlagScreeningController.java:46–52 → BaseResponse.java:64–69 → StandardResponseCode.java:9–10 trả 201/1000. S:2189 có mô tả cập nhật 200/1000 dù mục đầu ra chỉ ghi 201. README:233 ghi nhận cả hai HTTP. Duy trì chặn phát lại và yêu cầu chủ contract xác nhận trước khi mở G03. Không nới decoder.
2. **A71 · G22**. S:2775–2776 có page_size, MedicalRecordController.java:34–42 nhận size mặc định 20. registry và pages.ts:24–33 chỉ gửi page từ 1, kiểm number từ 0. Giữ khóa đổi kích thước, thử hai trang ở P610.
3. **A59/A68 · G27**. S:2317,2337 mô tả trường bất thường cơ quan, VitalSignsResponse.java:59–63 dùng JsonIgnore, A68 dùng chung DTO tại S:2688. Không dựa vào hai trường này ở P618.
4. **A99/A101 · KT2**. S:4202–4203,4292 ghi tùy chọn. AttachmentServiceImpl.java:55–65,103–106,153 yêu cầu tệp không rỗng khi tải và ID hồ sơ dương cho cả hai. Chỉ dùng đủ khóa, thử quyền cha A113/114 trước P629.
5. **A03/A05/A70 · KT3**. Schema lồng chưa đủ, xem P1-001. **A87 · KT4**. Uas7ServiceImpl.java:64–75 ném lỗi khi thiếu MAN, phải phân biệt với chưa có chu kỳ. Không đổi lỗi thành false.
6. **DEFERRED** theo gap-analysis.md:29–57,254–263. Giữ khóa phần hành chính sâu, ghép đơn theo lượt, quan hệ gia đình chi tiết, tự phân bậc và xóa trường không có semantics. MedicalRecordServiceImpl.java:214–216 giữ mô tả cũ nếu null. Không dùng API gần giống thay thế. SMS và storage vẫn chờ KT6.

## E. Luồng nghiệp vụ

Theo adjusted-user-flows.md:5–82 và navigation-specification.md:38–43. Mỗi bước ghi điều kiện, thao tác và đích mong đợi. Quy tắc tóm từ api-mapping.md tại dòng ghi bên cạnh. Mã API nối đến bảng D. NOT TESTED với slice thiếu nghĩa là đã xác nhận thiếu bằng source, chưa chạy được E2E. PARTIAL là chứng cứ từng đoạn. Không dòng nào được tính E2E PASS.

| Flow | Bước | Expected | Actual | API | Kết quả | Điểm đứt luồng |
|---|---|---|---|---|---|---|
| F01 · K · L13 | Mở lạnh → T | Không token. Kiểm đủ 4 field_key duy nhất khớp 56 và phiên bản. Dùng label, description, emergency_warning_message, default_emergency_phone. Lỗi dùng gói đã duyệt, không trộn phiên bản. | A54 chạy nếu có origin, gói local trống | A54 | PARTIAL | G04 |
| F02 · K · L21 | T → lớp cảnh báo hoặc không có | Bắt đầu trống. Chạm cả hàng. “Không có” loại trừ toàn bộ. Có dấu hiệu mở cảnh báo ngay, không đẩy sang đăng nhập. Không có thì gửi bốn false. | Không mount Questionnaire | — | BLOCKED | G04 |
| F03 · K · L29 | T → L hoặc phục hồi | UUID application_session_id, questionnaire_version, bốn boolean theo khóa 54, started_at ≤ completed_at có offset. Có nguy cơ phải hỏi confirmed_emergency_call trước, không nguy cơ bỏ trường này. 201 đọc has_anaphylaxis_risk và routing_result. Khi có phản hồi, chỉ false + CHUYEN_BUOC_1 mới sang L hoặc khôi phục phiên. Mâu thuẫn giữ cảnh báo. | Không có thao tác gửi ở bản thật | A56 | BLOCKED | G04 |
| F04 · K · L37 | Cảnh báo → quyết định → trình gọi → T | Chỉ phiên nguy cơ. Dùng recommended_emergency_phone hoặc cấu hình duyệt. Cho mở trình gọi ngay. Ghi riêng confirmed_emergency_call và emergency_call_button_pressed. Chỉ cho nhấn sau xác nhận đồng ý. Theo RedFlagScreeningServiceImpl, số dài 3–20 ký tự gồm chữ số, dấu cộng, gạch nối hoặc khoảng trắng. Gửi đủ hai cờ, chỉ kèm emergency_phone_number và emergency_call_pressed_at khi nhấn. Nếu chưa gửi 56 thì gộp vào 56, nếu đã nhận phiên dùng session_id cho 57. Giữ số khi máy không gọi được. Không suy ra đã kết nối. Lỗi ghi không cản gọi. | Không có đường mở ở bản thật | A57 | BLOCKED | G04 |
| F05 · N · L45 | L / khôi phục N → J | Sau 3 hoặc khôi phục đúng chủ, phiên 56 chưa gắn, path session_id là UUID, không dùng screening_id. Kiểm tra patient_id trả về. Xung đột dừng gắn, không ghi đè hoặc mang phiên qua đổi tài khoản. | Chưa tới A53, alias N bị từ chối | A53 | BLOCKED | G04 + KT3 |
| F06 · K · L53 | T → L → D hoặc gắn N | login_identifier tên hoặc điện thoại, password không rỗng. Không sửa mật khẩu. Lưu access_token, refresh_token với expires_in và refresh_expires_in, kiểm token_type và user.is_active. Dùng user.user_id cho khóa phiên, user.person_id cho hồ sơ. Chọn cây theo role_name. 1007 ở L. | L gọi A03, B đến khung D, N lối nhân viên về T | A03 | PARTIAL | N và nhánh sau T |
| F07 · N+B · L61 | Mở lại / resume → T hoặc cây hợp lệ | Gửi refresh_token duy nhất một lần cho các yêu cầu đồng thời. Thay nguyên tử cả cặp và user. Thất bại xác thực xóa phiên. Mất mạng giữ chế độ đọc hợp lệ. | Vault và rotation có test, 401 ghi không qua coordinator | A05 | PARTIAL | P1-002 |
| F08 · K · L69 | L → R → L | full_name 1–150, phone_number 10 số, username 1–100, password 8–72 khớp confirm_password. Tùy chọn date_of_birth ISO, gender Nam/Nu, province_city và ward_commune ≤100, street_address ≤255. Kiểm tra role_name bệnh nhân, về L. Trùng dữ liệu cho sửa, không đăng ký nhân viên. | Chưa có màn hoặc action | A06 | NOT TESTED | Thiếu P601 |
| F09 · K · L77 | L → F → bước mã → L | phone_number bắt đầu 0 đủ 10 số, tối đa 5 yêu cầu/15 phút. Bước sau gửi cùng số, reset_token một lần, new_password và confirm_password trùng, không trống. 2 thành công mới mở bước mã. 7 thành công xóa mã về L. 1006 dừng gửi. Kiểm thử SMS thật trước phát hành. | Chưa có màn hoặc action | A02 → A07 | NOT TESTED | Thiếu P602 |
| F10 · N+B · L85 | A → sheet → L | Sheet yêu cầu current_password, new_password, confirm_password khớp mật khẩu mới. 1000 xóa bí mật, yêu cầu đăng nhập lại. 1007 chỉ báo sai mật khẩu hiện tại. | A chỉ có logout | A01 | NOT TESTED | Thiếu P603 |
| F11 · N+B · L93 | A → T | Bearer hiện tại và refresh_token của thiết bị. Không chờ phản hồi mới khóa dữ liệu. Xóa phiên ngay. Chỉ ghi nhận thu hồi phía máy chủ khi 1000. | Reset trước A04, chặn callback muộn | A04 | PARTIAL | G chưa chạy lại |
| F12 · N+B · L101 | A offline → T → mở lại | Hủy tác vụ và xóa khóa, bản lưu, token, lịch sử điều hướng. Về T, không hứa đã thu hồi từ xa, không lưu token để gửi sau. | Không xếp hàng, có biên bản cũ | — | PARTIAL | G chưa chạy lại |
| F13 · N+B · L109 | T âm offline → A → T | Đúng tài khoản, đúng vai trò, phiên còn hiệu lực, đã có GET thành công. Chỉ đọc, ghi thời điểm đồng bộ và cho tải lại. Hết phiên ẩn ngay. | A chỉ có logout | — | NOT TESTED | Thiếu P606 |
| F14 · N+B · L117 | A → sheet → A | GET bản thân. PUT chỉ trường thay đổi như R, không username hay mật khẩu. date_of_birth đọc năm, chỉ gửi khi người dùng nhập lại ngày đủ. Hiện full_name, năm, gender, phone_number và địa chỉ. Không tạo ngày 01/01. PUT thành công thay bản lưu. | A chỉ có logout | A12 → A13 | NOT TESTED | Thiếu P51 |
| F15 · N · L125 | A → hành chính → A | GET tự thân. PUT person_id từ 10 và phần đổi. occupation theo danh sách, ethnicity ≤50, health_insurance_number ≤30, health_insurance_valid_until ISO, emergency_contact_name_and_address và emergency_contact_phone_number 10 số. Hiện nghề, dân tộc, bảo hiểm và liên hệ theo đúng khóa. Sai chủ khóa sửa và tải lại. | A chỉ có logout | A10 → A11 | NOT TESTED | Thiếu P604 |
| F16 · B · L133 | A → đơn vị | Không truyền mã người khác. Hiện branch_id khi person_id đúng phiên. Thiếu thì báo chưa có thông tin, không đổi chi nhánh. | A chỉ có logout | A08 | NOT TESTED | Thiếu P605 |
| F17 · N · L141 | J → E hoặc A | Đọc is_eligible, active_record_id, active_cycle_id, current_day_in_cycle, scored_today và today_score_id. Lấy 86 theo ID chu kỳ khi có. Chỉ bật E khi đủ điều kiện và nhật ký khớp. false giải thích chưa có chu kỳ. Lỗi không tự đổi thành false. | Tab tiêu đề | A87 → A86 | NOT TESTED | Thiếu P607 |
| F18 · N+B · L149 | J/W → chu kỳ → trở lại | patient_id từ bản thân hoặc hồ sơ MAN được phép. Chọn cycle_id → 86. start_date đến end_date, cycle_status, eligible_day_count và logs theo cycle_day_number. Hiện hss_score, iss_score, total_score và daily_status. B không sửa. | Tab tiêu đề | A88 → A86 | NOT TESTED | Thiếu P613 |
| F19 · N · L157 | J → E → J | 87 đủ điều kiện, scored_today=false. record_id số từ active_record_id, hss_score và iss_score nguyên 0–3. Bỏ date để máy chủ xác định hôm nay. 201 nhận uas7_id và total_score. Về J đọc 87 và 86. Trùng ngày tải lại, không POST lần hai. | Chưa có màn hoặc action | A87 → A85 | NOT TESTED | Thiếu P608 |
| F20 · N · L165 | J → E → J | scored_today=true. Khớp today_score_id với logs.uas7_id đúng ngày và hồ sơ. Path uas7_score_id dạng số. Chỉ gửi hai điểm đã kiểm tra. Đọc uas7_score_id và daily_uas_score. Tải lại J. Không đổi ngày hoặc daily_status. | Chưa có màn hoặc action | A87 → A86 → A91 | NOT TESTED | Thiếu P609 |
| F21 · N+B · L173 | H/W → V hoặc Q | N dùng user.person_id của bệnh nhân, B dùng patient_id từ 71. Không nhận ID tự do từ liên kết. ExamHistoryResponse theo exam_date giảm dần, visit_number, record_type và follow_up_date. B lọc record_id trước hiển thị. Chọn exam_id → V. | Tab tiêu đề | A70 | NOT TESTED | Thiếu P614 |
| F22 · B · L181 | D → bộ lọc → trang sau | page từ 1. patient_id số, record_type CAP/MAN, status theo miền hợp lệ, bỏ lọc trống. Giữ kích thước mặc định. content → full_name, record_id, first_examination_at, record_type, status. Dừng theo totalPages hoặc trang trống. | Tab tiêu đề | A71 | NOT TESTED | Thiếu P610 |
| F23 · B · L189 | D → W → sheet → D | Mở từ dòng 71 đúng record_id. Sheet gửi id và chan_doan_tuyen_truoc hoặc chan_doan_ban_dau_phong_kham không rỗng khi đổi. Đọc referral_diagnosis, initial_clinic_diagnosis, outpatient_treatment_start_date và outpatient_treatment_end_date. Làm mới D. | Chưa có màn hoặc action | A71 → A75 | NOT TESTED | Thiếu P611 |
| F24 · N+B · L197 | H/W → V | exam_id từ 70 hoặc 60, đối chiếu record_id. exam_date, visit_number, follow_up_date, instructions. B thêm visit_summary, next_visit_plan, has_fever, fever_temperature_c, serum_sample_collected. Không render Object thô. | Chưa có màn hoặc action | A65 | NOT TESTED | Thiếu P615 |
| F25 · B · L205 | W → X → thay bằng V | Có hồ sơ và nhân viên. record_id, exam_date ISO và dữ liệu biểu mẫu X. Để service cấp visit_number. 201 kiểm exam_id và record_id, thay X bằng V, làm mới 70. Nếu timeout đối chiếu lịch sử trước khi tạo tiếp. | Chưa có màn hoặc action | A60 | NOT TESTED | Thiếu P616 |
| F26 · B · L213 | V → X → V | Nạp 65, path exam_id, gửi phần đổi của has_fever, fever_temperature_c, serum_sample_collected, follow_up_date, visit_summary, next_visit_plan, instructions. 200 trở về V tải lại 65 và 70. Không gửi null để xóa. Hẹn chỉ là ngày trên lượt. | Chưa có màn hoặc action | A65 → A72 | NOT TESTED | Thiếu P617 |
| F27 · B · L221 | V → Y → V | 68 theo exam_id. 59 gửi exam_id chuỗi và trường đã nhập theo mục Y. Ít nhất một giá trị thực. 201 nhận vital_sign_id. V đọc lại theo measured_at. Timeout đối chiếu lịch đo. | Chưa có màn hoặc action | A68 → A59 | NOT TESTED | Thiếu P618 |
| F28 · B · L229 | V → nhóm test | Chỉ MAN, record_id và exam_id cùng hồ sơ. Hiện hai cờ ngưng thuốc và số ngày, results theo test_type_name, result, numeric_threshold hoặc text_threshold, unit và ba điểm NRS. 404 báo chưa tìm thấy, không suy ra âm tính. | Chưa có màn hoặc action | A124 | NOT TESTED | Thiếu P619 |
| F29 · N+B · L237 | H/W → Q | record_id đã xác thực, page từ 1, page_size 20, dừng khi ít hơn 20. Giữ thứ tự server. prescription_id, prescribed_date, prescription_status, items theo medicine_name hoặc custom_medicine_name, dosage, duration. Hiện treatment_notes và medications_to_stop_before_follow_up nếu có. | Chưa có màn hoặc action | A95 | NOT TESTED | Thiếu P621 |
| F30 · N+B · L245 | J/H/W → G | MAN từ H, J có active_record_id hợp lệ hoặc W. chronic_record_id → episode_id → location_id. Đọc 114 theo vị trí. Đối chiếu attachment_id với 101 theo record_id. Hiện lesion_episode_name, body_location, captured_at, progression_stage. Mở file_url được ký, 102 chỉ khi lưu cục bộ. Không thấy liên kết thì ẩn ảnh và tải lại. | Chưa có màn hoặc action | A115 → A113 → A114 → A101 → A102 | NOT TESTED | Thiếu P626 |
| F31 · N · L253 | G → đợt → vị trí | chronic_record_id và lesion_episode_name, sau đó episode_id và body_location. Hai nhãn trim 1–255. Cho dùng đợt hiện có. Giữ episode_id nếu bước hai lỗi. Có location_id mới mở C. | Chưa có màn hoặc action | A103 → A104 | NOT TESTED | Thiếu P628 |
| F32 · N · L261 | G → C → G | Ảnh không rỗng ≤5 MiB, multipart file và record_id. Gửi attachment_id, episode_id, location_id dạng chuỗi và captured_at có offset cho 105. photo_id hợp lệ về G. Sau 99 lỗi liên kết báo “Ảnh đã tải lên, chưa gắn vào đợt”. Đọc 114 trước khi thử riêng 105. | Chưa có màn hoặc action | A99 → A105 | NOT TESTED | Thiếu P629 |
| F33 · N+B · L269 | G → so sánh → G | Chọn ngày hoặc hai ảnh đã tải cùng location_id, có captured_at. Giữ tỷ lệ, phóng to, ghi giờ và giai đoạn, thoát về vị trí cũ. | Chưa có màn hoặc action | — | NOT TESTED | Thiếu P627 |
| F34 · N+B · L277 | Q → chỉ dẫn | Chọn prescription_id thuộc đơn đang xem. Hiện instructions theo medication_to_stop, stop_from_date, duration_off_days, purpose, other_purpose_details. Thiếu không suy diễn từ ghi chú. | Chưa có màn hoặc action | A95 → A96 | NOT TESTED | Thiếu P622 |
| F35 · B · L285 | Q → Z → Q | record_id, prescribed_date, prescription_status, treatment_notes, items theo Z. Danh mục 129 lấy medicine_id và medicine_name theo treatment_group nếu lọc. 201 giữ prescription_id, tải lại Q. Phần chỉ dẫn chi tiết lưu riêng sau khi có mã. | Chưa có màn hoặc action | A129 → A94 | NOT TESTED | Thiếu P623 |
| F36 · B · L293 | Q → Z → Q | Tải lại 95 đúng ID, path prescription_id số. Chỉ gửi trường đổi. Nếu sửa items phải gửi nguyên mảng hợp lệ. So khớp ID, cập nhật Q theo response. Xung đột nạp lại trước khi sửa. | Chưa có màn hoặc action | A95 → A97 | NOT TESTED | Thiếu P624 |
| F37 · B · L301 | Q → Z → Q | Đọc 96 trước. prescription_id số và toàn bộ instructions sau khi xác nhận thay thế. Không gộp lưu với 94/97. Đọc lại 96 và 95. Lỗi giữ bảng đang nhập, không báo cả đơn thất bại. | Chưa có màn hoặc action | A96 → A98 | NOT TESTED | Thiếu P625 |
| F38 · B · L309 | V → O → V | MAN, doctor.doctor_id khớp person_id bác sĩ. Nạp 124, chỉ mở mới khi xác nhận chưa có phiên. Hai cờ antihistamine_discontinued, corticosteroid_discontinued, true cần _discontinuation_days nguyên ≥0, false bỏ số ngày. Lưu theo cặp record_id và exam_id. Kiểm stimulation_test_session_id rồi tải lại 124. Không tự tạo kết quả. | Chưa có màn hoặc action | A65 → A124 → A125 | NOT TESTED | Thiếu P620 |
| F39 · B · L317 | W → sheet → W | Hiện family_history, family_history_details và treated_before_first_visit. Gửi tien_su_gia_dinh, tien_su_gia_dinh_ghi_ro, da_dieu_tri_truoc_kham khi đổi. Nạp lại dòng 71. Không diễn giải null là Không. | Chưa có màn hoặc action | A71 → A75 | NOT TESTED | Thiếu P612 |

### Điểm ngắt và thao tác hủy

- A54 có sequence và cleanup khi unmount. Đưa app lên foreground gọi lại. Back ở cảnh báo đóng lớp, không tự đánh dấu nhấn. Nút đồng ý và mở tách riêng. Khi ghi âm tính đang chờ, luồng chuyển sang cảnh báo bị khóa (FAIL theo mã, P0-001). Khi ghi không rõ, không tự gửi lại. UUID chỉ ở RAM, không có phục hồi giao dịch sau kill.
- Back Android ở L gọi leave, xóa gate và reset hoặc logout. Khôi phục cần vault hợp lệ và kiểm TTL. Nếu A53 lỗi tạm thì thử tay, khác chủ dừng, đổi generation chặn kết quả cũ. Không coi login thành công là hoàn tất J. Chưa thử Back iOS, chuyển nền lúc gắn, hoặc hết hạn giữa A53 thật.
- Với F08–10 và F13–39, chưa có luồng để kiểm hủy, mất mạng, kill, đổi chủ, gửi trùng, quay lại và nạp lại sau ghi. Cần kiểm sheet bẩn, xóa bí mật, đổi ngày, quyền cha, giữ draft, timeout sau ghi, xử lý riêng A99/A105 và quay về đúng record như bảng trên. Không có xóa tài nguyên độc lập được duyệt trong 46 thao tác.

```mermaid
flowchart TD
  Start[Mở lạnh] --> T[T và A54]
  T --> Staff[Lối nhân viên]
  Staff --> L[L hoặc phục hồi B]
  L --> D[D chỉ có tiêu đề]
  L -->|N chưa qua T| T
  T --> Stop[G04 thiếu gói duyệt]
  Stop -.-> Q[Bốn câu chỉ qua fixture]
  Q --> Risk[Cảnh báo và xác nhận]
  Risk --> Call[Mở trình gọi nếu đồng ý và nhấn]
  Q --> Neg[A56 âm tính đang chờ]
  Neg --> Lost[Không chọn được dấu hiệu mới]
  Neg -->|201 hợp lệ| Login[A03 hoặc khôi phục]
  Login --> Alias[Alias N bị từ chối]
  Login -->|PATIENT| Link[A53 chưa thử thật]
  Link --> J[J chỉ có tiêu đề]
  classDef block fill:#ffe1df,stroke:#a82922,color:#421515
  class Stop,Lost,Alias,Link block
```

```mermaid
flowchart TD
  Active[Phiên hợp lệ] --> Timer[Hết TTL hoặc GET 401]
  Timer --> Rotate[A05 một lần]
  Rotate -->|Cùng chủ| Active
  Rotate -->|Lỗi| Clear[Khóa cây và xóa phiên]
  Active --> Write[A53 nhận 401 và 1002]
  Write --> Stuck[Không gọi A05 và khóa gắn]
  Active --> Out[Logout tăng generation]
  Out --> Clear
  Out --> Revoke[A04 một lần]
  Revoke -->|Offline| Local[Chỉ xác nhận cục bộ]
  Active --> Account[A chỉ có logout]
  Account -.-> Missing[P51 chưa có A12 và A13]
  style Stuck fill:#ffe1df,color:#421515
  style Missing fill:#ffe1df,color:#421515
```

## F. Review mã và phát hiện theo ưu tiên

Độ chắc chắn mô tả hành vi trong mã dưới điều kiện đã nêu. Chưa ghi nhận sự cố thực tế ở người dùng. Tên tệp rút gọn tra ở phụ lục và bảng D. Các ID P0–P3 bên dưới chỉ mức độ lỗi.

### [P0-001] Không thể mở cảnh báo khi đang chờ gửi âm tính

- **Feature / Task** — F02–04 / P43
- **Màn hình** — T
- **File và dòng code** — Questionnaire.tsx:20,41,48–52, gate.ts:63–75,85–93, SessionProvider.tsx:63–86
- **Tài liệu đối chiếu** — screen-inventory.md:41–47, mobile-requirements.md:16,27
- **Backend contract** — A56 là thao tác ghi. Không cần phản hồi để cảnh báo cục bộ. RedFlagScreeningServiceImpl.java:93–145
- **Hành vi kỳ vọng** — Dấu hiệu mới phải mở cảnh báo ngay và ngăn chuyển tiếp âm tính.
- **Hành vi thực tế** — Khi sending, mọi hàng dấu hiệu disabled. gate.select cũng chỉ nhận dấu hiệu mới ở unknown.
- **Bằng chứng** — Điều kiện khóa đúng với sending. raw.ts:84 giới hạn chờ JSON 15 giây. gate.test.tsx:33,124–144 không thử chọn trong khi promise đang chờ.
- **Điều kiện xảy ra** — Sau khi có gói duyệt, chọn không có, gửi rồi nhận ra dấu hiệu trước khi A56 trả về.
- **Ảnh hưởng** — Có thể trì hoãn cảnh báo hoặc đi tiếp theo phản hồi âm tính cũ. Chưa xảy ra trên bản đang khóa G04.
- **Hướng sửa đề xuất** — Tách khóa gửi khỏi mở trợ giúp. Cho chuyển sang cảnh báo cục bộ, vô hiệu quyền chuyển tiếp của phản hồi cũ, không tạo POST thứ hai.
- **Test cần bổ sung** — Giữ A56 pending, chọn dấu hiệu, kiểm focus và liên hệ ngay. Trả âm tính muộn, xác nhận không sang L/J/D, không gắn A53.
- **Dependency bị ảnh hưởng** — M01, P43 → P51
- **Mức độ chắc chắn** — Confirmed

### [P1-001] Bộ giải mã chưa nhận vai trò do Java cấp cho bệnh nhân đăng ký

- **Feature / Task** — F05–08 / P31, P33, P43
- **Màn hình** — L, khôi phục phiên
- **File và dòng code** — credentials.ts:11–23, coordinator.test.ts:72–75, PatientRegistrationServiceImpl.java:28,69,90, AuthServiceImpl.java:111–129
- **Tài liệu đối chiếu** — frontend-architecture.md:67, gap-analysis.md:255 KT3
- **Backend contract** — S:99,176 chỉ ghi UserInfo. LoginResponse.java:19–28 trả role_name. UserPrincipal.java:40–58 công nhận alias N.
- **Hành vi kỳ vọng** — Xác nhận JSON thật của N ở cả A03/A05 trước khi cho phép alias đã phê duyệt.
- **Hành vi thực tế** — Java tra role benh_nhan và trả tên trong DB. Mobile chỉ chuẩn hóa bac_si, chấp nhận PATIENT và DOCTOR.
- **Bằng chứng** — Jest chủ động yêu cầu loại benh_nhan. decodeResponse tại decode.ts:53–57 chuyển lỗi decoder thành malformed.
- **Điều kiện xảy ra** — A03 hoặc A05 trả đúng chuỗi benh_nhan. Chưa quan sát JSON môi trường đích.
- **Ảnh hưởng** — HTTP thành công vẫn không tạo được phiên N hoặc làm kết thúc refresh. Không đến A53. Đây là khóa có chủ đích theo KT3.
- **Hướng sửa đề xuất** — Giữ khóa cho đến khi kiểm JSON QA đã che. Sau xác nhận, ánh xạ tường minh ở decoder chung, vẫn từ chối role lạ và inactive.
- **Test cần bổ sung** — Kiểm N thật A03 → A05, person_id ổn định, A53 một lần, B không gắn, role lạ bị chặn.
- **Dependency bị ảnh hưởng** — P43, P51 cả hai vai trò, P601
- **Mức độ chắc chắn** — Confirmed

### [P1-002] 401/1002 khi ghi không đi qua xử lý phiên

- **Feature / Task** — F05, F07 / P22, P31, P43
- **Màn hình** — L đang gắn
- **File và dòng code** — client.ts:62–76,95–112, gate.ts:128–136, login.tsx:18–22, SecurityConfig.java:72–90
- **Tài liệu đối chiếu** — frontend-specification.md:38, api-integration-architecture.md:36–37
- **Backend contract** — S:2052 yêu cầu Bearer. ErrorCode.java:26–28, StandardResponseCode.java quy định lỗi xác thực.
- **Hành vi kỳ vọng** — Điều phối F07 một lần, không phát lại ghi. Nếu mất xác thực thì khóa dữ liệu.
- **Hành vi thực tế** — write chỉ reject phiên nếu code khác 1002. Với 1002 nó ném lại, bind chuyển blocked.
- **Bằng chứng** — Không có lời gọi refresh ở write. client.test.ts:66–77 chỉ kỳ vọng một refresh tổng cộng dù GET A12 và PUT A13 đều 401, thiếu kiểm kết quả phiên cho A53.
- **Điều kiện xảy ra** — Server trả 401/1002 trước khi hết TTL cục bộ và generation vẫn đúng.
- **Ảnh hưởng** — Ứng dụng có thể giữ trạng thái active với phiên bị từ chối. L chỉ còn lối thoát. Lỗi chung cũng ảnh hưởng PUT sau này.
- **Hướng sửa đề xuất** — Tách xử lý phiên khỏi replay. Dùng chung rotation theo generation và tokenVersion, chặn ghi tự động, cho đối soát hoặc thử tay đúng chủ theo F.
- **Test cần bổ sung** — A53 và GET đồng thời 401, đúng một A05 và một POST A53. Kiểm lỗi A05, đổi chủ, logout và không hồi sinh màn cũ.
- **Dependency bị ảnh hưởng** — P22 → P31/P33 → P43, P51
- **Mức độ chắc chắn** — Confirmed

### [P2-001] Snapshot đã cấp vẫn đọc được sau invalidate cùng phiên

- **Feature / Task** — P22 / F14 và GET tương lai
- **Màn hình** — A cùng các màn đọc tài nguyên
- **File và dòng code** — cache.ts:14–21,41–51, client.ts:79–92,115
- **Tài liệu đối chiếu** — api-integration-architecture.md:42–49
- **Backend contract** — A12/A13 trả lại hồ sơ hiện tại, S:458,499, ProfileController.java:32–46
- **Hành vi kỳ vọng** — Sau ghi hoặc thu quyền, observer không trả snapshot đã vô hiệu.
- **Hành vi thực tế** — subscribe chụp giá trị entry.data. invalidate xóa entry nhưng closure còn giữ giá trị cũ.
- **Bằng chứng** — snapshot() chỉ kiểm generation và owner qua validate. invalidate(id) không đổi generation.
- **Điều kiện xảy ra** — GET lần hai có cache, giữ subscription rồi invalidate cùng ID trước khi đọc snapshot.
- **Ảnh hưởng** — Có thể hiển thị bản trước cập nhật. Chưa có caller nghiệp vụ dùng snapshot này, không có bằng chứng lộ chéo tài khoản.
- **Hướng sửa đề xuất** — Đọc snapshot qua getter kiểm entry còn hiện hành hoặc đánh dấu phiên bản từng key.
- **Test cần bổ sung** — Nạp GET, subscribe lại, invalidate rồi đọc snapshot cũ trước và sau lần tải mới, phải bị chặn.
- **Dependency bị ảnh hưởng** — P51 và các danh sách
- **Mức độ chắc chắn** — Confirmed

### [P2-002] Bộ kiểm tra kết quả sàng lọc chấp nhận một số cờ sai kiểu hoặc mâu thuẫn

- **Feature / Task** — F03–05 / P43
- **Màn hình** — T, L
- **File và dòng code** — api/screening.ts:19–33, RedAlertScreeningResponse.java:53–65, RedFlagScreeningServiceImpl.java:320–349,473–476
- **Tài liệu đối chiếu** — api-integration-architecture.md:33, api-mapping.md:29,37
- **Backend contract** — S:2044–2047,2156–2177,2213–2234 khai báo cờ boolean và dữ liệu liên quan lần nhấn.
- **Hành vi kỳ vọng** — Chỉ cho qua khi kiểu và tổ hợp cờ phù hợp, dữ liệu lần nhấn không đi với trạng thái chưa nhấn.
- **Hành vi thực tế** — Nhánh âm chỉ loại pressed === true. Giá trị chuỗi hoặc số lọt qua. Nhánh có quyết định không đối chiếu thời điểm nhấn.
- **Bằng chứng** — verify không kiểm emergency_call_pressed_at, không chặn số hoặc giờ đi kèm pressed false. decode.ts:50–54 chỉ kiểm shape ngoài và số.
- **Điều kiện xảy ra** — Phản hồi sai schema, các ID và routing khác đều hợp lệ. Java hiện có logic chuẩn hóa, chưa quan sát payload lỗi thật.
- **Ảnh hưởng** — Có thể báo saved hoặc attached dù dữ liệu cờ không nhất quán.
- **Hướng sửa đề xuất** — Kiểm boolean khi hiện diện, tổ hợp cờ và thời gian offset theo contract. Giữ cảnh báo và chặn chuyển tiếp nếu mâu thuẫn.
- **Test cần bổ sung** — Fixture sai kiểu, false kèm thời điểm, true thiếu dữ liệu, phản hồi null hợp lệ theo DTO.
- **Dependency bị ảnh hưởng** — P43, M01
- **Mức độ chắc chắn** — Confirmed

### Kiến trúc, riêng tư và chất lượng

- Expo Router entry, Android/iOS, orientation default, typedRoutes, TypeScript strict. RN 0.88.2, React 19.3.0, Expo 58.1.3. App dùng UI native, safe area, shared/forms, shared/ui và design/tokens. Không thấy fetch trong screen. raw.ts:86 là điểm fetch. Hook quản lý A54, gate giữ lượt, coordinator giữ phiên, provider ghép điều kiện điều hướng. Dùng chung mapper giữa A03/A05 và verify giữa A53/56/57.
- Kiểm nguồn runtime không thấy any tường minh, TODO/FIXME, console, AsyncStorage, URL API cố định, secret hay mock được nối vào app. Fixture trong __fixtures__ chỉ dùng bởi test. Có ép kiểu ở cache.ts:43–44, credentials.ts:23 và config.ts:54. Hai chỗ sau có kiểm tra trước. raw.ts:77 dùng definite assignment cho callback hủy được gán trong executor. Không suy ra an toàn tuyệt đối từ kiểm tra tĩnh.
- Không thấy nút thành công giả hoặc nút nghiệp vụ thiếu handler trong T/L/A. J/H/D trả null có chủ đích. Không có màn đăng ký hoặc quên mật khẩu, đúng thứ tự P601/P602. Không có đường chạy cho F hoãn. Control ngày, sheet, list, phân trang và upload dùng trong host test chưa chứng minh tích hợp thật.
- Vault dùng AES-GCM, khóa và con trỏ SecureStore, kiểm phạm vi môi trường và origin, dọn file tại vault/index.ts:9–49. coordinator.ts:33–46,63–105,129–140 tuần tự hóa thao tác kho, tăng generation, xóa cache và chặn callback muộn. LoginScreen.tsx:34–41 xóa mật khẩu khi gửi. Không lưu mật khẩu. Chưa thử lỗi xóa native kéo dài qua kill hoặc chứng minh không còn dữ liệu trên đĩa máy thật.
- SessionProvider.tsx:37–58 che đa nhiệm, dọn listener. useConfigStatus.ts:19–41 giải phóng subscription. Không thấy bằng chứng rò bộ nhớ từ source. Chưa đo heap. Cần thử riêng lúc A05 chuyển refreshing, treeFor về public, T hiện tạm và quay lại active trong khi có tương tác. P72 cần kiểm thao tác khi xoay, chữ 200%, bàn phím, focus, tương phản và trình đọc. Không quy kết lỗi UI chỉ từ số dòng.
- Quyền ở access.ts:4–15 mới kiểm cây và tab. Chưa có guard con theo record, exam, cycle, CAP/MAN hoặc bác sĩ phụ trách. Không thể nghiệm thu cách ly tài nguyên chỉ từ kiểm tra role. Backend vẫn quyết định qua SecurityConfig.java:48–65, JwtAuthenticationFilter.java:40–55, UserPrincipal.java:40–75, phương thức và service ở bảng D.

## G. Kiểm thử và giới hạn bằng chứng

Windows, Node 24.12.0. Lệnh npm trong mobile, CI=1, Expo ở chế độ offline để dùng công cụ đã cài. Dấu — là không áp dụng hoặc không chạy. Ba lần chạy Jest dùng cùng bộ test.

| Check | Command | Exit code | Result | Passed | Failed | Skipped | Ghi chú |
|---|---|---|---|---|---|---|---|
| Q lint | npm.cmd run lint | 0 | PASS | — | — | — | expo lint |
| Q typecheck | npm.cmd run typecheck | 0 | PASS | — | — | — | tsc --noEmit |
| Jest mặc định | npm.cmd test -- --runInBand | 0 | PASS | 176 | 0 | 0 | 16 suite, 0 snapshot |
| Jest android | npm.cmd test -- --runInBand --preset=jest-expo/android | 0 | PASS | 176 | 0 | 0 | 16 suite, 0 snapshot |
| Jest ios | npm.cmd test -- --runInBand --preset=jest-expo/ios | 0 | PASS | 176 | 0 | 0 | 16 suite, 0 snapshot |
| Java | npm.cmd run test:integration -- --runInBand | 1 | BLOCKED | 0 | 1 | 2 | config.test.ts:9 dừng trước HTTP. session và triage skip |
| Expo | npx.cmd --no-install expo install --check | 0 | PASS offline | — | — | — | CLI cảnh báo độ tin cậy hạn chế |
| Cây package | npm.cmd ls --depth=0 và npm.cmd ls --all | 0, 0 | PASS | — | — | — | Không cài hoặc nâng cấp |
| Format | npm.cmd run format:check | 0 | PASS | — | — | — | Chỉ check |
| Git | git diff --check | 0 | PASS | — | — | — | Tracked, không bao gồm file mới |
| Doctor | expo-doctor | — | NOT TESTED | — | — | — | Không có binary cục bộ |
| G | npx expo start --go --lan | — | BLOCKED | — | — | — | adb devices không có thiết bị, không có iPhone để thao tác |
| E2E | Maestro | — | NOT TESTED | — | — | — | Không có CLI trên PATH hoặc flow tracked phù hợp Expo Go |

Thiếu cấu hình development, TEST_API_ORIGIN và TEST_TRIAGE_VERSION. Chưa có cặp thông tin QA để opt-in session và chưa bật DR_TEST_TRIAGE_WRITES. Có tiến trình Java không đủ chứng minh đó là DB thử cô lập. Không gửi HTTP vào dịch vụ thật, không gửi SMS, không mở dialer, không gọi số thật. Không chạy Maven, không đổi dependency, lock, cấu hình, snapshot hay source.

**Bằng chứng lịch sử, không phải lần chạy này.** README:100–107,120–126,134–151,204–214,229–245 ghi AVD Pixel 8, Android 16 API 36, Expo Go 58.0.6 và iPhone 15 Pro Max iOS 27.2.1, Go 58.0.8. Kế hoạch dòng 14 cho phép AVD. Máy ảo chưa chứng minh phần cứng, gọi, camera hoặc hành vi hệ điều hành máy thật. P33 từng kiểm B và logout offline trên hai máy. P43 có biên bản AVD vào T/L, Back và mất mạng, Java A54/A56/A57 với cờ chưa nhấn. P43 chưa xác nhận iPhone hoặc A53. Bằng chứng không chứng minh bản cài độc lập không Metro.

M01 bị chặn, M02 có test host và lịch sử một phần, M03–06 thiếu nghiệp vụ, M07 thiếu kiểm thiết bị toàn diện. M08–09 hoãn. Chưa có tỷ lệ coverage dòng/nhánh. Thiếu test tích hợp A53, alias N thật, quyền cha, 401 ghi, phản hồi âm muộn, bộ cờ mâu thuẫn, điều hướng qua refresh, cache sau invalidate, mọi slice từ P51 và P71/P72.

## H. Thứ tự khắc phục


| Thứ tự | Finding | Task liên quan | Việc cần sửa | File liên quan | Dependency | AC xác minh |
|---|---|---|---|---|---|---|
| 1 · Ngay | P0-001 | P43 | Tách mở cảnh báo khỏi trạng thái gửi | Questionnaire.tsx, gate.ts, gate.test.tsx | Không cần gói thật cho Jest | Chọn giữa request, phản hồi cũ không mở L/J/D |
| 2 · Ngay | G04 | P43 | Giữ khóa, lấy bản duyệt và đích QA an toàn | config.ts, README.md | Chủ chuyên môn và QA | Đủ bốn khóa, lời, số, version, M01 hai OS, không gọi thật |
| 3 · Trước khi đi tiếp | P1-002 | P22, P31 | Xử lý 401 ghi qua coordinator | client.ts, coordinator.test.ts | Kiểm generation | Một rotation, không replay ghi |
| 4 · Trước khi đi tiếp | P1-001 | P33, P43 | Đối chiếu role N trước khi mở alias | credentials.ts, integration/session.test.ts | QA N và B, KT3 | A03/A05 đúng chủ, A53 đúng một lần, B bỏ qua |
| 5 · Trước khi đi tiếp | P2-002, G03 | P43 | Kiểm payload, xác nhận mã tạo và cập nhật | api/screening.ts, gate.test.tsx | Chủ contract | Không nhận sai tổ hợp, không gửi lại khi timeout |
| 6 · Trước tích hợp | P2-001 | P22 → P51 | Vô hiệu snapshot theo entry | cache.ts, client.test.ts | Trước khi dùng A12 | Snapshot cũ không đọc được, GET lại đúng chủ |
| 7 · Trước tích hợp | Q/G | P43 → P51 | Chạy lại QA, sau đó A12 → A13 → A12 | test/integration, features/account/person | P43 đạt trước P51 | N và B qua AC, giữ năm sinh, timeout không lặp ghi |
| 8 · Trước tích hợp | G22, G27, KT2–8, KT10 | P601–629, P71 | Chỉ nối phần duyệt theo đồ thị | Module ở B, API ở D | P51 cả hai vai trò | Đối soát GET, quyền, 403, đổi chủ, mạng lỗi |
| 9 · Sau theo ngoại lệ | M07 | P41, P42 → P72 | Đóng checklist tiếp cận và hiệu năng | shared/ui, shared/forms, LoginScreen.tsx | P71 | TalkBack, VoiceOver, chữ 200%, focus và xoay |

## I. Kết luận theo 10 câu hỏi

1. **Đã triển khai bao nhiêu?** 11/43 task có mã, 3/43 VERIFIED theo bằng chứng nêu ở B. Chín F có mã một phần hoặc hơn. Không có E2E PASS mới.
2. **COMPLETED nào chưa đạt?** P22 có sai lệch cụ thể. P23, P31, P32, P33 cần tái xác minh tác động P43. P41 và P42 còn AC đã được phép chuyển P72. Không coi thiếu biên bản mới là bằng chứng code sai.
3. **Khớp backend?** Khớp 46 định tuyến, chưa khớp hoàn toàn ở role, xử lý lỗi và ràng buộc phản hồi. Chưa có 39 caller.
4. **API chắc chắn gặp lỗi?** Khi A03/A05 trả benh_nhan, decoder chắc chắn từ chối. A56 cập nhật trả 200 bị từ chối có chủ đích. A53 nhận 401/1002 không kích hoạt rotation ở nhánh ghi. Không có bằng chứng endpoint luôn lỗi với mọi input.
5. **Luồng sai hoặc chưa chạy?** M01, T → N → A53 → J, nhánh nguy cơ và toàn bộ nghiệp vụ từ P51. Lối B chỉ tới khung D và thoát ở A.
6. **Chỉ UI?** J/H/D chỉ tiêu đề, chưa phải feature. T có logic bị khóa. A mới có logout. Không tính chúng là chức năng hoàn tất.
7. **Vượt phạm vi?** Chưa thấy route, nút hoặc request runtime cho phần hoãn. Không tính fixture test và registry là hoạt động nghiệp vụ.
8. **Rủi ro dữ liệu?** Có rủi ro chấp nhận cờ mâu thuẫn, snapshot cũ cùng chủ, trạng thái active sau 401. Chưa thấy bằng chứng lộ chéo tài khoản hoặc phục hồi sau logout trong test hiện có.
9. **Chuyển phase?** Chưa. P51 phải đợi P43. Phase 6 phải đợi P51 chạy cả hai vai trò.
10. **Làm gì ngay?** Tiếp tục P43 bằng ca hồi quy P0-001, giữ G04 đóng. Mở lại P22 cho 401 và cache, xác minh KT3 và A53 với QA. Sau đó chạy lại Q, integration, G và AC-T/L trước quyết định mở P51.

## Phụ lục · Phạm vi và cách tái kiểm

### Git và nguồn

- git status --short --branch, git status --short -uall, git diff, git diff --stat, git diff --cached --stat, git log -16 --oneline và lịch sử mobile/src. Nhánh main theo origin/main cục bộ, không fetch. Trước báo cáo có 10 file sửa (+211/−26), 8 file mới, không có staged. Không tính file audit này là implementation.
- HEAD có P42. Working tree sửa implementation-plan.md, mobile/README.md, app/index.tsx, app/login.tsx, LoginScreen.tsx, BootstrapScreen.tsx, api/config.ts, useConfigStatus.ts, RootStack.test.tsx, SessionProvider.tsx. Mới gồm Questionnaire.tsx, __fixtures__/screening.ts, api/screening.ts, gate.ts, gate.test.tsx, platform/dialer/index.ts, platform/dialer/open.ts và test/integration/triage.test.ts. Cần đủ file mới để tái tạo kết quả. Không thử checkout riêng HEAD.
- Đọc AGENTS.md, 21 Markdown trong hai thư mục frontend, API_SPECIFICATION.md, trích văn bản 4 DOCX, 2 PDF (11 và 17 trang), tham chiếu HTML và tieuchi.txt. Dùng phần duyệt của đặc tả khi tài liệu gốc rộng hơn. Chưa kiểm trực quan từng trang, ảnh nhúng, font, so pixel hoặc toàn bộ SVG.
- Đã lập chỉ mục 353 Java trong src/main/java, truy controller → service cho 46 API. Kiểm sâu DTO, xử lý và quyền ở bảy thao tác có caller. Với 39 API còn lại chỉ đối chiếu định tuyến, điểm vào service, schema tài liệu, gap và một số ràng buộc liên quan. **Chưa xác minh từng nhánh service, từng annotation DTO, repository, enum, SQL và serialization thật của 39 API MISSING FRONTEND**. Không rà toàn bộ backend/src/test, lịch sử migration, hạ tầng SMS, storage hoặc API ngoài tập duyệt.
- Kiểm package.json, app.json, tsconfig.json, Jest, ESLint, format.mjs, .editorconfig, khai báo môi trường, lockfile v3 và cây cài đặt. Không kiểm từng hash dependency, mã bên thứ ba, tệp sinh .expo, native build hay binary asset. Không có số liệu hiệu năng thực tế. Kết quả tĩnh không loại trừ lỗi môi trường.

### Danh mục mobile/src và mobile/test

74 file nguồn và test được đưa vào rà soát. Các tệp test ở đây gồm 16 suite mặc định và 3 integration. Không có bộ E2E riêng trong cây này.

| Thư mục từ mobile/ | File |
|---|---|
| src/app | `+native-intent.ts`, `_layout.tsx`, `index.tsx`, `login.tsx` |
| src/app/(home) | `_layout.tsx`, `account.tsx`, `diary.tsx`, `history.tsx`, `records.tsx` |
| src/core/config | `environment.test.ts`, `environment.ts` |
| src/core/http | `client.ts`, `raw.ts` |
| src/core/http/contracts | `decode.ts`, `registry.ts` |
| src/core/policy | `access.ts` |
| src/core/query | `cache.ts`, `pages.ts` |
| src/core/session | `coordinator.test.ts`, `coordinator.ts`, `credentials.ts` |
| src/design | `Fonts.tsx` |
| src/design/icons | `Icon.tsx`, `LoginIcons.tsx` |
| src/design/tokens | `index.test.ts`, `index.ts` |
| src/features/account/session | `Logout.tsx` |
| src/features/auth | `LoginScreen.test.tsx`, `LoginScreen.tsx` |
| src/features/auth/api | `session.ts` |
| src/features/auth/api/refresh | `index.test.ts`, `index.ts` |
| src/features/triage | `Questionnaire.tsx`, `gate.test.tsx`, `gate.ts`, `BootstrapScreen.test.tsx`, `BootstrapScreen.tsx`, `useConfigStatus.ts` |
| src/features/triage/__fixtures__ | `screening.ts` |
| src/features/triage/api | `screening.ts`, `config.test.ts`, `config.ts` |
| src/navigation | `RootStack.test.tsx`, `RootStack.tsx`, `RootTabs.tsx`, `routes.ts` |
| src/navigation/providers | `SessionProvider.tsx` |
| src/platform/dialer | `index.ts`, `open.ts` |
| src/platform/vault | `index.test.ts`, `index.ts` |
| src/shared/forms | `ChoiceGroup.tsx`, `Controls.test.tsx`, `DateField.tsx`, `Field.tsx`, `FormSheet.tsx`, `SecretField.tsx`, `values.test.ts`, `values.ts` |
| src/shared/ui | `ActionButton.tsx`, `ConfirmDialog.tsx`, `Foundation.test.tsx`, `ResourceList.test.tsx`, `ResourceList.tsx`, `ScreenFrame.tsx`, `SourceValue.tsx`, `StatusPanel.tsx`, `TextBlock.tsx` |
| test | `setup.ts` |
| test/contracts | `registry.test.ts` |
| test/integration | `triage.test.ts`, `config.test.ts`, `session.test.ts` |
| test/network | `client.test.ts` |

### Tra cứu Java cho 46 route

Đường dẫn tương đối từ backend/src/main/java/com/example/drmayday/. Dòng của từng phương thức ở bảng D.
- `features/auth/controller/AuthController.java`
- `features/auth/service/impl/AuthServiceImpl.java`
- `features/auth/service/impl/PatientRegistrationServiceImpl.java`
- `features/lesion/controller/LesionEpisodeController.java`
- `features/lesion/controller/LesionLocationController.java`
- `features/lesion/controller/LesionPhotoController.java`
- `features/lesion/service/impl/LesionEpisodeServiceImpl.java`
- `features/lesion/service/impl/LesionLocationServiceImpl.java`
- `features/lesion/service/impl/LesionPhotoServiceImpl.java`
- `features/media/controller/AttachmentController.java`
- `features/media/controller/LocalFileController.java`
- `features/media/service/impl/AttachmentServiceImpl.java`
- `features/media/service/impl/LocalStorageService.java`
- `features/medicalrecord/controller/ExamController.java`
- `features/medicalrecord/controller/MedicalRecordController.java`
- `features/medicalrecord/controller/PatientMedicalRecordController.java`
- `features/medicalrecord/controller/VitalSignsController.java`
- `features/medicalrecord/service/impl/ExamServiceImpl.java`
- `features/medicalrecord/service/impl/MedicalRecordServiceImpl.java`
- `features/medicalrecord/service/impl/VitalSignsServiceImpl.java`
- `features/medicine/controller/MedicineController.java`
- `features/medicine/service/impl/MedicineServiceImpl.java`
- `features/prescription/controller/PrescriptionController.java`
- `features/prescription/service/impl/PrescriptionServiceImpl.java`
- `features/profile/controller/ProfileController.java`
- `features/profile/service/impl/ProfileServiceImpl.java`
- `features/stimulation/controller/StimulationTestController.java`
- `features/stimulation/service/impl/StimulationTestServiceImpl.java`
- `features/triage/controller/RedFlagScreeningController.java`
- `features/triage/service/impl/RedFlagScreeningServiceImpl.java`
- `features/uas7/controller/Uas7Controller.java`
- `features/uas7/service/impl/Uas7ServiceImpl.java`
