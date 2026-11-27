# Kế hoạch F08 · Phiên khám và tái khám (encounters-follow-up)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `7c2cef1e-d004-4313-bb90-faef6902c717`.

- Duyệt triển khai F08 theo cờ QA opt-in `EXPO_PUBLIC_ENCOUNTERS_QA=1` (chỉ bật khi `EXPO_PUBLIC_AUTH_SOURCE=mock`, tắt hoàn toàn trên bản `remote` vì cả 6 API đang `[MISSING]` ở backend, không fallback sang mock khi remote lỗi).
- Duyệt seed `exam_id: '81'` (cùng `'82'`, `'83'`) thuộc `record_id: '61'` (bệnh nhân `41`) trong `MockEncountersSource` và nối đích thông báo `appointment` từ F21 sang F08 (giữ `lab_result`/`prescription` chờ F17/F18 và đảm bảo không làm vỡ các test F21 hiện có).
- Duyệt hiển thị khung 4 tab bác sĩ (`A. Hành chính`, `B. Chuyên môn`, `D. Ảnh`, `C. Tái khám`) với placeholder rõ cho F09–F18/F19, và form bệnh nhân B.9/B.10 dùng `attachment_ids` mô phỏng có gắn nhãn `"Nội dung đề xuất MOI — chờ duyệt chuyên môn"`.
- Bắt buộc cắt bỏ `tom_tat_buoi_kham` và `huong_xu_tri_lan_sau` ở lớp repository/mapper dành cho `benh_nhan` trước khi lưu cache mã hóa AES-256-GCM; xóa sạch cache + nháp + RAM khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, export QA iOS/Android vào `mobile/dist/f08-qa` và ghi đúng 1 dòng `F08 · encounters-follow-up` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F08 · encounters-follow-up` ([encounters-follow-up.spec.md](../spec/features/encounters-follow-up.spec.md)), ưu tiên `P1`, phụ thuộc `F07`.
- **Điểm vào:**
  1. Từ `MedicalRecordsScreen.tsx` (F07): mở danh sách phiên của hồ sơ hoặc mở thẳng chi tiết phiên từ lịch sử `exam_id`.
  2. Từ `InboxScreen` (F21): bấm thông báo `type === 'appointment'` đã xác minh chủ sở hữu → mở phiên khám F08 tương ứng.
  3. Deep link `drmayday://encounters` (hỗ trợ `?recordId=...&examId=...`) có kiểm tra phiên và quyền (`bac_si`, `admin`, `benh_nhan` chủ hồ sơ; chặn `dieu_duong` và sau logout).

## 2. Đối chiếu API (6 thao tác `[MISSING]` → `MockEncountersSource`)

| Thao tác | Method / Path | Phân loại | Nguồn | Quy tắc chính |
|---|---|---|---|---|
| `CREATE_EXAM` | `POST /api/v1/exams` | `[MISSING]` | Mock QA | `bac_si`/`admin`; `201/1001`; `ngay_hen_tai_kham >= ngay_kham`; `sot=true => sot_nhiet_do_c > 0`; trùng `lan_kham_thu` → `409/4009`. |
| `GET_LIST_EXAMS` | `GET /api/v1/exams?record_id={id}` | `[MISSING]` | Mock QA | `200/1000`, `data: []` khi rỗng; bệnh nhân bị cắt `tom_tat_buoi_kham`. |
| `GET_EXAM_DETAILS` | `GET /api/v1/exams/{id}` | `[MISSING]` | Mock QA | `200/1000`; bệnh nhân bị cắt `tom_tat_buoi_kham` và `huong_xu_tri_lan_sau` trước khi cache; không tồn tại → `404/5008`. |
| `UPDATE_EXAM` | `PUT /api/v1/exams/{id}` | `[MISSING]` | Mock QA | `bac_si`/`admin`; tắt `sot=false` thì lược `sot_nhiet_do_c` khỏi payload; `200/1000`. |
| `GET_PATIENT_FOLLOW_UP` | `GET /api/v1/exams/{id}/patient-follow-up` | `[MISSING]` | Mock QA | Bệnh nhân chủ hồ sơ / bác sĩ / admin đọc B.9/B.10. |
| `PUT_PATIENT_FOLLOW_UP` | `PUT /api/v1/exams/{id}/patient-follow-up` | `[MISSING]` | Mock QA | Chỉ `benh_nhan` chủ hồ sơ được ghi (`bac_si` gọi → `403/3106`); dùng đều → `ly_do: []`, không tác dụng phụ → `tac_dung_phu: null`. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO & Mock** — `mobile/src/encounters/{contracts,mock}.ts`: domain types, RBAC guards, validator ngày hẹn & nhiệt độ, `MockEncountersSource` đủ 6 thao tác + kịch bản lỗi/slow/conflict/offline.
2. **Repository & Encrypted Cache** — `mobile/src/encounters/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/sessionStore.ts`: sanitizer bắt buộc cho `benh_nhan` trước cache; AES-256-GCM slot `'encounters'` (TTL 5 phút / tối đa 24 giờ) cho lists, details, followUps và nháp 4 tab / B.9-B.10.
3. **State & Lifecycle** — `mobile/src/encounters/state.ts`, `mobile/src/auth/session.ts`, `mobile/src/nativeSession.ts`: SWR, autosave nháp, chống double-submit, đối soát `offline-after`, generation guard, xóa sạch RAM + cache khi logout offline, deep link `drmayday://encounters`.
4. **UI & Navigation** — `mobile/src/encounters/EncountersScreen.tsx`, `mobile/src/App.tsx`, `mobile/src/medical-records/MedicalRecordsScreen.tsx`, `mobile/src/notifications/{destination,Screens}.ts(x)`: 4 tab bác sĩ, luồng B.9/B.10 bệnh nhân có nhãn `MOI`, nối F07 → F08 và F21 (`appointment`) → F08.
5. **Verification & Checkpoint** — `mobile/tests/encounters.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f08-qa/`: `npm.cmd run check` pass 100%, export QA iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
