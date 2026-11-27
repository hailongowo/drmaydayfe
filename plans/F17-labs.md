# Kế hoạch F17 · Cận lâm sàng (`labs`)

**Duyệt triển khai ngày 2026-11-27**  
agy CLI · Gemini 4 Neon (Medium) · phiên `db167ab1-7051-43dc-9513-895771a03dfc` · [Prompt F17](F17-labs.prompt.md).

- Duyệt điểm vào `remote` qua **F07 Lịch sử phiên khám** (`GET /api/v1/medical-records/by-patient/{patient_id}/history`) gọi thật `GET`/`PUT /api/v1/lab-results`, còn `POST /api/v1/lab-requests` tắt trên `remote` (`unsupported`, 0 HTTP) và bật ở QA mock; không bao giờ fallback sang mock khi remote lỗi.
- Duyệt phân quyền: `POST /api/v1/lab-requests` (QA mock) chỉ cho **bác sĩ được phân công (`bac_si`)** theo `7.pdf lab01`; `PUT /api/v1/lab-results` cho `bac_si` và `admin` khớp `LabResultController`; `benh_nhan` chỉ đọc phiên thuộc chủ hồ sơ; chặn `dieu_duong` trên mọi điểm vào kể cả deep link `drmayday://labs`.
- Duyệt bảo toàn dữ liệu HIS khi PUT: do `LabResultServiceImpl.upsertLabResults` ghi đè toàn bộ cột về `null` nếu thiếu field, adapter tự động echo lại các trường HIS đã xác nhận (STT 143–155) trong khi giữ chỉ đọc trên UI; cho phép nhập trường `CAP` (`lym`, `neu`, `plt`, `tryptase_cap`, `tryptase_nen`) và giữ `nlr`/`plr` chỉ đọc không gửi lên; phân biệt rỗng với `0`; tự xóa và bỏ `asst_duong_kinh_mm` khỏi wire khi ASST ≠ `'Duong tinh'`.
- Duyệt giữ `personId` từ F03 cho bệnh nhân (`accountId !== personId`), không đánh tráo sang `accountId`; ghi nhận lệch guard BE vào phần chờ backend.
- Chạy `npm.cmd run check` đạt 100%, export iOS/Android cho QA (`mobile/dist/f17-qa`) và remote (`mobile/dist/f17-remote`), cập nhật đúng 1 dòng `F17 · labs` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu, điểm vào và phạm vi

- **Feature ID:** `F17 · labs` (Ưu tiên P1, phụ thuộc `F08`).
- **Mục tiêu:** Cung cấp luồng hoàn chỉnh **Phiên → chỉ định nhiều hạng mục (QA mock) → nhập/cập nhật kết quả theo phiên `CAP`/`MAN` → xem kết quả đã xác nhận** cho bác sĩ/admin và chế độ **chỉ đọc kết quả** cho bệnh nhân, giữ nguyên các trường HIS và giá trị tính sẵn (`nlr`, `plr`) ở trạng thái chỉ đọc, giữ đúng đơn vị, phân biệt rỗng với `0`, bảo vệ cache mã hóa AES-256-GCM và đối soát mất phản hồi.
- **Điểm vào màn hình:**
  1. **F07 `MedicalRecordsScreen` (Lịch sử phiên khám — `remote` & `mock`):** Nút `"Cận lâm sàng (F17)"` trên từng dòng phiên khám trong `GET /api/v1/medical-records/by-patient/{patient_id}/history`.
  2. **F08 `EncountersScreen` (QA mock):** Tab B bác sĩ (`"Mở xét nghiệm (F17)"`) và chi tiết lần khám bệnh nhân (`"Xem kết quả xét nghiệm (F17)"`).
  3. **F21 `notifications` (QA mock):** Thông báo `type: 'lab_result'` (`reference_id: '82'`) chuyển từ `'unavailable'` sang `'lab-result'` và mở màn F17 sau khi xác minh chủ sở hữu.
  4. **Deep link:** `drmayday://labs?examId=<id>&recordId=<id>` (và `drmayday://labs?examId=<id>`), kiểm guard phiên, vai trò và quyền tài nguyên trước khi dựng UI hay đọc cache.

## 2. Xác minh hợp đồng thật từ Backend

- **ID phiên vs ID hồ sơ & kiểu `Long`:** `UpsertLabResultsRequest` yêu cầu `record_id: Long` và `phien_kham_id: Long` (số nguyên JSON); `GET /api/v1/lab-results` bind query `phien_kham_id: Long`. Domain FE giữ ID dạng `string`, kiểm `Number.isSafeInteger` khi serialize.
- **Phân nhóm `CAP`/`MAN` & mã `8103`:** Request PUT không gửi `loai`; backend suy từ `phienkham.loai_benh_an`. Gửi nhầm trường nhóm đối nghịch → `400/8103`.
- **Upsert lần đầu vs lần sau:** Lần đầu trả `201/1001`, lần sau trả `200/1000`.
- **Semantics thay thế toàn bộ của PUT:** `LabResultServiceImpl.upsertLabResults` ghi đè mọi cột về `null` nếu thiếu field → adapter tự echo lại các trường HIS đã xác nhận.
- **Giá trị tính sẵn (`nlr`, `plr`):** Cột `GENERATED ALWAYS AS ... STORED` trong PostgreSQL, chỉ đọc, không gửi trong PUT (`null` khi `lym` rỗng hoặc `= 0`).
- **Đổi ASST từ `'Duong tinh'` sang trạng thái khác:** UI tự ẩn/xóa `asst_duong_kinh_mm`, mapper bỏ khỏi JSON để tránh `400/8105` (`ck_kqcls_man_asst_logic`).
- **Chưa có kết quả (`404/8104`) vs giá trị `0`:** `8104` map thành Empty (`result: null`); `wbc: 0` là Populated (`0 G/L`).
- **Chênh lệch backend chờ xử lý:** `checkPatientAccessToRecord` / `checkPatientAccess` đang so `patient_id` (`person_id`) với `account_id`; `GET /api/v1/lab-results` dùng `isAuthenticated()` chưa chặn `dieu_duong`; `PUT /api/v1/lab-results` chưa kiểm phân công bác sĩ.

## 3. Bảng thao tác API, phân loại, nguồn và mapper

Cấu hình nguồn: `EXPO_PUBLIC_LABS_SOURCE` kế thừa `EXPO_PUBLIC_AUTH_SOURCE` (`remote | mock | off`). Không fallback sang mock khi `remote` lỗi.

| Thao tác | Method / Path | Phân loại | Nguồn & Hành vi Remote | Mapper & Xử lý lỗi |
|---|---|---|---|---|
| Đọc kết quả theo phiên (`LAB_GET_LAB_RESULTS`) | `GET /api/v1/lab-results?phien_kham_id={Long}` | `[MISMATCH]` | `remote` gọi HTTP thật; `mock` dùng `MockLabsSource`. | Validate `phien_kham_id`; parse `LabResultResponse` (giữ `0` ≠ `null`, `nlr`/`plr` chỉ đọc). `404/8104` → Empty; `401` → đóng phiên; `403/3102,3106` → chặn & hủy cache. |
| Tạo/cập nhật kết quả (`LAB_UPSERT_LAB_RESULTS`) | `PUT /api/v1/lab-results` | `[MISMATCH]` | `remote` gọi HTTP thật; `mock` dùng `MockLabsSource` (kiểm thêm phân công bác sĩ QA). | Serialize `record_id`, `phien_kham_id` dạng số nguyên; echo trường HIS đã xác nhận; loại trường nhóm đối nghịch và `nlr`/`plr`; bỏ `asst_duong_kinh_mm` khi ASST ≠ `'Duong tinh'`. Chấp nhận `201/1001` & `200/1000`. Bắt `8103`, `8105`, `2003`, `4001`, `5008`, `403`. |
| Tạo chỉ định nhiều hạng mục (`lab01`) | `POST /api/v1/lab-requests` | `[MISSING]` | `mock` (QA only, chỉ `bac_si` được phân công). `remote` trả `unsupported` (0 HTTP). | `{ medical_record_id, note?, items: [{ test_name, description? }] }` (≥ 1 `test_name`). Response `201/1001`. Không tự phát lại khi offline. |
| Đọc chỉ định của hồ sơ (QA đối soát) | *(Nội bộ mock)* | `[MISSING]` | `mock` (QA only) để hiển thị & đối soát `offline-after`. `remote` trả `unsupported` (0 HTTP). | Dùng cùng đồ thị ID `record_id` với F07/F08. |

## 4. Thứ tự triển khai và điều kiện xong

1. **Data/DTO & Fixture** — `mobile/src/labs/{contracts,mock,remote}.ts`:
   - Metadata đầy đủ STT 137–156 + trường `CAP` + đơn vị + `hisReadOnly` / `computedReadOnly`.
   - Validate thuần trả `"Kiểm tra giá trị ASST và loại phiên."` (0 mutation).
   - `MockLabsSource` với phiên `82` (`MAN`, có HIS + ASST), `81` (`MAN`, rỗng `8104` để test `201 → 200`), `84` (`CAP`, bệnh nhân khác `45`, `wbc: 0`, `nlr`/`plr` tự tính).
   - `RemoteLabsSource` gọi thật `GET/PUT /api/v1/lab-results`, trả `unsupported` (0 HTTP) cho `lab-requests`.
2. **Repository & Cache mã hóa** — `mobile/src/labs/{repository,cache}.ts`:
   - `encryptedCacheStorage('labs')` (AES-256-GCM), tách theo `(accountId, role, source, environment)`, khóa `(recordId, examId)`, lưu `proof`, `result`, `requests`, `draft`, `pendingUpsert`, `pendingOrder` (TTL 5m/24h).
   - Hai bộ `verifyScope`: QA (F08 + F07 + F03) và Remote (F07 history + F03 `personId`).
3. **State & Vòng đời** — `mobile/src/labs/state.ts`:
   - 5 trạng thái UI, SWR, chống double-submit (`busyAction`), generation guard, đối soát `offline-after` cho cả PUT kết quả và POST chỉ định (không tự phát lại), `stop()` hủy abort và xóa RAM.
4. **UI & Điều hướng** — `mobile/src/labs/LabsScreen.tsx`, `auth/sessionStore.ts`, `auth/session.ts`, `nativeSession.ts`, `notifications/{destination,Screens}.ts`, `encounters/EncountersScreen.tsx`, `medical-records/MedicalRecordsScreen.tsx`, `App.tsx`, `.env.example`:
   - Nối điểm vào từ F07, F08, F21 (`lab_result` → `'lab-result'`), deep link `drmayday://labs`, Back về đúng nguồn.
5. **Verification** — `mobile/tests/labs.test.mjs`, cập nhật `mobile/tests/notifications.test.mjs` nếu cần:
   - **Tự động/Mock & Remote giả lập:** CAP/MAN, `201/1001` vs `200/1000`, `8103/8104/8105`, `wbc: 0` ≠ trống, echo HIS, `nlr`/`plr` chỉ đọc, đổi ASST, `lab-requests` QA vs remote `unsupported` (0 HTTP), push F21 `82`, chặn bệnh nhân khác `84`, chặn `dieu_duong`, `slow` double-submit, `offline-before`/`offline-after` đối soát, TTL & logout offline. Chạy `npm.cmd run check` và Expo export iOS/Android cho `f17-qa` và `f17-remote`.
   - **Backend thật:** Ghi riêng tình trạng 2 route `[MISMATCH]` + 1 route `[MISSING]` và lệch guard `accountId !== personId` / `dieu_duong`.
   - **iPhone thật & Android thật:** Chờ kiểm thử thủ công đầy đủ theo TC1, TC2, TC5, TC6, TC7.
