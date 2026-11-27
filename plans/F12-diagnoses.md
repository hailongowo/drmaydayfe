# Kế hoạch F12 · Chẩn đoán (diagnoses)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `8b1beb27-e258-4801-ae77-e6f1a30cf5b6`.

- Duyệt hiển thị đủ 6 cờ CIndU đúng DTO `UpsertChronicDiagnosisRequest` cùng cờ `may_day_cam_ung_khac` và gợi ý ghi `"Mày đay do nóng"` (STT 160) vào `may_day_cam_ung_khac_ghi_ro` để tương thích 100% với backend thật.
- Duyệt chế độ `remote` cho CDSS (`GET /api/v1/exams/{id}/decision-support`): chỉ hiển thị dữ liệu CDSS ở chế độ `mock`, còn `remote` trả trạng thái `unsupported` (không gọi API chưa có và không fallback mock).
- Nguồn cấu hình `EXPO_PUBLIC_DIAGNOSES_SOURCE` (mặc định theo `EXPO_PUBLIC_AUTH_SOURCE`, hỗ trợ `remote|mock|off`): bản `remote` gọi thẳng `GET /medical-records/{id}`, `PUT /acute-diagnosis`, `PUT /chronic-diagnosis` (`record_id` serialize `int64`, lược bỏ `may_day_cam_ung_khac_ghi_ro` khi `false` để tránh lỗi `400/2003` tại `ChronicDiagnosisServiceImpl:59`, validate ISO-8601 `Duration` ở `CAP`), không fallback sang mock khi lỗi.
- Đồng bộ kết luận đã xác nhận lên khối tóm tắt **A0 (chỉ đọc)** trong `MedicalRecordsScreen.tsx` (F07), chỉnh seed `phan_nhom_csu` của F07 sang `'CSU Type I'`, xử lý `409/4008` tự tải lại loại hồ sơ thực, cache AES-256-GCM slot `'diagnoses'` (5m/24h) và dọn sạch RAM/cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, export iOS/Android cho QA mock (`mobile/dist/f12-qa`) và remote (`mobile/dist/f12-remote`), ghi đúng 1 dòng `F12 · diagnoses` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F12 · diagnoses` ([diagnoses.spec.md](../spec/features/diagnoses.spec.md)), ưu tiên `P1`, phụ thuộc `F07, F11`.
- **Điểm vào:**
  1. Từ **F07 (`MedicalRecordsScreen`)**: nút **Chẩn đoán (F12)** tại chi tiết hồ sơ + khối tóm tắt **A0** chỉ đọc phản ánh kết luận.
  2. Từ **F08 Tab B (`EncountersScreen`)**: nút **Mở chẩn đoán (F12)**.
  3. Từ **Trang chủ (`App.tsx`)** và **Deep link** `drmayday://diagnoses` (chỉ `bac_si`/`admin`; chặn `benh_nhan`/`dieu_duong`).

## 2. Đối chiếu API & Mapper

| Thao tác | Method / Path | Phân loại | Nguồn | Lưu ý chính |
|---|---|---|---|---|
| Đọc hồ sơ & chẩn đoán | `GET /api/v1/medical-records/{id}` | `[MISMATCH]` | Remote + Mock | Chuẩn hóa `record_id` string, đọc `loai_benh_an` và `diagnosis`. |
| Chẩn đoán cấp (CAP) | `PUT /api/v1/acute-diagnosis` | `[MISMATCH]` | Remote + Mock | `record_id` int64; `tuoi_lan_dau_bi_benh >= 0`, `so_lan_may_day_cap_truoc >= 0`; ISO-8601 `Duration`; `409/4008` khi sai loại. |
| Chẩn đoán mạn (MAN) | `PUT /api/v1/chronic-diagnosis` | `[MISMATCH]` | Remote + Mock | `record_id` int64; enum ASCII chuẩn BE; `may_day_cam_ung_khac=true` bắt buộc `ghi_ro`, `false` lược bỏ khỏi JSON; ẩn/không gửi trường CSU/CIndU không khớp `chan_doan_chinh`. |
| Gợi ý CDSS | `GET /api/v1/exams/{id}/decision-support` | `[MISSING]` | Mock (Remote: `unsupported`) | Thẻ tham khảo `Gợi ý CDSS · QA (mock)`, không tự ghi đè kết luận bác sĩ. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO & Sources** — `mobile/src/diagnoses/{contracts,remote,mock}.ts`: domain/wire DTO, validator trả `"Kiểm tra loại hồ sơ và mô tả chẩn đoán."`, `RemoteDiagnosesSource` + `MockDiagnosesSource` (seed `#61 MAN`, `#62 CAP`, `#63 MAN` trống, CDSS `exam_id: '82'`).
2. **Repository & Encrypted Cache** — `mobile/src/diagnoses/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/sessionStore.ts`: AES-256-GCM slot `'diagnoses'` (5m/24h, tách `confirmed` và `draft`), `diagnosesKey`.
3. **State & Lifecycle** — `mobile/src/diagnoses/state.ts`, `mobile/src/auth/session.ts`, `mobile/src/nativeSession.ts`, `mobile/src/medical-records/{state,mock}.ts`, `mobile/.env.example`: SWR, chống double-submit `slow`, `409/4008` tự tải lại loại hồ sơ, đối soát `offline-after`, đồng bộ A0 sang F07, dọn sạch RAM/cache khi logout offline.
4. **UI & Navigation** — `mobile/src/diagnoses/DiagnosesScreen.tsx`, `mobile/src/App.tsx`, `mobile/src/medical-records/MedicalRecordsScreen.tsx`, `mobile/src/encounters/EncountersScreen.tsx`: 5 trạng thái UI, form CAP & MAN, khối A0 chỉ đọc tại F07, nút mở từ F07/F08/Trang chủ.
5. **Verification & Checkpoint** — `mobile/tests/diagnoses.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f12-qa/`, `mobile/dist/f12-remote/`: `npm.cmd run check` pass 100%, export QA mock & remote iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
