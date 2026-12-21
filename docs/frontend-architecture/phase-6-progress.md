# Tiến độ triển khai Phase 6 · DrMayDay Mobile (P601–P629)

- **Ngày cập nhật**: 15/12/2026
- **Điều kiện đầu vào**: P43 COMPLETED, P51 COMPLETED (F14 đạt N và B).
- **Môi trường kiểm thử sau seeding**:
  - **Host Q**: Node 24.12.0, Expo 58.1.3, RN 0.88.2, React 19.3.0, TypeScript strict.
  - **Backend thật**: Docker Desktop `p6-java` (`127.0.0.1:8080`, A54 HTTP 200 `APP_GD1_V1`), `drmayday-minio` (`127.0.0.1:9000-9001`), `p6-sms` (sandbox OTP `/run/qa/code`), `drmayday-p41-postgres-1`, `drmayday-p41-redis-1`.
  - **AVD (G)**: `sdk_gphone64_x86_64`, Android 16 (API 36), Expo Go `58.0.6` qua ADB reverse cổng `8082` trỏ `http://10.0.2.2:8080` và MinIO `http://10.0.2.2:9000`.
- **Kết quả kiểm thử tổng hợp**:
  - **Q**: PASS (`npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test -- --runInBand` 35/35 suites · 310/310 tests, `npx expo install --check` up to date, `git diff --check` exit 0).
  - **Integration trên Java QA thật**: **PASS 6/6 suites · 15/15 tests (0 skipped)** (`config`, `session`, `triage` gồm ca chéo chủ N2, `person`, `phase6`, `phase6-full`).
  - **Các lỗi phát hiện & đã sửa phía client**:
    1. `src/core/http/client.ts`: Miễn trừ `A01` trả HTTP 401/1007 không hủy phiên người dùng.
    2. `src/features/diary/today/useDiaryToday.ts`: Xử lý `A87` KT4 (409/1005 khi thiếu MAN).
    3. `src/features/prescriptions/prescriptions.ts` & `PrescriptionFormScreen.tsx`: Căn chỉnh enum `prescription_status` khớp backend (`DANG_DIEU_TRI`, `HOAN_THANH`, `HUY`).
    4. `src/features/gallery/CaptureScreen.tsx`: Căn chỉnh `progression_stage` khớp backend (`start`, `peak`, `normal`).
  - **2 lỗi backend thật từng chặn 2 task (không sửa backend theo quy tắc `AGENTS.md` — cập nhật 21/12/2026: cả hai đã được sửa ở upstream `anhhoangtrung05/DrMayDayBackend` @ `69d5562`, chờ kiểm chứng lại trên mobile)**:
    1. **P616 (`POST /api/v1/exams` — A60)**: Trước đây `ExamServiceImpl.createExam()` chỉ lưu `phienkham` mà không tạo bản ghi subtype `phienkhamman`/`phienkhamcap` → HTTP 400 / mã `1001`. Upstream đã tự tạo dòng khám CAP/MAN kèm phiên khám.
    2. **P623 (`POST /api/v1/prescriptions` — A94)**: Trước đây `CreatePrescriptionRequest` không có `exam_id` → vi phạm `NOT NULL` trên `donthuoc.ma_phien_kham` (HTTP 400 / mã `1001`). Upstream commit `4a211f6` đã khôi phục `exam_id` bắt buộc trên A94 và `2a7111e` khôi phục lọc `exam_id` trên A95 (cần cập nhật client F35 gửi `exam_id` khi kiểm lại).

## Bảng kết quả 29 task (P601–P629)

| ID | Tên task | Trạng thái | Dependency | F / Màn | API | Ghi chú xác minh |
| --- | --- | --- | --- | --- | --- | --- |
| P601 | Đăng ký bệnh nhân | **PASS** | P51 | F08 / L, R | A06 | Q PASS, Integration A06 201+409 PASS, AVD L→R→Back PASS |
| P602 | Khôi phục mật khẩu | **PASS** | P51 | F09 / L, F | A02 → A07 | Q PASS, Integration A02→`p6-sms`→A07 1008→200→relogin PASS, AVD F PASS (SMS máy thật chờ P72) |
| P603 | Đổi mật khẩu | **PASS** | P51 | F10 / A, L | A01 | Q PASS, Integration A01 (1007 không rớt phiên → 200 → relogin) PASS, AVD PASS |
| P604 | Hành chính bệnh nhân | **PASS** | P51 | F15 / A | A10 → A11 | Q PASS, Integration A10 PASS, AVD N hiển thị song song A12 PASS |
| P605 | Đơn vị bác sĩ | **PASS** | P51 | F16 / A | A08 | Q PASS, Integration A08 PASS, AVD B hiển thị `Chi nhánh #1` PASS |
| P606 | Hồ sơ ngoại tuyến | **PASS** | P604, P605 | F13 / T, A | — | Q PASS (AES-GCM vault M03), xóa sạch khi logout trên AVD (2 máy thật chờ P72) |
| P607 | Điều kiện nhật ký | **PASS** | P51 | F17 / J | A87 → A86 | Q PASS, Integration A87/A86 PASS, AVD J hiển thị `WeekStrip` 7 ngày thật PASS |
| P608 | Ghi điểm mới | **PASS** | P607 | F19 / J, E | A87 → A85 | Q PASS, Integration A85 ghi `0/0` PASS, AVD J cập nhật thật PASS |
| P609 | Sửa hôm nay | **PASS** | P608 | F20 / J, E | A87 → A86 → A91 | Q PASS, Integration A91 sửa `1/2`→`3` PASS, AVD E hiển thị đúng `1/2` PASS |
| P610 | Danh sách bệnh án | **PASS** | P51 | F22 / D | A71 | Q PASS (G22), Integration A71 PASS, AVD D lọc `MAN` hiện hồ sơ #16 PASS |
| P611 | Không gian bệnh án | **PASS** | P610 | F23 / D, W | A71 → A75 | Q PASS, Integration A75 PASS, AVD W thẻ A hiển thị chẩn đoán thật PASS |
| P612 | Tiền sử gia đình | **PASS** | P611 | F39 / W | A71 → A75 | Q PASS (G39/KT7), Integration A75 PASS, AVD W thẻ B hiển thị tiền sử thật PASS |
| P613 | Chu kỳ cũ | **PASS** | P607, P611 | F18 / J, W | A88 → A86 | Q PASS, Integration A88/A86 PASS, AVD J & W hiển thị chu kỳ cũ PASS |
| P614 | Lịch sử khám | **PASS** | P611 | F21 / H, W | A70 | Q PASS, Integration A70 PASS, AVD W thẻ C hiển thị đúng lượt hồ sơ #16 PASS |
| P615 | Chi tiết lần khám | **PASS** | P614 | F24 / H, W, V | A65 | Q PASS, Integration A65 PASS, AVD V hiển thị chi tiết lần khám #9 PASS |
| P616 | Tạo lượt | **BLOCKED** | P615 | F25 / W, X, V | A60 | Code + Q PASS. Chặn bởi **lỗi backend thật**: `POST /api/v1/exams` vi phạm FK `fk_phien_bat_buoc_man` (trả 400/1001). |
| P617 | Sửa lượt và ngày hẹn | **PASS** | P616* | F26 / V, X | A65 → A72 | Q PASS (KT10), Integration A72 sửa ngày hẹn `30/12/2026` PASS trên lượt đã seed, AVD V đọc lại PASS. (*Lưu ý cạnh phụ thuộc P616 đang bị lỗi backend A60) |
| P618 | Lần đo | **PASS** | P615 | F27 / V, Y | A68 → A59 | Q PASS (G27), Integration A59→A68 PASS, AVD V hiển thị đủ mạch/HA/SpO₂/nhiệt độ thật PASS |
| P619 | Đọc nghiệm pháp | **PASS** | P615 | F28 / V | A124 | Q PASS, Integration A124 PASS, AVD V mở đúng phạm vi MAN PASS |
| P620 | Thông tin phiên test | **PASS** | P619 | F38 / V, O | A65 → A124 → A125 | Q PASS, Integration A125 (B1 phụ trách) + kiểm B2 PASS |
| P621 | Danh sách đơn | **PASS** | P614 | F29 / H, W, Q | A95 | Q PASS, Integration A95 (2 đơn cùng ngày) PASS |
| P622 | Đọc chỉ dẫn | **PASS** | P621 | F34 / Q | A95 → A96 | Q PASS, Integration A96 đọc lại chỉ dẫn PASS |
| P623 | Lập đơn | **BLOCKED** | P621 | F35 / Q, Z | A129 → A94 | Code + Q + Integration A129 PASS. Chặn bởi **lỗi backend thật**: `POST /api/v1/prescriptions` thiếu `ma_phien_kham` vi phạm `NOT NULL` trên bảng `donthuoc` (trả 400/1001). |
| P624 | Sửa đơn | **PASS** | P623* | F36 / Q, Z | A95 → A97 | Q PASS, Integration A97 sửa đơn đã seed đủ mảng `items` PASS (*phụ thuộc P623 đang bị lỗi backend A94) |
| P625 | Thay chỉ dẫn | **PASS** | P622, P624 | F37 / Q, Z | A96 → A98 | Q PASS (`ConfirmDialog`), Integration A98 thay bảng chỉ dẫn `Khac` + đọc lại A96 PASS |
| P626 | Đọc album | **PASS** | P607, P614 | F30 / J,H,W,G | A115→A113→A114→A101→A102 | Q PASS, Integration A115/113/114/101 + MinIO HTTP 200 PASS, AVD G (B chỉ xem & N có tạo) PASS |
| P627 | So sánh ảnh | **PASS** | P626 | F33 / G | — | Q PASS, Integration đối chiếu cặp ảnh seeded cùng vị trí PASS, AVD G lọc ngày PASS |
| P628 | Đợt và vị trí | **PASS** | P626 | F31 / G | A103 → A104 | Q PASS, Integration A103→A104 PASS, AVD N hiển thị đợt & vị trí vừa tạo PASS |
| P629 | Chọn, tải và gắn ảnh | **PASS** | P628 | F32 / G, C | A99 → A105 | Q PASS (`expo-image-picker ~58.0.10`), Integration A99 multipart → A105 link → MinIO 200 PASS, AVD N có nút `Thêm ảnh mới` PASS (camera OEM/EXIF/iOS chờ P72) |

## Ca chờ P72 (Android thật và iPhone thật)
- P602: Nhận SMS khôi phục mật khẩu trên số thử thật được duyệt.
- P606: Kiểm M03–M04 trên Android thật và iPhone thật.
- P626–P629: URL ký MinIO qua mạng LAN riêng, camera OEM (màu, hướng, EXIF), iOS limited photo library access, định dạng HEIC, và dọn file tạm.
- M07: Xoay màn hình, bàn phím iOS, vuốt cạnh Back và safe area trên hai máy thật.
