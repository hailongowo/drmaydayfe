# Kế hoạch F07 · Danh sách hồ sơ (medical-records)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `54361942-48cb-4011-8d4f-559720c77c60`.

- Duyệt bật F07 theo `EXPO_PUBLIC_AUTH_SOURCE` giống F03/F02 (hỗ trợ override qua `EXPO_PUBLIC_MEDICAL_RECORDS_SOURCE=remote|mock|off`): bản `remote` dùng 6 endpoint thật của `MedicalRecordController` và ẩn/tắt 5 thao tác `[MISSING]`, tuyệt đối không fallback sang mock khi remote lỗi; bản `mock` chạy đủ 11 thao tác QA.
- Duyệt giới hạn nút và thao tác xóa hồ sơ (`DELETE /medical-records/{id}`) chỉ dành cho `admin` trên FE theo 5.pdf và `spec/01-api-gap-and-mock-strategy.md`, giữ xử lý `409/4007` khi còn dữ liệu con.
- Giữ tách biệt `accountId` và `personId`, dùng cache mã hóa AES-256-GCM với slot riêng `'medical-records'`, dọn sạch RAM và cache khi logout offline, nối handoff từ F06 (`DirectoryScreen.tsx`) và deep link `drmayday://medical-records`.
- Chạy `npm.cmd run check` đạt 100%, export bundle Android/iOS (cả QA mock và remote) và ghi đúng 1 dòng `F07 · medical-records` (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

---

## 1. Mục tiêu và điểm vào

- **Feature ID:** `F07 · medical-records` ([medical-records.spec.md](../spec/features/medical-records.spec.md)).
- **Mục tiêu:** Quản lý vòng đời hồ sơ bệnh án (`CAP`/`MAN`) tách biệt khỏi từng phiên khám: lọc/phân trang danh sách hồ sơ, tạo/sửa/xóa hồ sơ, xem chi tiết hồ sơ (kèm chẩn đoán/tiền sử nếu có), xem lịch sử các phiên khám theo bệnh nhân, và (ở nguồn mock QA) phân loại mẫu, xem tóm tắt, nhận ca và chốt hồ sơ kèm dặn dò.
- **Điểm vào màn hình:**
  1. Trang chủ (`App.tsx`): `bac_si`, `admin` → **Hồ sơ bệnh án**; `benh_nhan` → **Lịch sử hồ sơ** (dùng `person_id` từ F03, không gọi `GET /medical-records`); `dieu_duong`/vai trò lạ bị chặn.
  2. Từ **F06 · Tìm bệnh nhân** (`DirectoryScreen.tsx`): khi có `handoff` (`userId`, `personId`), bấm **Mở hồ sơ bệnh nhân** → mở F07 lọc sẵn `patient_id = personId`.
  3. Deep link `drmayday://medical-records` (kiểm phiên và quyền, chặn sau logout offline).

## 2. Đối chiếu API và quyền

Tiền tố `/api/v1`, yêu cầu `Authorization: Bearer <JWT>`. ID giữ dạng chuỗi nguyên văn trong domain, kiểm tra số nguyên an toàn trước khi serialize `int64` gửi BE.

| # | Thao tác | Method / Path | Phân loại | Nguồn | Quyền | Mapper & Lưu ý |
|---|---|---|---|---|---|---|
| 1 | `CREATE_MEDICAL_RECORD` | `POST /medical-records` | `[MISMATCH]` | Remote + Mock | `ADMIN, BAC_SI` | Gửi `patient_id` kiểu `int64` trong body; validate `CAP|MAN`, `trang_thai`, cặp `tien_su_gia_dinh`/`ghi_ro`; 201/`1001`; bắt `409/4006`, `404/3007`. |
| 2 | `LIST_MEDICAL_RECORDS` | `GET /medical-records` | `[MATCH]` | Remote + Mock | `ADMIN, BAC_SI` | Query `patient_id, loai_benh_an, trang_thai, page>=1, size>0`; map Spring `Page` (`number` 0-based → `page = number + 1`). |
| 3 | `GET_MEDICAL_RECORD` | `GET /medical-records/{id}` | `[MISMATCH]` | Remote + Mock | `ADMIN, BAC_SI, BENH_NHAN` (chủ) | Response BE lồng `data.record`; 3 khối `allergy_context`, `previous_episodes`, `infection_status` null giữ `undefined` ("Chưa có dữ liệu"); fallback `ho_ten` từ list/cache; bắt `403/3106`, `404/4001`. |
| 4 | `UPDATE_MEDICAL_RECORD` | `PUT /medical-records/{id}` | `[MATCH]` | Remote + Mock | `ADMIN, BAC_SI` | Partial update các field thay đổi; validate enum và định dạng ngày/datetime; 200/`1000`. |
| 5 | `DELETE_MEDICAL_RECORD` | `DELETE /medical-records/{id}` | `[MATCH]` | Remote + Mock | FE: chỉ `admin` | Chấp nhận 200/`1000` không có `data`; bắt `409/4007` (còn dữ liệu con), `404/4001`. |
| 6 | `GET_PATIENT_HISTORY` | `GET /medical-records/by-patient/{patient_id}/history` | `[MISMATCH]` | Remote + Mock | `ADMIN, BAC_SI, BENH_NHAN` (chủ) | Đổi path từ Excel; mảng `ExamHistoryResponse`, phân biệt từng dòng theo `exam_id`. |
| 7 | `CLASSIFY_QUESTIONS` | `GET /medical-records/classify-questions` | `[MISSING]` | Mock QA | `JWT` | Mảng câu hỏi `{question_id, question_text, type_question, options[]}`. |
| 8 | `CLASSIFY` | `POST /medical-records/classify` | `[MISSING]` | Mock QA | `JWT` | `{answers}` → `{template_id, template_name}`. |
| 9 | `SUMMARY` | `GET /medical-records/{id}/summary` | `[MISSING]` | Mock QA | `ADMIN, BAC_SI, BENH_NHAN` (chủ) | `{medical_record_id, status, patient_name, created_at}`. |
| 10 | `ACCEPT` | `POST /medical-records/{id}/accept` | `[MISSING]` | Mock QA | `BAC_SI` | Không body; tranh chấp đồng thời → chỉ 1 bác sĩ thành công, bác sĩ thứ 2 nhận `409`. |
| 11 | `COMPLETION` | `PUT /medical-records/{id}/completion` | `[MISSING]` | Mock QA | `BAC_SI, ADMIN` | `{instructions}` → `completed`; yêu cầu online, chặn khi đã `completed` (`400/4003`). |

## 3. Thứ tự triển khai và dấu hiệu xong

1. **Data / DTO & Fixture** — `mobile/src/medical-records/{contracts,remote,mock}.ts`: đủ domain types, validation, 6 thao tác remote thật, 11 thao tác mock QA + các kịch bản lỗi/slow/conflict/offline, seed `account_id=41 !== person_id=541`, 2 hồ sơ (`61`, `62`) và 2 dòng lịch sử (`82`, `83`).
2. **Repository & Cache** — `mobile/src/medical-records/{repository,cache}.ts`, `mobile/src/profile/nativeCache.ts`: map envelope/mã lỗi đầy đủ; AES-256-GCM slot `'medical-records'`, AAD theo account/role/env/source, TTL làm mới 5 phút, tối đa 24 giờ, vô hiệu khi `403/404`.
3. **State & Lifecycle** — `mobile/src/medical-records/state.ts`, `mobile/src/auth/{session,sessionStore}.ts`, `mobile/src/nativeSession.ts`: SWR, chống double-submit, đối soát `offline-after` (`unconfirmed` + `reconcile`), generation guard, `stop()` xóa sạch RAM, `medicalRecordsKey` + dọn cache khi logout offline, deep link `drmayday://medical-records`.
4. **UI & Navigation** — `mobile/src/medical-records/MedicalRecordsScreen.tsx`, `mobile/src/patient-directory/DirectoryScreen.tsx`, `mobile/src/App.tsx`: 4 chế độ (Danh sách, Tạo/Sửa, Chi tiết, Lịch sử phiên khám), 5 trạng thái UI, nút bàn giao từ F06 và nút vào từ Trang chủ theo vai trò.
5. **Verification & Checkpoint** — `mobile/tests/medical-records.test.mjs`, `CHECKPOINTS.md`, `mobile/dist/f07-qa/`, `mobile/dist/f07-remote/`: `npm.cmd run check` pass 100%, export QA mock & remote iOS/Android đạt, ghi đúng 1 dòng F07 (`Chờ kiểm thử`) vào `CHECKPOINTS.md`.

## 4. Kiểm tra và nghiệm thu

- **Tự động:** Toàn bộ vai trò (`bac_si`, `admin`, `benh_nhan`, `dieu_duong`), validation đầu vào, xung đột (`409/4006`, `409/4007`, tranh chấp `accept`), `slow` + double-submit + race callback, mã lỗi `400/401/403/404/500/malformed`, `offline-before`/`offline-after` + đối soát, cache 5p/24h + logout offline, và HTTP giả lập cho 6 endpoint remote thật (không fallback mock).
- **Thủ công trên iPhone & Android thật (người dùng thực hiện sau):** Kiểm luồng F06 → F07, vai trò bị chặn, xoay/nền khi `slow`, cold start offline với cache, logout offline + Back/deep link, và kiểm thử 6 endpoint thật trên Backend QA (ghi nhận giới hạn `checkPatientAccess` trên BE với `benh_nhan`).
