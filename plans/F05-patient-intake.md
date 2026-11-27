# Kế hoạch F05 · Khai hồ sơ bệnh nhân nhánh A/B (patient-intake)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `928c0646-341a-426b-b82f-4e920916c8d6`.

- Duyệt cờ QA opt-in `EXPO_PUBLIC_AUTH_SOURCE=mock` + `EXPO_PUBLIC_PATIENT_INTAKE_QA=1` (tắt hoàn toàn trên bản `remote`, không fallback sang mock khi remote lỗi).
- Duyệt mô phỏng `photo_upload` bằng nút đính kèm/gỡ `attachment_id` QA (tái dùng mã ảnh bước 3 nếu có) và gắn nhãn chờ tích hợp F19.
- Duyệt hiển thị rõ nhãn `MOI` và `BAMAN_SL` (chờ duyệt chuyên môn) trên UI QA cho thông điệp theo dõi tại nhà nhánh cấp và các mục suy luận nhánh mạn.
- Tái sử dụng engine rẽ nhánh thuần của F22 (`evaluateQuestionVisibility`, `pruneHiddenAnswers`, `validateVisibleRequiredAnswers`, `buildSubmitAnswersPayload`), nối handoff + prefill từ F04 (`TriageScreen.tsx`), mở lịch sử F07 sau khi gửi, cache mã hóa AES-256-GCM slot `'patient-intake'` và dọn sạch RAM/cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, export QA iOS/Android vào `mobile/dist/f05-qa` và ghi đúng 1 dòng `F05 · patient-intake` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F05 · patient-intake` ([patient-intake.spec.md](../spec/features/patient-intake.spec.md)), ưu tiên `P1`, phụ thuộc `F03, F04, F07, F22`.
- **Điểm vào:**
  1. Trang chủ `benh_nhan` (`App.tsx`): nút **Khai hồ sơ bệnh án · QA** (chặn `bac_si`/`admin`/`dieu_duong`).
  2. Handoff từ cuối bước 3 **F04** (`TriageScreen.tsx`): truyền nhánh `<6 tuần` → A / `≥6 tuần` → B kèm dữ liệu prefill bước 2–3.
  3. Deep link `drmayday://patient-intake` (kiểm phiên và vai trò `benh_nhan`).

## 2. Đối chiếu API (3 thao tác `[MISSING]` → `MockPatientIntakeSource`)

| Thao tác | Method / Path | Phân loại | Nguồn | Quy tắc chính |
|---|---|---|---|---|
| Tự mở hồ sơ từ mẫu | `POST /api/v1/me/medical-records` | `[MISSING]` | Mock QA | `201/1001`, `{ template_id, answers }` → `{ record_id, template_id, trang_thai }`. |
| Đọc câu trả lời hồ sơ | `GET /api/v1/medical-records/{id}/answers` | `[MISSING]` | Mock QA | `200/1000`, mảng câu trả lời hoặc `[]`; kiểm chủ sở hữu (`403/3106`), thiếu hồ sơ (`404/2006`). |
| Lưu / gửi câu trả lời | `PUT /api/v1/medical-records/{id}/answers` | `[MISSING]` | Mock QA | `200/1000` → `{ count }`; cắt sạch câu ẩn qua `pruneHiddenAnswers`; chỉ ghi phần `patient`/`patdoc` khi hồ sơ còn mở (`403/3106` nếu đã `completed`); thiếu câu bắt buộc → `400/2003` `"Hoàn tất câu hỏi đang hiển thị."`. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO, Bộ câu hỏi A/B & Mock** — `mobile/src/patient-intake/{contracts,forms,mock}.ts`: nhánh A (A.1–A.9) & nhánh B (B.1–B.8), rẽ nhánh B.3/B.4, `matrix_table`, `photo_upload` mô phỏng, `system_output` gắn nhãn `MOI`/`BAMAN_SL`, prefill bước 2–3 F04, `MockPatientIntakeSource` đủ kịch bản lỗi/slow/offline.
2. **Repository & Encrypted Cache** — `mobile/src/patient-intake/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/{sessionStore,session}.ts`: AES-256-GCM slot `'patient-intake'`, lưu riêng câu trả lời đã xác nhận (5m/24h) và nháp cục bộ (24h), dọn sạch khi logout offline.
3. **State & Lifecycle** — `mobile/src/patient-intake/state.ts`, `mobile/src/triage/state.ts`, `mobile/src/nativeSession.ts`: 4 bước `select → fill → review → submitted`, giữ B.3 khi mở rộng `ca_hai` và cắt sạch B.4 khi quay lại `san_phu`, chống double-submit, đối soát `offline-after`, loại callback phiên cũ.
4. **UI & Navigation** — `mobile/src/patient-intake/PatientIntakeScreen.tsx`, `mobile/src/triage/TriageScreen.tsx`, `mobile/src/App.tsx`: đủ 5 trạng thái UI, controls cho `radio/checkbox/text/textarea/number/photo_upload/matrix_table`, nối F04 → F05 → F07.
5. **Verification & Checkpoint** — `mobile/tests/patient-intake.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f05-qa/`: `npm.cmd run check` pass 100%, export QA iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
