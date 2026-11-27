# Kế hoạch F04 · Sàng lọc công khai

**Duyệt triển khai ngày 2026-11-27.** GPT-6.2 Sol · medium · phiên Codex CLI 01a21a8f-af5c-7023-af3d-81978c16fa8a.

- Duyệt luồng demo QA có cấu hình bật rõ ràng, nguồn auth mock cùng dữ liệu tổng hợp. Mặc định tắt trong bản remote khi nội dung và hành động cấp cứu chưa được duyệt. Dùng nguyên văn câu hỏi đã có trong spec. Không gọi số thật hoặc bổ sung kết luận, ngưỡng hay chỉ dẫn lâm sàng.
- Dùng dữ liệu F03 đúng chủ để điền trước nếu có. Giữ toàn bộ dữ liệu F04 trong RAM, xóa khi đổi phiên hoặc kết thúc luồng. Khách chỉ giữ kết quả không nhạy cảm qua chuyển màn đăng nhập được khởi tạo từ luồng F04. Tránh giao diện ngụ ý đã gửi bệnh án khi mới bàn giao A/B.
- Chạy typecheck và test tự động, ghi checkpoint một dòng. Người dùng sẽ kiểm thử máy thật sau; khoảng thiếu backend và phê duyệt lâm sàng không trì hoãn các feature kế tiếp.


## Mục tiêu và phạm vi

Expo React Native TypeScript. Mở **Sàng lọc** từ màn đăng nhập hoặc trang chủ bệnh nhân. Khách làm bước 0 offline và thấy cảnh báo ngay khi chọn một cờ đỏ. Chỉ khi xác nhận đủ bốn cờ âm tính mới sang định danh, khai thời gian và yếu tố nguy cơ, rồi thấy điểm bàn giao **A · cấp** hoặc **B · mạn**.

F01/F03 đã có phiên, phân vai và cache hồ sơ. QA thiết bị của hai feature do bạn thực hiện sau. F04 dừng ở màn bàn giao nội bộ. Trường ảnh chỉ đánh dấu chờ F19, luồng A/B chi tiết chờ F05. Tiến độ triển khai F04 độc lập với QA thiết bị và backend còn thiếu.

## API và phân quyền

| Thao tác | Method/path | Đối chiếu và nguồn | Mapper |
|---|---|---|---|
| Định danh F01 | `POST /api/v1/auth/login` | MATCH · remote qua `AuthController`, public | Tái dùng `LoginRequest`/`LoginResponse`, JWT và `user_info`. |
| Đọc hồ sơ F03 | `GET /api/v1/profile/person`, `GET /api/v1/profile/patient` | MATCH · remote qua `ProfileController`, JWT. Service tra tài khoản → người → hồ sơ của chính chủ. F04 chỉ mở bước riêng cho `benh_nhan`. | Tái dùng `PersonProfileResponse`/`PatientProfileResponse`. Map ngày sinh → năm sinh, giới, liên hệ, nghề nghiệp và mã HIS. Tách `user_id`, `person_id`, `his_code`. |
| Ghi lượt sàng lọc | `POST /api/v1/screenings/red-flags` | MISSING · mock QA. Backend có entity/repository, thiếu Controller/DTO và route chưa được `SecurityConfig` mở public. | Bốn boolean + mã phiên ẩn danh + phiên bản câu hỏi → `201/1001`, mã lượt và cờ nguy cơ. |
| Tra hồ sơ HIS bổ sung | `GET /api/v1/patients/{id}/his-profile` (đề xuất) | MISSING · tái dùng mock HIS F03 với fixture QA đúng chủ. | Giữ mã HIS dạng chuỗi, nguồn và thời điểm nhập. |

## Thứ tự triển khai và dấu hiệu hoàn tất

1. **Data/DTO** — `mobile/src/triage/{contracts,questions,mock}.ts`. Đóng gói nguyên văn bốn câu bước 0. Gắn phiên bản và nhãn nguồn cho câu bước 3. Fixture bao phủ từng cờ, đủ bốn âm, kết quả chậm, lỗi §4 và mất phản hồi sau ghi.
2. **Repository/cache** — `triage/repository.ts`, `nativeSession.ts`, `.env.example` trong `mobile/`. Cấu hình nguồn theo thao tác, có nhãn **QA/Demo**, chỉ mock phần thiếu và giữ nguyên lỗi remote. POST mock chỉ chạy khi kích hoạt ca QA. F04 giữ dữ liệu nhập trong RAM, không thu PII lúc ẩn danh, không tự lưu hoặc gửi lại. Tái dùng cache F03 đúng chủ/vai trò/nguồn, hiện giờ tải, làm mới sau 5 phút, tối đa 24 giờ trong phiên hợp lệ. Mất phản hồi ghi → chưa xác nhận, chặn gửi lại khi chưa đối soát được.
3. **State/logic** — `triage/state.ts`, `auth/session.ts`. Một cờ dương lập tức khóa luồng ở cảnh báo, kể cả offline. Thiếu cờ thì chặn tiếp tục. Sau bốn âm, dùng phiên bệnh nhân hợp lệ hoặc đăng nhập F01. Hết hạn, logout hoặc đổi phiên → xóa dữ liệu F04, hủy request và bỏ callback cũ. `401` khóa phiên riêng, `403` chặn cả Back/deep link. Phân nhánh khi có thời gian hợp lệ theo tuần, **<6 → A, ≥6 → B**. Khóa gửi lặp khi pending.
4. **UI/điều hướng** — `App.tsx`, `triage/TriageScreen.tsx`. Bước 1 điền từ F03 và giữ trường thiếu theo spec trong phiên. Bước 2 lấy biểu hiện, thời gian khởi phát và thời gian tồn tại mỗi nốt. Bước 3 lấy thức ăn, thuốc, côn trùng và độ trễ theo câu hỏi, tác nhân khác, phản ứng tương tự, tiền sử phản vệ/dị ứng và bệnh nền. Hiện đủ trạng thái trống, tải, có dữ liệu, lỗi và offline. Mô phỏng xác nhận gọi trong QA, hủy vẫn ở cảnh báo. Khối chưa duyệt chỉ hiện demo, không đặt số, gọi thật hoặc bổ sung lời khuyên, triệu chứng hay ngưỡng.
5. **Kiểm tra tự động** — `mobile/tests/triage.test.mjs`, chạy `npm run check` và export iOS/Android. Kiểm từng cờ offline, thiếu cờ không mutation, bốn âm, thời gian thiếu và các mốc 5,99/6/6,01 tuần, dữ liệu bước 3 và bàn giao. Kiểm sai vai trò/chủ, lỗi 400/401/403/404/500, sai kiểu, timeout, mất mạng trước/sau gửi, nhấn đôi, callback cũ và logout offline.

## Nghiệm thu và duyệt

- **QA sau trên iPhone/Android thật** — Cold start chế độ máy bay, bước 0 dưới 30 giây, hủy xác nhận gọi, xoay/nền với ca chậm, logout rồi Back/mở lại. Ghi build, vai trò, nguồn, mạng và bằng chứng đã khử định danh. QA remote thực hiện khi có backend.
- **Duyệt nghiệp vụ trước phát hành lâm sàng** — Chốt số gọi và cơ chế gọi, lời cảnh báo, phiên bản nội dung và ngưỡng nguy cơ bước 3. Có thể hoàn tất code và kiểm thử demo trước các phê duyệt này. Chỉ đánh dấu F04 hoàn thành sau nghiệm thu tương ứng.

Dừng tại kế hoạch, chờ bạn duyệt. Chưa sửa file hoặc checkpoint.