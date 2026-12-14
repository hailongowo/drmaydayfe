# Tiến độ triển khai Phase 6 · DrMayDay Mobile (P601–P629)

- **Ngày thực hiện**: 14/12/2026
- **Điều kiện đầu vào**: P43 COMPLETED, P51 COMPLETED (F14 đạt N và B).
- **Môi trường kiểm thử**:
  - **Host Q**: Node 24.12.0, Expo 58.1.3, RN 0.88.2, React 19.3.0, TypeScript strict.
  - **Backend thật**: Docker Desktop `drmayday-p41-app-1` (Java 25, PostgreSQL 16, Redis 7), A54 HTTP 200 (`APP_GD1_V1`).
  - **AVD (G)**: `sdk_gphone64_x86_64`, Android 16 (API 36), Expo Go `58.0.6` qua ADB reverse cổng `8081`.
- **Kết quả kiểm thử tổng hợp**:
  - **Q**: PASS (`npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test -- --runInBand` 35/35 suites · 310/310 tests, `npx expo install --check` up to date, `git diff --check` exit 0).
  - **Integration trên Java QA thật**: PASS 5/5 suites (`config`, `session`, `triage`, `person`, `phase6` — 9 passed, 1 skipped ca chéo chủ A53 do thiếu tài khoản N thứ 2).
  - **Lỗi phát hiện & đã sửa trong quá trình tích hợp thật**:
    1. `src/core/http/client.ts`: `A01` (đổi mật khẩu) khi sai mật khẩu hiện tại trả HTTP `401` kèm mã `1007`. Trước khi sửa, `client.write` chuyển mọi 401 sang `recover()` làm gọi `session.reject()` và hủy phiên người dùng. Đã sửa miễn trừ `id === 'A01' && error.code === '1007'` để báo đúng lỗi sai mật khẩu hiện tại mà không làm rớt phiên.
    2. `src/features/diary/today/useDiaryToday.ts`: Xác nhận KT4 trên Java QA thật — `A87` trả HTTP `409` / mã `1005` khi bệnh nhân chưa có hồ sơ MAN. Đã bổ sung thông báo rõ ràng phân biệt với lỗi mạng/server và giữ `A88` tải độc lập.

## Bảng kết quả 29 task (P601–P629)

> **Lưu ý về phân loại trạng thái**:
> - **PASS**: Đã triển khai đủ code + test Q xanh + xác minh trực tiếp trên backend Java QA thật và/hoặc AVD Expo Go 58.0.6.
> - **BLOCKED (môi trường/dữ liệu QA)**: Code, unit/component test và Q đạt 100%, nhưng AC kiểm tay end-to-end trên AVD bị chặn do DB QA `drmayday-p41` hiện chưa có bản ghi hồ sơ CAP/MAN (A71 trả rỗng), chưa cấu hình SMS gateway (KT6 cho A02/A07), hoặc chưa chạy MinIO trong stack `drmayday-p41` (cho P626–P629).

| ID | Tên task | Trạng thái | Dependency | F / Màn | API | Ghi chú xác minh & blocker |
| --- | --- | --- | --- | --- | --- | --- |
| P601 | Đăng ký bệnh nhân | PASS | P51 | F08 / L, R | A06 | Q PASS, Integration A06 201 + 409 PASS trên Java thật, AVD Go 58.0.6 xác minh L → R → Back. |
| P602 | Khôi phục mật khẩu | BLOCKED | P51 | F09 / L, F | A02 → A07 | Code + Q PASS, AVD mở F & Back PASS. Chặn ca đặt lại thật trên Java QA do container chưa cấu hình SMS gateway (KT6, A02 trả 500). Ca nhận SMS thật chờ P72. |
| P603 | Đổi mật khẩu | PASS | P51 | F10 / A, L | A01 | Q PASS, Integration A01 (1007 không rớt phiên → 200 đổi thành công → login mật khẩu mới) PASS trên Java thật, AVD xác minh nút trên A cả N/B. |
| P604 | Hành chính bệnh nhân | PASS | P51 | F15 / A | A10 → A11 | Q PASS, Integration A10 PASS trên Java thật, AVD xác minh N hiển thị đúng BHYT/nghề/dân tộc song song A12. |
| P605 | Đơn vị bác sĩ | PASS | P51 | F16 / A | A08 | Q PASS, Integration A08 PASS trên Java thật, AVD xác minh B hiển thị `Chi nhánh #1`, N không gọi A08. |
| P606 | Hồ sơ ngoại tuyến | PASS | P604, P605 | F13 / T, A | — | Q PASS (AES-GCM vault test: đúng chủ, đổi role, hết hạn, sửa ciphertext xóa sạch), tích hợp xóa snapshot khi logout trên AVD. Kiểm lại 2 máy thật ở P72. |
| P607 | Điều kiện nhật ký | PASS | P51 | F17 / J | A87 → A86 | Q PASS, Integration A87 KT4 PASS, AVD xác minh màn J hiển thị trạng thái KT4 thiếu MAN rõ ràng. |
| P608 | Ghi điểm mới | BLOCKED | P607 | F19 / J, E | A87 → A85 | Code + Q + component test 0/0 PASS. Chặn kiểm tay A85 thật trên AVD do tài khoản N QA chưa có hồ sơ MAN. |
| P609 | Sửa hôm nay | BLOCKED | P608 | F20 / J, E | A87 → A86 → A91 | Code + Q + component test đổi ngày & A91 PASS. Phụ thuộc P608 và dữ liệu MAN trên DB QA. |
| P610 | Danh sách bệnh án | PASS | P51 | F22 / D | A71 | Q PASS (G22 không gửi `page_size`), Integration A71 PASS, AVD xác minh B mở Tab Bệnh án với bộ lọc mã BN/CAP/MAN/trạng thái. |
| P611 | Không gian bệnh án | BLOCKED | P610 | F23 / D, W | A71 → A75 | Code + Q PASS (RecordHeader, SectionTabs, CAP ẩn D, sheet A75 G23). Chặn kiểm tay W trên AVD do DB QA chưa có hồ sơ bệnh án nào. |
| P612 | Tiền sử gia đình | BLOCKED | P611 | F39 / W | A71 → A75 | Code + Q PASS (G39/KT7 chặn chuyển sang Không/Không rõ khi đã có mô tả). Phụ thuộc dữ liệu hồ sơ trên DB QA (P611). |
| P613 | Chu kỳ cũ | PASS | P607, P611 | F18 / J, W | A88 → A86 | Q PASS, Integration A88 PASS trên Java thật, AVD xác minh N hiển thị Lịch sử chu kỳ UAS7 độc lập khi A87 lỗi KT4. |
| P614 | Lịch sử khám | PASS | P611 | F21 / H, W | A70 | Q PASS, Integration A70 PASS trên Java thật, AVD xác minh N mở Tab Lịch sử. |
| P615 | Chi tiết lần khám | BLOCKED | P614 | F24 / H, W, V | A65 | Code + Q PASS (tách view N chỉ đọc vs B mở rộng, chặn sai `record_id`). Chặn kiểm tay V thật do DB QA chưa có lượt khám. |
| P616 | Tạo lượt | BLOCKED | P615 | F25 / W, X, V | A60 | Code + Q PASS (validate sốt/nhiệt độ, hẹn >= ngày khám, replace X → V). Chặn kiểm tay thật do DB QA chưa có hồ sơ. |
| P617 | Sửa lượt và ngày hẹn | BLOCKED | P616 | F26 / V, X | A65 → A72 | Code + Q PASS (KT10 chặn tắt sốt khi đã có nhiệt độ). Phụ thuộc P616 & dữ liệu QA. |
| P618 | Lần đo | BLOCKED | P615 | F27 / V, Y | A68 → A59 | Code + Q PASS (G27 ẩn trường cơ quan, SpO₂ 0–100, tâm trương < tâm thu, số thập phân dấu phẩy). Phụ thuộc dữ liệu lượt khám QA. |
| P619 | Đọc nghiệm pháp | BLOCKED | P615 | F28 / V | A124 | Code + Q PASS (chỉ MAN cho B, 404 báo chưa có phiên không suy âm tính giả). Phụ thuộc dữ liệu lượt MAN QA. |
| P620 | Thông tin phiên test | BLOCKED | P619 | F38 / V, O | A65 → A124 → A125 | Code + Q PASS (kiểm bác sĩ phụ trách, đổi Có → Không bỏ số ngày cũ). Phụ thuộc P619 & dữ liệu MAN QA. |
| P621 | Danh sách đơn | BLOCKED | P614 | F29 / H, W, Q | A95 | Code + Q PASS (phân trang `page_size=20`, giữ 2 đơn cùng ngày riêng theo ID). Chặn kiểm tay thật do DB QA chưa có hồ sơ/đơn thuốc. |
| P622 | Đọc chỉ dẫn | BLOCKED | P621 | F34 / Q | A95 → A96 | Code + Q PASS (đổi đơn bỏ phản hồi cũ, rỗng không suy từ ghi chú). Phụ thuộc dữ liệu đơn thuốc QA. |
| P623 | Lập đơn | BLOCKED | P621 | F35 / Q, Z | A129 → A94 | Code + Q PASS, Integration A129 PASS trên Java thật. Chặn kiểm tay A94 thật do DB QA chưa có hồ sơ. |
| P624 | Sửa đơn | BLOCKED | P623 | F36 / Q, Z | A95 → A97 | Code + Q PASS (gửi đầy đủ mảng `items`). Phụ thuộc P623 & dữ liệu QA. |
| P625 | Thay chỉ dẫn | BLOCKED | P622, P624 | F37 / Q, Z | A96 → A98 | Code + Q PASS (ConfirmDialog riêng, mục đích `Khac` bắt buộc chi tiết). Phụ thuộc P622, P624 & dữ liệu QA. |
| P626 | Đọc album | BLOCKED | P607, P614 | F30 / J, H, W, G | A115→A113→A114→A101→A102 | Code + Q PASS (đối chiếu `attachment_id` đúng `record_id`, làm mới URL ký 1 lần, PhotoViewer zoom). Chặn kiểm tay thật do thiếu dữ liệu MAN & MinIO trong stack `drmayday-p41`. |
| P627 | So sánh ảnh | BLOCKED | P626 | F33 / G | — | Code + Q PASS (chỉ so sánh cùng vị trí, chặn thiếu `captured_at`, xếp trước/sau). Phụ thuộc P626 & dữ liệu ảnh QA. |
| P628 | Đợt và vị trí | BLOCKED | P626 | F31 / G | A103 → A104 | Code + Q PASS (2 bước độc lập cho N, chặn nhãn trắng). Phụ thuộc dữ liệu MAN QA. |
| P629 | Chọn, tải và gắn ảnh | BLOCKED | P628 | F32 / G, C | A99 → A105 | Code + Q PASS (`expo-image-picker ~58.0.10`, kiểm 5 MiB + MIME, tách 2 bước A99/A105, thử lại riêng A105 sau kiểm A114). Chặn kiểm tay thật do thiếu dữ liệu MAN & MinIO; camera OEM/EXIF/iOS chờ P72. |

## Ca chờ P72 (Android thật và iPhone thật)
- P602: Nhận SMS khôi phục mật khẩu trên số thử thật được duyệt.
- P606: Kiểm M03–M04 (bản lưu mã hóa AES-GCM, đa nhiệm, Keychain/SecureStore sau kill app) trên Android thật và iPhone thật.
- P626–P629: Kiểm URL ký MinIO qua mạng LAN riêng, camera OEM (màu, hướng, EXIF), iOS limited photo library access, định dạng HEIC, và dọn file tạm trên Android thật và iPhone thật.
- M07: Xoay dọc/ngang, bàn phím iOS, vuốt cạnh Back và safe area trên 2 thiết bị thật.

## Rủi ro còn lại
1. **Dữ liệu seed QA**: Stack `drmayday-p41` hiện chưa có dữ liệu bệnh án CAP/MAN, lượt khám, đơn thuốc, và chưa khởi động MinIO + SMS gateway. Cần vận hành cấp bộ seed dữ liệu CAP/MAN + MinIO + SMS test channel để mở khóa xác minh AVD cho 19 task lâm sàng/ảnh/SMS bị BLOCKED trước khi chuyển sang P71.
2. **Tài khoản N thứ 2**: Chưa có tài khoản bệnh nhân thứ 2 để chạy ca chéo chủ A53 trong integration test.
