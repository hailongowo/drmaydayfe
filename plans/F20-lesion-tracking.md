# Kế hoạch F20 · Nhật ký đợt tổn thương (`lesion-tracking`)

**Duyệt triển khai ngày 2026-11-27**  
agy CLI · Gemini 4 Neon (Medium) · phiên `6e59f8b8-b2be-48bb-a5a7-6f9372608312` · [Prompt F20](F20-lesion-tracking.prompt.md).

- Duyệt điều kiện bật **QA opt-in**: đồng thời có `EXPO_PUBLIC_AUTH_SOURCE=mock`, F07 `mock`, `EXPO_PUBLIC_ATTACHMENTS_QA=1` và `EXPO_PUBLIC_LESION_TRACKING_QA=1`; bản `remote` tắt hoàn toàn và trả `unsupported` với **0 HTTP call**, không fallback sang mock.
- Duyệt phân quyền theo Excel dòng 101–113: `benh_nhan` (chủ sở hữu, `personId !== accountId`, không gửi `patient_id` trên `GET /lesion-episodes`) có toàn quyền CRUD đợt/vị trí/ảnh của chính mình; `bac_si` (theo hồ sơ được phân công) và `admin` chỉ đọc/so sánh; chặn hoàn toàn `dieu_duong` kể cả deep link `drmayday://lesion-tracking`.
- Duyệt liên kết `MockLesionTrackingSource` tra cứu trực tiếp `MockAttachmentsSource` (qua helper đọc `getStoredAttachment(id)`) để ảnh tải từ F19 dùng được ngay trong F20 (`404/6005` nếu không có), đồng thời giữ nguyên vòng đời tệp gốc bên F19 khi xóa bản ghi ảnh tổn thương ở F20.
- Duyệt đầy đủ quy tắc nghiệp vụ: validate trả `"Chọn đợt hoặc vị trí và kiểm tra điểm."` (0 mutation), chặn xóa đợt/vị trí còn con (`409/7009`), không bỏ liên kết ảnh khi AI trả `pending`/`processing`/`null`/lỗi, so sánh 3 mốc `start`/`peak`/`normal` sắp theo `thoi_diem_chup` tách biệt hoàn toàn với trục góc chụp F19, cache AES-256-GCM slot `'lesion-tracking'` (5m/24h), chống double-submit `slow`, đối soát `offline-after` bằng `GET`, dọn sạch RAM và cache khi logout offline.
- Chạy `npm.cmd run check` đạt 100%, Expo export iOS/Android cho QA (`mobile/dist/f20-qa`) và remote (`mobile/dist/f20-remote`), cập nhật đúng 1 dòng `F20 · lesion-tracking` (`Chờ kiểm thử`) vào `CHECKPOINTS.md` (không chèn dòng trống).

---

## 1. Mục tiêu, điểm vào & đối chiếu Backend

- **Feature ID:** `F20 · lesion-tracking` (Ưu tiên P1, phụ thuộc `F07`, `F19`, tích hợp `F08 Tab D`).
- **Điểm vào màn hình:** F07 Chi tiết hồ sơ `MAN`, F08 Tab D (`Ảnh theo dõi`), F19 `AttachmentsScreen` (chuyển nhanh `attachment_id`), Trang chủ và deep link `drmayday://lesion-tracking` (chặn `dieu_duong`).
- **Đối chiếu Backend:** 0/14 thao tác có controller; các bảng SQL & Entity `dottonthuongda`/`vitritonthuong`/`anhchuptonthuong` đã có nhưng `ErrorCode.java` chưa khai báo `6005`, `7001`–`7009`, chưa có trạng thái AI riêng, và `init.sql` dùng `'Khac'` không dấu trong khi spec dùng `'Khác'` (FE QA dùng `'Khác'` và chấp nhận parse cả `'Khac'`).

## 2. Bảng 14 thao tác API (`[MISSING]`)

- **Đợt tổn thương (5):** `POST/GET /api/v1/lesion-episodes`, `GET/PUT/DELETE /api/v1/lesion-episodes/{id}` — tên bắt buộc (`7004`), `Khác` bắt buộc `hoan_canh_xuat_hien_khac`, `ho_so_man_id` phải là `MAN` (`2003` nếu `CAP`), chặn xóa còn vị trí/ảnh (`409/7009`).
- **Vị trí tổn thương (4):** `POST/GET /api/v1/lesion-locations`, `PUT/DELETE /api/v1/lesion-locations/{id}` — bắt buộc `episode_id` & `vi_tri_co_the` (`7005`), chặn xóa còn ảnh con (`409/7009`).
- **Ảnh tổn thương & AI (5):** `POST/GET /api/v1/lesion-photos`, `PUT/DELETE /api/v1/lesion-photos/{id}`, `GET /api/v1/lesion-photos/{id}/analysis` — bắt buộc `attachment_id` (`6005`), `thoi_diem_chup`, ≥ 1 trong `episode_id`/`location_id` (`7008`), `moc_tien_trien` trong `start|peak|normal` (`7006`), NRS `0–10` (`7007`), `so_luong_not_san >= 0`; xóa bản ghi ảnh giữ nguyên tệp gốc F19; AI `pending`/`processing`/`null`/lỗi không bỏ liên kết ảnh.

## 3. Thứ tự triển khai theo 5 giai đoạn

1. **Data/DTO & Fixture** — `mobile/src/lesion-tracking/{contracts,fixtures,mock,remote}.ts`, `mobile/src/attachments/mock.ts` (`getStoredAttachment`):
   - Seed đợt `#21` (`1041`, `ho_so_man_id: '63'`, vị trí `#31` có sẵn `start` `#1` & `peak` `#2`, sẵn thêm `normal` bằng `93`), đợt `#22` trống con (xóa được), đợt `#23` của `1045` (IDOR `403/3106`); AI `#1` `completed`, `#2` `pending`. `unsupportedLesionTrackingSource` (0 HTTP).
2. **Repository & Cache mã hóa** — `mobile/src/lesion-tracking/{repository,cache}.ts`, `profile/nativeCache.ts`, `auth/{sessionStore,session}.ts`, `nativeSession.ts`:
   - `encryptedCacheStorage('lesion-tracking')` (AES-256-GCM, 5m/24h), `createQaLesionTrackingVerifier` (`personId !== accountId`, kiểm `MAN` & phân công bác sĩ), nối cleanup khi logout offline.
3. **State & Logic** — `mobile/src/lesion-tracking/state.ts`:
   - 5 trạng thái UI, Đợt → Vị trí → Ảnh → So sánh 3 mốc → AI Analysis, khóa double-submit `slow`, generation guard, đối soát `offline-after` bằng `GET`, bảo toàn ảnh khi AI chưa xong, `stop()` xóa RAM.
4. **UI & Navigation** — `mobile/src/lesion-tracking/LesionTrackingScreen.tsx`, `App.tsx`, `MedicalRecordsScreen.tsx`, `EncountersScreen.tsx` (Tab D), `AttachmentsScreen.tsx`, `.env.example`.
5. **Verification & Checkpoint** — `mobile/tests/lesion-tracking.test.mjs`, `npm.cmd run check`, Expo export `f20-qa` & `f20-remote`, cập nhật đúng 1 dòng `F20 · lesion-tracking` vào `CHECKPOINTS.md`.
