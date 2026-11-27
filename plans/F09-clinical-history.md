# Kế hoạch F09 · Bệnh sử (clinical-history)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `52f5c94a-6de7-4f2c-92ab-4019030dac16`.

- Duyệt cơ chế nguồn giống F07 (`EXPO_PUBLIC_CLINICAL_HISTORY_SOURCE` mặc định theo `EXPO_PUBLIC_AUTH_SOURCE`, hỗ trợ override `remote|mock|off`): bản `remote` gọi thật `GET /medical-records/{id}`, `PUT /medical-records/{record_id}/self-history`, `PUT /medical-records/{id}` và hiển thị rõ trạng thái chưa có API backend cho 3 nhóm `[MISSING]` (tuyệt đối không fallback sang mock khi remote lỗi); bản `mock` chạy đủ 4 nhóm + bảng thuốc.
- Duyệt lưu bảng thuốc đã dùng trước khám (STT 113 `dieu_tri_truoc_do`) trong payload mở rộng của mock QA (gắn nhãn chờ BE bổ sung vào DTO `previous-episodes`) và không gửi khóa lạ lên endpoint remote thật.
- Bảo toàn tri-state `CO / KHONG / KHONG_RO` (không gộp `KHONG_RO` với `false`), tự xóa `*_ghi_ro` khi tắt cờ cha, tách chặt subtype `CAP` (nhiễm trùng) vs `MAN` (đợt trước, `409/4008`), cache AES-256-GCM slot `'clinical-history'` tách theo từng `(recordId, group)` và dọn sạch RAM/cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, export iOS/Android cho QA mock (`mobile/dist/f09-qa`) và remote (`mobile/dist/f09-remote`), ghi đúng 1 dòng `F09 · clinical-history` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F09 · clinical-history` ([clinical-history.spec.md](../spec/features/clinical-history.spec.md)), ưu tiên `P1`, phụ thuộc `F07`.
- **Điểm vào:**
  1. Từ **F07 (`MedicalRecordsScreen`)**: nút **Bệnh sử** tại chi tiết hồ sơ.
  2. Từ **F08 (`EncountersScreen` · Tab B)**: nút **Mở bệnh sử (F09)**.
  3. Từ **Trang chủ (`App.tsx`)** và **Deep link** `drmayday://clinical-history` (`bac_si`/`admin` ghi, `benh_nhan` chỉ đọc hồ sơ của mình, chặn `dieu_duong`).

## 2. Đối chiếu API & Mapper

| Thao tác | Method / Path | Phân loại | Nguồn | Lưu ý chính |
|---|---|---|---|---|
| Đọc bệnh sử hồ sơ | `GET /api/v1/medical-records/{id}` | `[MISMATCH]` | Remote + Mock | Tách `record`, `self_history`, `allergy_context`, `previous_episodes`, `infection_status`. |
| Lưu tiền sử bản thân | `PUT /api/v1/medical-records/{record_id}/self-history` | `[MISMATCH]` | Remote + Mock | `record_id` trên path; 23 trường full-replace; `CO/KHONG/KHONG_RO`; bỏ `*_ghi_ro` khi false; chấp nhận `201/1001` & `200/1000`. |
| Lưu tiền sử gia đình | `PUT /api/v1/medical-records/{id}` | `[MATCH]` | Remote + Mock | `tien_su_gia_dinh` (`Co`/`Khong`/`Khong ro`), `tien_su_gia_dinh_ghi_ro`, `da_dieu_tri_truoc_kham`. |
| Hoàn cảnh dị ứng | `PUT /api/v1/allergy-context` | `[MISSING]` | Mock (Remote: `unsupported`) | 4 nhóm dị ứng; `*_thoi_gian >= 0`; xóa mô tả khi tắt cờ cha. |
| Đợt bệnh trước (MAN) | `PUT /api/v1/previous-episodes` | `[MISSING]` | Mock (Remote: `unsupported`) | Chặn `CAP` (`409/4008`); số đợt/tuổi/nhập viện `>= 0`; hỗ trợ bảng thuốc lặp STT 113 ở QA mock. |
| Nhiễm trùng (CAP) | `PUT /api/v1/infection-status` | `[MISSING]` | Mock (Remote: `unsupported`) | Chặn `MAN` (`409/4008`); 4 nhóm cơ quan; `*_thoi_gian >= 0`, `*_khoang_cach >= 0`. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO & Sources** — `mobile/src/clinical-history/{contracts,remote,mock}.ts`: 5 nhóm domain/DTO, tri-state, validator/sanitizer thuần (`"Bổ sung mô tả hoặc sửa số đợt."`), remote 3 endpoint thật + `unsupported` cho 3 nhóm `[MISSING]`, mock seed cả `#61 (MAN)` và `#63 (CAP)`.
2. **Repository & Encrypted Cache** — `mobile/src/clinical-history/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/sessionStore.ts`: cache AES-256-GCM slot `'clinical-history'` tách theo `(recordId, group)` (5m/24h), cập nhật nhóm này không ghi đè nhóm khác.
3. **State & Lifecycle** — `mobile/src/clinical-history/state.ts`, `mobile/src/auth/session.ts`, `mobile/src/nativeSession.ts`: SWR, chống double-submit `slow`, đối soát `offline-after` bằng GET, generation guard, xóa sạch RAM + cache khi logout offline, deep link `drmayday://clinical-history`.
4. **UI & Navigation** — `mobile/src/clinical-history/ClinicalHistoryScreen.tsx`, `mobile/src/App.tsx`, `mobile/src/medical-records/MedicalRecordsScreen.tsx`, `mobile/src/encounters/EncountersScreen.tsx`: 5 bước luồng bệnh sử, bảng thuốc lặp STT 113 (+ Thêm dòng), 3 nút `Có / Không / Không rõ`, 5 trạng thái UI, chỉ đọc cho `benh_nhan`.
5. **Verification & Checkpoint** — `mobile/tests/clinical-history.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f09-qa/`, `mobile/dist/f09-remote/`: `npm.cmd run check` pass 100%, export QA mock & remote iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
