# Kế hoạch F11 · Khám thực thể phiên khám (exam-findings)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `cbd485b4-8231-4c17-bfcb-2121ad3f767c`.

- Duyệt giữ ranh giới form MAN theo đúng 20 trường của DTO thật `UpsertChronicExamFindingsRequest` (`ExamFindingsServiceImpl`), để bảng đặc điểm sẩn phù lặp (STT 34–35) cho F13 và upload ảnh thật (STT 31/41) cho F19.
- Duyệt xử lý thiếu `GET` endpoint trên `ExamFindingsController`: bản `remote` đọc từ cache mã hóa AES-256-GCM + ngữ cảnh F08 (khi `offline-after` đánh dấu `"Chưa xác nhận"`, không tự lặp `PUT`, và tuyệt đối không fallback sang mock khi BE trả `403`/`500`); bản `mock` có lookup phiên nội bộ (`81`/`82` MAN, `83`/`84` CAP) để kiểm thử đổi phiên đổi subtype và đối soát `offline-after`.
- Giữ quirk xóa chuỗi con của BE: khi tắt `phu_vi_tri_khac` (MAN) hoặc cờ cơ quan (CAP), mapper gửi `""` (không gửi `null`) để xóa dữ liệu cũ trên BE; không điền `0` thay cho `diem_aas7` bỏ trống.
- Nguồn cấu hình `EXPO_PUBLIC_EXAM_FINDINGS_SOURCE=remote|mock|off` (mặc định theo `EXPO_PUBLIC_AUTH_SOURCE`); chỉ cho phép `bac_si`/`admin` (chặn `benh_nhan`/`dieu_duong` kể cả deep link `drmayday://exam-findings`).
- File test dùng `mobile/tests/exam-findings.test.mjs` khớp glob `tests/*.test.mjs`; chạy `npm.cmd run check` đạt 100%, export iOS/Android vào `mobile/dist/f11-qa` và `mobile/dist/f11-remote`, ghi đúng 1 dòng `F11 · exam-findings` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F11 · exam-findings` ([exam-findings.spec.md](../spec/features/exam-findings.spec.md)), ưu tiên `P1`, phụ thuộc `F08`.
- **Điểm vào:**
  1. Từ **F08 (`EncountersScreen` · Tab B)**: nút **Mở khám thực thể (F11)** truyền `{ examId, loaiBenhAn, label }`.
  2. Từ **Trang chủ (`App.tsx`)** và **Deep link** `drmayday://exam-findings` (chỉ `bac_si`/`admin`).

## 2. Đối chiếu API & Mapper

| Thao tác | Method / Path | Phân loại | Nguồn | Lưu ý chính |
|---|---|---|---|---|
| Khám thực thể cấp (CAP) | `PUT /api/v1/acute-exam-findings` | `[MISMATCH]` (lệch guard BE `DOCTOR` vs `bac_si`) | Remote + Mock | `200/1000`; `so_lan_non >= 0`; tắt cờ cơ quan gửi `""` để xóa mô tả cũ; sai loại phiên → `409/4008`; thiếu phiên → `404/5008`. |
| Khám thực thể mạn (MAN) | `PUT /api/v1/chronic-exam-findings` | `[MISMATCH]` (lệch guard BE `DOCTOR` vs `bac_si`) | Remote + Mock | `200/1000`; `phu_vi_tri_khac=true` bắt buộc `ghi_ro`, `false` gửi `""`; `diem_aas7` trong `0..105`; sai loại phiên → `409/4008`. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO & Sources** — `mobile/src/exam-findings/{contracts,remote,mock}.ts`: domain types, validator trả `"Kiểm tra trường phụ của biểu hiện đang chọn."`, `RemoteExamFindingsSource` (không fallback mock), `MockExamFindingsSource` (`81`/`82` MAN, `83`/`84` CAP).
2. **Repository & Encrypted Cache** — `mobile/src/exam-findings/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/sessionStore.ts`: AES-256-GCM slot `'exam-findings'` tách theo `(examId, subtype)` (bản xác nhận 5m/24h + nháp 24h), `examFindingsKey`.
3. **State & Lifecycle** — `mobile/src/exam-findings/state.ts`, `mobile/src/auth/session.ts`, `mobile/src/nativeSession.ts`, `mobile/.env.example`: đổi phiên đổi subtype trước khi dựng form, chống double-submit `slow`, đối soát `offline-after`, xóa sạch RAM + cache khi logout offline, deep link `drmayday://exam-findings`.
4. **UI & Navigation** — `mobile/src/exam-findings/ExamFindingsScreen.tsx`, `mobile/src/encounters/EncountersScreen.tsx`, `mobile/src/App.tsx`: 5 trạng thái UI, form CAP và form MAN riêng biệt, nối từ F08 Tab B và Trang chủ.
5. **Verification & Checkpoint** — `mobile/tests/exam-findings.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f11-qa/`, `mobile/dist/f11-remote/`: `npm.cmd run check` pass 100%, export QA mock & remote iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
