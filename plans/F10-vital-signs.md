# Kế hoạch F10 · Sinh hiệu (vital-signs)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `7861142f-621f-41d6-b040-867ee7bdbd62`.

- Duyệt cấu hình nguồn `EXPO_PUBLIC_VITAL_SIGNS_SOURCE` giống F07/F09 (mặc định theo `EXPO_PUBLIC_AUTH_SOURCE`, hỗ trợ override `remote|mock|off`): bản `remote` gọi thẳng `VitalSignsController` (`POST/GET /api/v1/vital-signs`) và tuyệt đối không fallback sang mock khi BE trả `403` do lệch role `DOCTOR`/`PATIENT`; bản `mock` chạy theo quyền nghiệp vụ tiếng Việt `bac_si`, `admin`, `benh_nhan`.
- Duyệt hiển thị `sot` / `sot_nhiet_do_c` (STT 130–131) ở chế độ chỉ đọc (read-only) theo ngữ cảnh truyền từ F08 Tab B, tránh nhập trùng giữa F08 và F10.
- Validate biên giá trị chặt (`SpO₂` trong `[0, 100]`, mạch/HA/nhịp thở nguyên `> 0`, `HA tâm trương < HA tâm thu`, `co_bat_thuong_co_quan=true` bắt buộc có `ghi_ro`, tắt cờ thì xóa khỏi payload; không hiển thị `0` thay cho chỉ số bỏ trống; lỗi trả `"Kiểm tra giá trị và đơn vị của lần đo."` với 0 mutation).
- Cache mã hóa AES-256-GCM slot `'vital-signs'` tách theo `examId` (5m/24h), chống double-submit `slow`, đối soát `offline-after` bằng `GET`, dọn sạch RAM và cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, export iOS/Android cho QA mock (`mobile/dist/f10-qa`) và remote (`mobile/dist/f10-remote`), ghi đúng 1 dòng `F10 · vital-signs` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F10 · vital-signs` ([vital-signs.spec.md](../spec/features/vital-signs.spec.md)), ưu tiên `P1`, phụ thuộc `F08`.
- **Điểm vào:**
  1. Từ **F08 (`EncountersScreen` · Tab B & chi tiết bệnh nhân)**: nút **Mở sinh hiệu (F10)** truyền `examId`, nhãn và ngữ cảnh `sot`/`sotNhietDoC` (read-only).
  2. Từ **Trang chủ (`App.tsx`)** và **Deep link** `drmayday://vital-signs` (`bac_si`/`admin` ghi, `benh_nhan` chỉ đọc phiên của mình, chặn `dieu_duong`).

## 2. Đối chiếu API & Mapper

| Thao tác | Method / Path | Phân loại | Nguồn | Lưu ý chính |
|---|---|---|---|---|
| Thêm lần đo sinh hiệu | `POST /api/v1/vital-signs` | `[MISMATCH]` (lệch guard BE `DOCTOR` vs `bac_si`) | Remote + Mock | `201/1001`; chỉ gửi trường đã nhập; bỏ `bat_thuong_co_quan_ghi_ro` khi cờ `false`; chuẩn hóa ID về string. |
| Danh sách sinh hiệu | `GET /api/v1/vital-signs?exam_id={exam_id}` | `[MISMATCH]` (lệch guard BE `PATIENT`/`DOCTOR`) | Remote + Mock | `200/1000`, `data: []` khi rỗng; sắp theo `thoi_diem_do` tăng dần; kiểm chủ sở hữu cho `benh_nhan` (`403/3106`); thiếu phiên → `404/5008`. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO & Sources** — `mobile/src/vital-signs/{contracts,remote,mock}.ts`: domain types, `buildAddVitalSignsBody`, `RemoteVitalSignsSource` (không fallback mock), `MockVitalSignsSource` đồng bộ `exam_id` (`81`, `82`, `83`, `84`).
2. **Repository & Encrypted Cache** — `mobile/src/vital-signs/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/sessionStore.ts`: map lỗi đầy đủ, AES-256-GCM slot `'vital-signs'` tách theo `examId` (5m/24h).
3. **State & Lifecycle** — `mobile/src/vital-signs/state.ts`, `mobile/src/auth/session.ts`, `mobile/src/nativeSession.ts`, `mobile/.env.example`: SWR, chống double-submit `slow`, đối soát `offline-after`, generation guard, xóa sạch RAM + cache khi logout offline, deep link `drmayday://vital-signs`.
4. **UI & Navigation** — `mobile/src/vital-signs/VitalSignsScreen.tsx`, `mobile/src/encounters/EncountersScreen.tsx`, `mobile/src/App.tsx`: 5 trạng thái UI, thẻ ngữ cảnh sốt/nhiệt độ read-only từ F08, form thêm chỉ cho `bac_si`/`admin`.
5. **Verification & Checkpoint** — `mobile/tests/vital-signs.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f10-qa/`, `mobile/dist/f10-remote/`: `npm.cmd run check` pass 100%, export QA mock & remote iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
