# Kế hoạch F13 · Chi tiết tổn thương tại phiên khám (lesion-details)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `a51e5a35-d6f5-4f77-8f24-6f1029b6e0a0`.

- Duyệt chế độ `remote` cho 4 API `wheal-characteristics` (`[MISSING]` phía BE): trả trạng thái `unsupported` rõ ràng (tuyệt đối không fallback sang mock ngầm) và cho phép nhập tay mã số `ma_dac_diem_san_phu` khi cần thao tác `MAN` trên `remote`.
- Duyệt giữ khu vực gọn quản lý danh mục đặc điểm sẩn phù (`admin`) ngay trong màn `F13` và chỉ hiển thị cho vai trò `admin` khi chạy `mock` (tương tự cách F22 giữ khu vực thiết kế mẫu tham chiếu Web Admin).
- Nguồn cấu hình `EXPO_PUBLIC_LESION_DETAILS_SOURCE=remote|mock|off` (mặc định theo `EXPO_PUBLIC_AUTH_SOURCE`); bản `remote` gọi thẳng 4 endpoint của `LesionDetailsController` và không fallback sang mock khi BE trả `403`/`500`; mapper chấp nhận `ghi_chu` thiếu/null sau `GET` cho `MAN`.
- Seed cố ý trùng `lesion_detail_id: '1'` ở cả phiên `83` (`CAP`) và `82` (`MAN`) trong mock để kiểm chứng định tuyến `PUT`/`DELETE` theo query `loai_benh_an`.
- Cache mã hóa AES-256-GCM slot `'lesion-details'` (`lesionDetailsKey` trong `sessionStore.ts`): bảng tổn thương `5m/24h` theo `(examId, subtype)`, danh mục `wheal-characteristics` `24h/7d`, nháp `24h`; dọn sạch RAM và cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, export iOS/Android vào `mobile/dist/f13-qa` và `mobile/dist/f13-remote`, ghi đúng 1 dòng `F13 · lesion-details` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F13 · lesion-details` ([lesion-details.spec.md](../spec/features/lesion-details.spec.md)), ưu tiên `P1`, phụ thuộc `F08, F11`.
- **Điểm vào:**
  1. Từ **F08 (`EncountersScreen`)**: Tab B bác sĩ/admin và chi tiết phiên bệnh nhân (chỉ đọc).
  2. Từ **F11 (`ExamFindingsScreen`)**: lối tắt **Mở bảng tổn thương (F13)** mang theo `examId` + `subtype`.
  3. Từ **Trang chủ (`App.tsx`)** và **Deep link** `drmayday://lesion-details` (`bac_si`/`admin` ghi, `benh_nhan` chỉ đọc phiên của mình, chặn `dieu_duong`).

## 2. Đối chiếu API & Mapper

| Thao tác | Method / Path (`/api/v1`…) | Phân loại | Nguồn | Lưu ý chính |
|---|---|---|---|---|
| Thêm nhiều dòng tổn thương | `POST /lesion-details` | `[MISMATCH]` | Remote + Mock | `201/1001`; `CAP` bắt buộc `vi_tri_ton_thuong`, `kich_thuoc_mm > 0`, `thoi_gian_ton_tai_gio >= 0`; `MAN` bắt buộc `ma_dac_diem_san_phu`, `gia_tri_ghi_nhan`. |
| Danh sách tổn thương phiên | `GET /lesion-details?exam_id={id}` | `[MISMATCH]` | Remote + Mock | `200/1000`, `data: []` khi rỗng; kiểm chủ sở hữu `benh_nhan` (`403/3106`). |
| Sửa dòng tổn thương | `PUT /lesion-details/{id}?loai_benh_an={CAP\|MAN}` | `[MISMATCH]` | Remote + Mock | Bắt buộc query `loai_benh_an`; `404/7010`. |
| Xóa dòng tổn thương | `DELETE /lesion-details/{id}?loai_benh_an={CAP\|MAN}` | `[MISMATCH]` | Remote + Mock | Bắt buộc query `loai_benh_an`; chấp nhận `200/1000` không `data`; `404/7010`. |
| Danh mục đặc điểm sẩn phù (4 API) | `GET/POST /wheal-characteristics`, `PUT/DELETE /wheal-characteristics/{id}` | `[MISSING]` | Mock (Remote: `unsupported`) | `ten_dac_diem` không rỗng `<= 150` ký tự; chặn `409` khi xóa đặc điểm đang tham chiếu ở dòng `MAN`. |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO & Sources** — `mobile/src/lesion-details/{contracts,remote,mock}.ts`: domain/wire DTO, validator trả `"Kiểm tra dòng tổn thương và loại bệnh án."` kèm lỗi theo từng index dòng, `RemoteLesionDetailsSource` + `MockLesionDetailsSource` (cố ý trùng `id='1'` giữa `CAP 83` và `MAN 82`).
2. **Repository & Encrypted Cache** — `mobile/src/lesion-details/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`, `mobile/src/auth/sessionStore.ts`: AES-256-GCM slot `'lesion-details'` (`5m/24h` bảng + `24h/7d` danh mục + `24h` nháp), `lesionDetailsKey`.
3. **State & Lifecycle** — `mobile/src/lesion-details/state.ts`, `mobile/src/auth/session.ts`, `mobile/src/nativeSession.ts`, `mobile/.env.example`: SWR, chống double-submit `slow`, đối soát `offline-after` bằng GET, xóa sạch RAM + cache khi logout offline, deep link `drmayday://lesion-details`.
4. **UI & Navigation** — `mobile/src/lesion-details/LesionDetailsScreen.tsx`, `mobile/src/App.tsx`, `mobile/src/encounters/EncountersScreen.tsx`, `mobile/src/exam-findings/ExamFindingsScreen.tsx`: 5 trạng thái UI, form bulk nhiều dòng, picker danh mục `MAN`, section gọn quản lý danh mục chỉ cho `admin` (mock).
5. **Verification & Checkpoint** — `mobile/tests/lesion-details.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f13-qa/`, `mobile/dist/f13-remote/`: `npm.cmd run check` pass 100%, export QA mock & remote iOS/Android đạt, cập nhật `CHECKPOINTS.md`.
