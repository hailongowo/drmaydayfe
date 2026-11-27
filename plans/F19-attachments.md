# Kế hoạch F19 · Kho ảnh và đính kèm câu trả lời (`attachments`)

**Duyệt triển khai ngày 2026-11-27**  
agy CLI · Gemini 4 Neon (Medium) · phiên `ec75f38b-926b-4610-a1ee-0adc95dd3f07` · [Prompt F19](F19-attachments.prompt.md).

- Duyệt **giữ nguyên `mobile/package.json`** (không cài thêm `expo-image-picker` trong lượt này để tránh rủi ro phụ thuộc/lockfile với Expo SDK 56); triển khai `TempMediaStore` dùng `expo-file-system` (lưu ảnh tạm trong app-private storage, xóa sau xác nhận và khi logout offline) cùng interface `MediaPickerPort` (dùng bộ chọn ảnh QA/file-system nội bộ, sẵn sàng cắm `expo-image-picker` khi đóng gói bản cài thật) và ghi rõ mục cài đặt/kiểm thử quyền camera & thư viện vào phần chờ iPhone/Android thật.
- Duyệt giữ tương thích hành vi mô phỏng cũ trong F08 (B.10), F05 và F22 để không phá test hồi quy hiện có, đồng thời bổ sung nút mở kho ảnh F19 thật tại F07, F08 (Tab D & B.10), F11 (STT 31/41), F05, F22, Trang chủ và deep link `drmayday://attachments`.
- Duyệt chế độ **QA opt-in** (`EXPO_PUBLIC_AUTH_SOURCE=mock`, F07 `mock`, `EXPO_PUBLIC_ATTACHMENTS_QA=1`): bản `remote` tắt F19 và trả `unsupported` với **0 HTTP call**, không fallback sang mock.
- Duyệt tách biệt trục góc chụp nghiên cứu F19 (`toan_canh | trung_canh | can_canh`) với trục thời gian F20 (`start | peak | normal`); chặn lô > 10 ảnh trả `"Chọn tệp hợp lệ và đúng bệnh án."` (0 mutation); phục hồi từng tệp lỗi (3 ảnh có 1 lỗi / mất mạng sau tệp 2 giữ nguyên `attachment_id` các ảnh đã xong); gỡ liên kết `DELETE /answer-images/{id}` không xóa tệp gốc; `DELETE /attachments/{id}` chặn `409/6007` khi đang bị tham chiếu; phân quyền `benh_nhan` (`personId !== accountId`), `bac_si` phân công, `admin`, chặn hoàn toàn `dieu_duong`.
- Chạy `npm.cmd run check` đạt 100%, Expo export iOS/Android cho QA (`mobile/dist/f19-qa`) và remote (`mobile/dist/f19-remote`), cập nhật đúng 1 dòng `F19 · attachments` (`Chờ kiểm thử`) vào `CHECKPOINTS.md` (không chèn dòng trống).

---

## 1. Mục tiêu, điểm vào & phụ thuộc

- **Feature ID:** `F19 · attachments` (Ưu tiên P1, phụ thuộc `F07`, tích hợp `F05`, `F08`, `F11`, `F22`).
- **Điểm vào màn hình:** F07 Chi tiết hồ sơ, F08 Tab D (Bác sĩ) & B.10 (Bệnh nhân), F11 (lối tắt giữ nguyên 2 cờ boolean STT 31/41), F05 (`photo_upload`), F22 (`showImageHint`), Trang chủ và deep link `drmayday://attachments` (chặn `dieu_duong`).
- **Đối chiếu Backend:** 0/6 endpoint có controller trong `backend/`; bảng `tepdinhkem` và `anhchuptonthuong` (`ON DELETE RESTRICT`) đã có trong SQL, chưa có bảng `answer_images`, `ErrorCode.java` chưa khai báo `6001`/`6003`/`6005`/`6007`.

## 2. Bảng 6 thao tác API (`[MISSING]`)

| # | Mã thao tác | Method / Path | Nguồn | Quy tắc chính |
|---|---|---|---|---|
| 1 | `MEDIA_CREATE_ATTACHMENT` | `POST /api/v1/attachments` | Mock QA (`remote` → `unsupported`, 0 HTTP) | `multipart/form-data`: `file`, `record_id`, `phan_loai_muc_dich?`, `mo_ta_tep?` → `201/1001`. Lỗi `2001`, `6001`, `6003` (413), `3106`, `4001`. |
| 2 | `MEDIA_GET_ATTACHMENTS` | `GET /api/v1/attachments?record_id=...` | Mock QA (`remote` → `unsupported`, 0 HTTP) | Không gửi `account_id`/`user_id` (chủ từ JWT). `200/1000`, `[]` khi rỗng. |
| 3 | `MEDIA_DELETE_ATTACHMENT` | `DELETE /api/v1/attachments/{id}` | Mock QA (`remote` → `unsupported`, 0 HTTP) | Xóa tệp gốc; chặn **`409/6007`** nếu đang bị tham chiếu bởi ảnh tổn thương hoặc câu trả lời. |
| 4 | `ANSIMG_CREATE` | `POST /api/v1/answer-images` | Mock QA (`remote` → `unsupported`, 0 HTTP) | `{ answer_id, attachment_id, option_value }` → `201/1001`. |
| 5 | `ANSIMG_LIST` | `GET /api/v1/answer-images/{answer_id}` | Mock QA (`remote` → `unsupported`, 0 HTTP) | Trả mảng liên kết theo `answer_id` (`[]` khi rỗng). |
| 6 | `ANSIMG_DELETE` | `DELETE /api/v1/answer-images/{id}` | Mock QA (`remote` → `unsupported`, 0 HTTP) | Chỉ gỡ liên kết khỏi câu trả lời, **không xóa tệp gốc**. |

## 3. Thứ tự triển khai theo 5 giai đoạn

1. **Data/DTO & Fixture** — `mobile/src/attachments/{contracts,fixtures,mock,remote}.ts`:
   - `MAX_BATCH_FILES = 10`, thông báo `"Chọn tệp hợp lệ và đúng bệnh án."`, `ResearchAngle = 'toan_canh' | 'trung_canh' | 'can_canh'`, `MockAttachmentsSource` (đủ kịch bản `happy`, `slow`, `empty`, `partial-fail`, `offline-after-2`, `6001`/`6003`/`6005`/`6007`/`3106`/`4001`/`401`/`500`/`malformed`/`offline-before`/`offline-after`), `unsupportedAttachmentsSource` (0 HTTP).
2. **Repository, Cache mã hóa & Ảnh tạm** — `mobile/src/attachments/{repository,cache,tempStorage}.ts`, `profile/nativeCache.ts`, `auth/{sessionStore,session}.ts`, `nativeSession.ts`:
   - `encryptedCacheStorage('attachments')` (AES-256-GCM, 5m/24h), `TempMediaStore` (`NativeTempMediaStore` dùng `expo-file-system` + `MemoryTempMediaStore` cho test), xóa ảnh tạm sau xác nhận và xóa sạch cả cache + thư mục ảnh tạm khi logout offline.
3. **State & Logic** — `mobile/src/attachments/state.ts`:
   - 5 trạng thái UI, tải lô từng tệp giữ `attachmentId` các ảnh đã xong khi có tệp lỗi / mất mạng sau tệp 2, khóa double-submit `slow`, generation guard, đối soát `offline-after` bằng `GET`, `stop()` xóa RAM.
4. **UI & Navigation** — `mobile/src/attachments/AttachmentsScreen.tsx`, `App.tsx`, `MedicalRecordsScreen.tsx`, `EncountersScreen.tsx`, `ExamFindingsScreen.tsx`, `PatientIntakeScreen.tsx`, `DynamicFormsScreen.tsx`, `.env.example`.
5. **Verification & Checkpoint** — `mobile/tests/attachments.test.mjs`, `npm.cmd run check`, Expo export `f19-qa` & `f19-remote`, cập nhật đúng 1 dòng `F19 · attachments` vào `CHECKPOINTS.md`.
