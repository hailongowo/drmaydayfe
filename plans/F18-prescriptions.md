# Kế hoạch F18 · Đơn thuốc và hướng dẫn ngừng thuốc (`prescriptions`)

**Duyệt triển khai ngày 2026-11-27**  
agy CLI · Gemini 4 Neon (Medium) · phiên `d5eda1c4-c935-4500-8fc3-d5b47a25c238` · [Prompt F18](F18-prescriptions.prompt.md).

- Duyệt nối đích thông báo F21 `prescription` (`reference_id: '83'`) bằng cách để `createQaPrescriptionsVerifier` kiểm tra qua F08 trước và fallback sang F07 `medicalRecords` cho phiên `83` (giữ nguyên toàn bộ fixture/test hiện có của F08).
- Duyệt cấu hình `EXPO_PUBLIC_PRESCRIPTIONS_SOURCE` kế thừa `EXPO_PUBLIC_AUTH_SOURCE` (`remote | mock | off`): `remote` gọi thật 5 endpoint `/api/v1/prescriptions*` (serialize `Long` cho ID đơn/phiên/hồ sơ, đúng path `/prescriptions/stop-instructions`, không fallback sang mock khi lỗi) và trả `unsupported` với **0 HTTP call** cho 5 endpoint `/api/v1/medicines` `[MISSING]` (cho phép nhập tay `ma_thuoc` bảo toàn số `0` đầu hoặc `ten_thuoc_bo_sung`).
- Duyệt đầy đủ quy tắc nghiệp vụ: `items` rỗng (`8001`), `ma_thuoc` XOR `ten_thuoc_bo_sung` (`8004`, bỏ hẳn khóa không dùng tránh `checkOptionalText` `400/2003`), `ma_thuoc` không tồn tại (`8005`), `PUT /prescriptions/{id}` hỗ trợ rõ cả bỏ qua `items` (giữ nguyên thuốc) và gửi full `items` (thay toàn bộ), `PUT /prescriptions/stop-instructions` với `instructions: []` xóa hết chỉ dẫn mà không mất thuốc, `muc_dich = 'Khac'` hai chiều (`8201`/`8202`/bỏ `muc_dich_khac_ghi_ro` khi khác `'Khac'`), bảng ngừng thuốc mặc định 2 dòng khi chọn `Có`.
- Duyệt phân quyền `bac_si`/`admin` ghi, `admin` có khối quản lý danh mục thuốc QA ở `mock` (chặn xóa `409` khi thuốc đang tham chiếu), `benh_nhan` chỉ đọc đơn của mình (`personId !== accountId`), chặn `dieu_duong` kể cả deep link `drmayday://prescriptions`.
- Duyệt cache AES-256-GCM slot `'prescriptions'` (5m/24h đơn & chỉ dẫn; 24h/7d danh mục QA), khóa double-submit `slow`, đối soát `offline-after` chỉ dùng `GET` (không tự phát lại đơn), dọn RAM/cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, Expo export iOS/Android cho QA (`mobile/dist/f18-qa`) và remote (`mobile/dist/f18-remote`), cập nhật đúng 1 dòng `F18 · prescriptions` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu, điểm vào và phụ thuộc

- **Feature ID:** `F18 · prescriptions` (Ưu tiên P1, phụ thuộc `F08`, tích hợp `F07`, `F03`, `F01`, `F21`).
- **Điểm vào màn hình:**
  1. **F07 `MedicalRecordsScreen` (Lịch sử phiên khám — `remote` & `mock`):** Nút `"Đơn thuốc (F18)"` trên từng dòng phiên khám.
  2. **F08 `EncountersScreen` (`mock` / QA):** Tab B bác sĩ (`"Mở đơn thuốc (F18)"`) và chi tiết lần khám bệnh nhân (`"Xem đơn thuốc (F18)"`).
  3. **F21 `notifications` (`mock` / QA):** Kích hoạt đích `'prescription'` cho thông báo `type: 'prescription'` (`reference_id: '83'`).
  4. **Deep link:** `drmayday://prescriptions?examId=<id>&recordId=<id>` (hoặc `examId` / `recordId`), kiểm guard phiên, vai trò và quyền trước khi mở.

## 2. Bảng 10 thao tác API & Mapper

| # | Mã thao tác | Method / Path | Phân loại | Nguồn & Hành vi Remote |
|---|---|---|---|---|
| 1 | `PRESCRIPTIONS_CREATE_PRESCRIPTIONS` | `POST /api/v1/prescriptions` | `[MISMATCH]` | `remote` gọi HTTP thật (`Long` cho `record_id`, `phien_kham_id`, `201/1001`); `mock` dùng `MockPrescriptionsSource`. |
| 2 | `PRESCRIPTIONS_GET_PRESCRIPTIONS` | `GET /api/v1/prescriptions` | `[MISMATCH]` | `remote` gọi HTTP thật (query `phien_kham_id`/`record_id` `Long`, `200/1000`); `mock` dùng `MockPrescriptionsSource`. |
| 3 | `PRESCRIPTIONS_UPDATE_PRESCRIPTION` | `PUT /api/v1/prescriptions/{id}` | `[MATCH]` | `remote` gọi HTTP thật (gửi `items` thay toàn bộ, bỏ qua `items` giữ nguyên thuốc); `mock` dùng `MockPrescriptionsSource`. |
| 4 | `PRESCRIPTIONS_UPSERT_STOP_MEDICATION` | `PUT /api/v1/prescriptions/stop-instructions` | `[MISMATCH]` | `remote` gọi HTTP thật (`don_thuoc_id` `Long`, `instructions: []` xóa hết chỉ dẫn mà không mất thuốc); `mock` cùng path. |
| 5 | `PRESCRIPTIONS_GET_STOP_MEDICATION` | `GET /api/v1/prescriptions/stop-instructions` | `[MISMATCH]` | `remote` gọi HTTP thật (query `don_thuoc_id` `Long`); `mock` cùng path. |
| 6–10 | `MED_CREATE` / `LIST` / `GET` / `UPDATE` / `DELETE` | `POST/GET/PUT/DELETE /api/v1/medicines[/{ma_thuoc}]` | `[MISSING]` | `mock` (QA only, `admin` CRUD, giữ số `0` đầu, `409` khi xóa thuốc đang tham chiếu). **`remote` trả `unsupported` (0 HTTP).** |

## 3. Thứ tự triển khai theo 5 giai đoạn

1. **Data/DTO & Fixture** — `mobile/src/prescriptions/{contracts,mock,remote}.ts`:
   - Đủ STT 161–179, validate trả `"Kiểm tra thuốc và mục đích ngừng."` (0 mutation), bảo toàn số `0` đầu cho `ma_thuoc`, `MockPrescriptionsSource` (seed `"001"`, `"QA01"`, `"OMZ01"`, `"CYC01"`, `"PRD01"`, `"QA99"`, phiên `81`/`82`/`83`/`84`), `RemotePrescriptionsSource` (5 API thật + 5 API `/medicines` trả `unsupported` với 0 HTTP).
2. **Repository & Cache mã hóa** — `mobile/src/prescriptions/{cache,repository}.ts`:
   - `encryptedCacheStorage('prescriptions')` (AES-256-GCM, 5m/24h đơn & chỉ dẫn, 24h/7d danh mục QA), `createQaPrescriptionsVerifier` (F08 → fallback F07 cho phiên `83` + F03) & `createRemotePrescriptionsVerifier` (F07 `history` + F03 `personId`), hàm đối soát `matchesPendingCreate`/`Update`/`Stop`.
3. **State & Vòng đời** — `mobile/src/prescriptions/state.ts`:
   - 5 trạng thái UI, SWR, phác đồ nhóm STT 161–176 ↔ `items`, nháp mã hóa cục bộ, `busyAction` chống double-submit, `generation` guard, đối soát `offline-after` chỉ bằng `GET`, `stop()` xóa sạch RAM.
4. **UI & Điều hướng** — `mobile/src/prescriptions/PrescriptionsScreen.tsx`, `auth/sessionStore.ts`, `auth/session.ts`, `nativeSession.ts`, `notifications/{destination,Screens}.ts`, `encounters/EncountersScreen.tsx`, `medical-records/MedicalRecordsScreen.tsx`, `App.tsx`, `.env.example`.
5. **Verification & Checkpoint** — `mobile/tests/prescriptions.test.mjs`, cập nhật `mobile/tests/notifications.test.mjs` cho đích `'prescription'`, chạy `npm.cmd run check`, Expo export `f18-qa` & `f18-remote`, ghi đúng 1 dòng `F18 · prescriptions` vào `CHECKPOINTS.md`.
