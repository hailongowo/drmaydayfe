# Kế hoạch F22 · Biểu mẫu động (dynamic-forms)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `b3dc0bc5-5204-43e8-8f6c-3a046b8fe760`.

- Duyệt triển khai F22 ở chế độ QA opt-in `EXPO_PUBLIC_DYNAMIC_FORMS_QA=1` + `EXPO_PUBLIC_DYNAMIC_FORMS_MOCK_SCENARIO` (chỉ bật khi `EXPO_PUBLIC_AUTH_SOURCE=mock`, tắt hoàn toàn trên bản `remote` vì cả 13/13 API đang `[MISSING]` ở backend).
- Duyệt đặt khu vực gọn `Thiết kế mẫu · QA (tham chiếu Web Admin)` chỉ hiển thị cho `admin` trong chế độ QA mock (không xuất hiện trên build `remote`) để kiểm chứng CRUD mẫu/phần/câu hỏi, phát hiện vòng lặp điều kiện, chặn xóa mẫu đang được hồ sơ sử dụng và nâng phiên bản `v1 → v2`.
- Giữ thuần condition & graph engine (`evaluateQuestionVisibility`, `pruneHiddenAnswers`, `validateTemplateGraph`, `reconcileDraftWithTemplate`) để tái sử dụng cho F05 ở lượt kế tiếp.
- Dùng cache mã hóa AES-256-GCM slot riêng `'dynamic-forms'` với TTL đúng spec (mẫu 24 giờ / giữ 7 ngày theo `(templateId, version)`; câu trả lời & nháp 5 phút / giữ 24 giờ), dọn sạch RAM và cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, export bundle QA iOS/Android vào `mobile/dist/f22-qa` và ghi đúng 1 dòng `F22 · dynamic-forms` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F22 · dynamic-forms` ([dynamic-forms.spec.md](../spec/features/dynamic-forms.spec.md)), ưu tiên `P1`, phụ thuộc `F01, F07` (mở khóa `F05`).
- **Điểm vào:**
  1. Trang chủ (`App.tsx`): nút **Biểu mẫu động · QA** cho `benh_nhan`, `bac_si`, `admin` (ẩn và chặn với `dieu_duong`/vai trò lạ).
  2. Handoff từ F07 (`MedicalRecordsScreen.tsx`): nút **Biểu mẫu hồ sơ · QA** từ chi tiết hồ sơ và kết quả phân loại mẫu.
  3. Deep link `drmayday://dynamic-forms` (kiểm phiên và quyền).

## 2. Đối chiếu API (13 thao tác `[MISSING]` → `MockDynamicFormsSource`)

| Nhóm | Endpoints (`/api/v1`) | Quy tắc chính |
|---|---|---|
| Câu trả lời hồ sơ (2) | `GET/PUT /medical-records/{id}/answers` | Kiểm chủ sở hữu và `filled_by` (`patient`/`doctor`/`patdoc`), chặn bệnh nhân sửa phần `doctor` hoặc hồ sơ `completed`; loại toàn bộ câu con đang ẩn trước khi gửi. |
| Mẫu biểu mẫu (5) | `POST /templates`, `GET /templates/all?is_active=`, `GET/PUT/DELETE /templates/{id}` | `admin` CRUD; chặn trùng `code_template`; nâng `version` giữ snapshot `v1` cho lịch sử cũ; chặn xóa mẫu đã gắn hồ sơ (`409`). |
| Phần & Câu hỏi (6) | `POST /templates/{id}/sections`, `PUT/DELETE /templates/sections/{id}`, `POST /templates/sections/{id}/questions`, `PUT/DELETE /templates/questions/{id}` | Kiểm `order` dương, `parent_question_id` tồn tại, DFS chặn vòng lặp (`"Kiểm tra câu cha và thứ tự phần."`), chặn xóa câu cha / phần đã có câu trả lời. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO, Condition Engine & Mock** — `mobile/src/dynamic-forms/{contracts,mock}.ts`: domain types, RBAC `filled_by`, condition/graph/migration engine thuần, `MockDynamicFormsSource` đủ 13 thao tác + kịch bản lỗi/slow/offline.
2. **Repository & Encrypted Cache** — `mobile/src/dynamic-forms/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/sessionStore.ts`: parse/validate chặt, AES-256-GCM slot `'dynamic-forms'` (templates 24h/7d theo `(id, version)`, answers & drafts 5m/24h).
3. **State & Session Lifecycle** — `mobile/src/dynamic-forms/state.ts`, `mobile/src/auth/session.ts`, `mobile/src/nativeSession.ts`, `mobile/.env.example`: SWR, autosave nháp, đối chiếu `v1 → v2`, chống double-submit, đối soát `offline-after`, generation guard, xóa sạch RAM + cache khi logout offline, deep link `drmayday://dynamic-forms`.
4. **UI & Navigation** — `mobile/src/dynamic-forms/DynamicFormsScreen.tsx`, `mobile/src/App.tsx`, `mobile/src/medical-records/MedicalRecordsScreen.tsx`: 5 trạng thái UI, điền biểu mẫu động theo `filled_by`, banner đối chiếu `v1 → v2`, panel `Thiết kế mẫu · QA` cho `admin`, handoff từ F07.
5. **Verification & Checkpoint** — `mobile/tests/dynamic-forms.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f22-qa/`: `npm.cmd run check` pass 100%, export QA iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
