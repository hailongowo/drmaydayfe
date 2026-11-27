# Kế hoạch F06 · Tìm bệnh nhân

**Duyệt triển khai ngày 2026-11-27.** GPT-6.2 Sol · medium · phiên Codex CLI 01a21b0d-9325-7612-8d27-fd24fe2f70af.

- Duyệt demo opt-in với Auth mock, chỉ cấp quyền cho bác sĩ theo chính sách dữ liệu QA. Bản remote giữ tính năng tắt cho đến khi có API và xác minh phân quyền. Không tái sử dụng các endpoint quản trị để thay cho chức năng tìm và tạo bệnh nhân.
- Dùng cơ chế phiên và cache mã hóa có sẵn với vùng lưu riêng cho F06. Giữ userId và personId tách biệt. Chỉ tạo dữ liệu bàn giao F07 từ nguồn đã xác minh cặp ID trong fixture, không mở màn hồ sơ giả và không giữ mật khẩu trong dữ liệu cache hay snapshot.
- Chạy kiểm tra tự động và ghi đúng một dòng F06 trong checkpoint. Người dùng kiểm tra thiết bị sau. Những phần thiếu backend ghi rõ trong checkpoint và không trì hoãn các feature kế tiếp.


Từ trang chủ bác sĩ, mở **Tìm bệnh nhân** để tìm theo tên hoặc số điện thoại, lọc giới tính và năm sinh, chuyển trang, chọn đúng người hoặc tạo bệnh nhân đến khám. Dùng Expo React Native TypeScript hiện có. F01/F03 đã có mã phiên và cache mã hóa nên có thể triển khai F06 sau duyệt trong khi bạn kiểm thử thủ công F01/F03. Phạm vi bàn giao F07 gồm hợp đồng ID và điểm gọi nội bộ.

## Đối chiếu API và quyền

Các đường dẫn trong bảng có tiền tố `/api/v1`.

| Thao tác | Method/path | Đối chiếu và cách dùng |
|---|---|---|
| Tìm bệnh nhân | `GET /doctor/patients` | **MISSING** · Mock QA. Map `keyword`, `gender`, `min_year`, `max_year`, `page`, `limit`. Đọc `200/1000`, chuyển `total_records` chuỗi thành số nguyên, map `user_id` thành `userId`. |
| Tạo bệnh nhân | `POST /doctor/patients` | **MISSING** · Mock QA. Bắt buộc tên, điện thoại, mật khẩu. Giới, năm sinh và thông tin hành chính tùy chọn. Đọc `201/1001`, kiểm kiểu dữ liệu và lấy `userId`. |
| API quản trị | `GET /admin/users`, `POST /admin/patients` | **MISMATCH** · `AdminUserController` yêu cầu `ADMIN`. GET trả `Page<UserResponse>`. POST nhận `CreatePatientRequest` với `person_id` đã tồn tại, trả `PatientProfileResponse`. Loại khỏi F06, kể cả khi có JWT nhân viên. |
| Xác minh người | `GET /profile/person` | **MATCH F03** · `ProfileController` trả `PersonProfileResponse` của chủ JWT. F06 cần nguồn ánh xạ riêng được cấp quyền. |

Bật mock có chủ đích trong bản QA dùng Auth mock và dữ liệu giả, mặc định tắt. Lỗi remote giữ nguyên nguồn. Home `bac_si` chỉ hiện nút khi phiên hợp lệ và chính sách QA cấp quyền tìm. Kiểm quyền tạo riêng tại màn hình và thao tác. Chặn truy cập trực tiếp khi thiếu quyền. Chưa có bằng chứng cấp quyền F06 cho điều dưỡng, lễ tân hoặc nhân viên khác. Danh mục quyền theo role hiện có chưa chứng minh quyền được thực thi. Mở remote sau khi xác minh Controller, DTO, RBAC và phạm vi bệnh nhân được phép truy cập.

## Thứ tự triển khai và dấu hiệu xong

| Task và file dự kiến | Dấu hiệu xong |
|---|---|
| 1. `mobile/src/patient-directory/{contracts,mock}.ts` | Port chung cho tìm/tạo. Fixture có tên hoặc số trùng, ID khác nhau, lỗi, phản hồi chậm và mất phản hồi sau ghi. Tách `userId` và `personId`. Wire chỉ có `user_id` thì `personId` chưa xác định. |
| 2. `repository.ts`, `cache.ts`, `mobile/src/profile/nativeCache.ts`, `nativeSession.ts` | Tái dùng AES-256-GCM với vùng F06 riêng. Cache từng trang đã mở theo account, role/quyền, môi trường, nguồn, bộ lọc và trang/limit. Làm mới sau 5 phút, giữ tối đa 24 giờ trong phiên hợp lệ. Logout offline hủy khóa, dọn cache và vô hiệu callback cũ. Loại PII, bộ lọc, payload và credential khỏi log. |
| 3. `state.ts` | Tìm một phần tên/số điện thoại, mặc định trang 1 và 20 mục. Một cận năm khớp đúng năm đó. Kiểm khoảng năm và phân trang. Đổi lọc về trang 1, hủy request cũ và bỏ phản hồi đến muộn. Khóa gửi kép. Số chuẩn hóa trùng là ứng viên cần đối chiếu, giữ riêng từng ID. Mock chặn trùng khóa tạo. Mất phản hồi sau gửi thì báo “Chưa xác nhận”, tra cứu online, chỉ cho gửi lại khi xác minh chưa ghi. |
| 4. `DirectoryScreen.tsx`, `mobile/src/App.tsx`, `auth/session.ts` | Có trạng thái tải, kết quả, rỗng, lỗi và offline kèm giờ tải. Chọn hoặc tạo xong bàn giao ID đã xác minh và nguồn. `MedicalRecordServiceImpl` tra `patient_id` theo khóa `Patient`, được `@MapsId` gắn với `Person`. QA dùng ánh xạ fixture với hai ID khác nhau. Thiếu ánh xạ thì giữ lựa chọn và chặn mở hồ sơ. Dừng ở điểm bàn giao F07. |
| 5. `mobile/tests/patient-directory.test.mjs`, `CHECKPOINTS.md` | Sau triển khai, ghi kết quả tự động, bằng chứng QA và các ca còn chờ trên thiết bị. |

## Kiểm tra và nghiệm thu

- **Tự động** — Chạy `npm.cmd run check` và export QA iOS/Android. Test quyền tìm/tạo và deep link, lọc và phân trang, phản hồi muộn, hai người trùng thông tin, ID thiếu/khác nhau, lỗi `400/401/403/404/500` và sai DTO. Kiểm double-submit, mất phản hồi trước/sau ghi, cache hết hạn, đổi chủ/nguồn và logout offline.
- **Thủ công · bạn thực hiện** — Trên iPhone và Android thật, kiểm luồng từ home tới bàn giao QA, vai trò bị chặn, xoay/nền khi tải chậm, khởi động nguội offline và mở lại bằng Back/deep link sau logout. Ghi OS, build, role, nguồn, mạng và bằng chứng đã khử định danh.

Sau khi kiểm tra tự động đạt, ghi **Chờ kiểm thử**. Chỉ ghi **Hoàn thành** phạm vi QA khi đạt nghiệm thu hai máy. API và quyền remote vẫn là phụ thuộc backend.

Dừng tại đây để bạn duyệt phạm vi mock QA và hợp đồng bàn giao F07.


---

## Kế hoạch hoàn thiện và sửa lỗi F06 (bổ sung)

**Duyệt triển khai ngày 2026-11-27.** Gemini 4 Neon (Medium) · phiên agy CLI `04ca5ed2-b389-4e86-bde8-e1403f63128f`.

- Duyệt đổi tên fixture không thuộc nhóm `"An"` trong `mock.ts` (`Trần Mai (QA)` → `Lê Mai (QA)`, `Bệnh nhân QA` → `Người bệnh QA`) và giữ nguyên cơ chế tìm chuỗi con không dấu `fold().includes()`.
- Duyệt thêm hàm `reset(state: State)` trong `state.ts` thay vì shallow merge `update(initial())` để xóa sạch `page`, `cached`, `selected`, `handoff`, `matches`, `issue`, `writeIssue`, `unconfirmed`, `busy`, `reading`, `created` khỏi RAM khi `stop()` / `activate()` / logout offline.
- Duyệt định tuyến deep link `drmayday://patient-directory` và `drmayday:///patient-directory` trong `session.ts` đi qua `this.open('patient-directory')` (chỉ mở cho `bac_si` khi QA bật, chặn vai trò khác và sau logout).
- Hoàn tất bổ sung assertion deep link trong `mobile/tests/patient-directory.test.mjs`, chạy `npm.cmd run check` đạt 100%, export QA iOS/Android vào `mobile/dist/f06-qa/metadata.json` và ghi đúng 1 dòng `F06 · patient-directory` trạng thái `Chờ kiểm thử` vào `CHECKPOINTS.md`.
