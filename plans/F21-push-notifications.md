# F21 · Plan hộp thư và thông báo

**Duyệt triển khai ngày 2026-11-27.** GPT-6.2 Sol · medium · phiên Codex CLI 01a21a9a-2952-7180-9f22-7c07b053f852.

- Duyệt hộp thư, cài đặt và quyền push mô phỏng với cấu hình QA bật chủ động và Auth mock. Không cấu hình hay gửi FCM/APNs thật. Phân biệt rõ đặc tả wire và dữ liệu mô phỏng. Chưa có API F21 để nối bản remote.
- Dùng chung cơ chế mã hóa với F03 nếu phù hợp, với khóa phạm vi và tệp độc lập. Giữ khả năng khôi phục phiên đã lưu từ F01/F03. Khi một tin chưa có màn đích hoặc chưa xác minh đúng chủ, chỉ mở hộp thư. Không ghi binding, đích chờ hay dữ liệu nhạy cảm của phiên cũ.
- QA thủ công và TC7 native ghi lại để người dùng xử lý sau. Chạy typecheck và test, thêm đúng một dòng F21 trong checkpoint trước khi kết thúc phiên.


**Mục tiêu.** Từ trang chủ sau đăng nhập, mở **Thông báo** để xem tin mới nhất, đọc, xóa và tải thêm. Từ **Cài đặt**, chỉnh nhận tin, âm thanh và gỡ liên kết thiết bị hiện tại. Từ chối quyền vẫn dùng được inbox. Dùng Expo React Native TypeScript hiện có và lấy F01/F03/F04 đang **Chờ kiểm thử** làm nền. Demo opt-in với Auth mock, giới hạn trong F21.

## Đối chiếu API và quyền

Backend hiện thiếu Controller/DTO F21. `SecurityConfig` yêu cầu xác thực chung. `LoginResponse.user_info.user_id` khớp JWT `sub` theo F01. Mock kiểm chủ tin theo tài khoản, binding theo tài khoản và installation. `AuthServiceImpl.logout` thu hồi JWT, còn gỡ binding phía máy chủ chưa có.

| Thao tác | Method/path dưới `/api/v1/notifications` | Trạng thái/nguồn | Mapper |
|---|---|---|---|
| Token · Excel 115 | `POST /token` | MISSING · mock | `fcm_token`, `device_type` → binding. `201/1001`, thiếu token `400/9101`. |
| Inbox · 116 | `GET /` | MISSING · mock | `page/limit` query chuỗi → `data[]`, ID chuỗi, `is_read` `"0"/"1"` → boolean. |
| Đọc · 117 | `PUT /{id}/read` | MISSING · mock | ID chuỗi → tin đã đọc. `404/9102`. |
| Xóa · 118 | `DELETE /{id}` | MISSING · mock | ID chuỗi → void, chấp nhận `{}` hoặc thiếu `data`. |
| Xem cài đặt | `GET /preferences` | MISSING · mock spec | Hai boolean `push_enabled`, `sound_enabled`. |
| Lưu cài đặt | `PUT /preferences` | MISSING · mock spec | Hai boolean vào/ra, dùng giá trị xác nhận. |
| Gỡ thiết bị | `DELETE /installations/{id}` | MISSING · mock spec | ID binding đúng installation → void. |

Chốt token theo K115/M115 vì O115 ghi `1000`. Các route phục vụ hợp đồng mock FE. Nguồn chọn khi khởi tạo, lỗi giữ nguyên nguồn. :codex-file-citation{path="D:/Downloads/code_D_disk/dr_mayday_app/drmaydayfe/docs/API Design - IT4788.xlsx" artifact_kind="workbook" purpose="source" sheet="ĐẶC TẢ API" range="E115:O118"}

## Task và dấu hiệu xong

1. **Data/DTO và fixture** · `mobile/src/notifications/{contracts,mock}.ts`, `nativeSession.ts`. Đủ bảy thao tác, hai tài khoản, hai installation, quyền giả lập, lỗi và timeout trước/sau ghi. Token rỗng hoặc sai nền tảng bị chặn trước mutation.
2. **Repository/cache** · `notifications/{repository,cache,nativeCache}.ts`, `auth/sessionStore.ts`. Dùng lại giao diện lưu trữ từ F03, tách khóa, slot và schema AES-256-GCM theo phiên/tài khoản/role/môi trường/nguồn/installation. Làm mới sau 5 phút, giữ tối đa 24 giờ, hiện giờ tải. Logout offline đánh dấu đóng phiên trước khi dọn khóa, inbox, binding, banner và đích chờ. Loại cache khỏi backup, tránh log token/PII.
3. **State** · `notifications/state.ts`, `auth/session.ts`, `nativeSession.ts`. Dùng chung phần kiểm phiên của `ProfileAccess` qua port hẹp. Bỏ callback cũ, kể cả ghi cache, sau logout/đổi phiên. Khóa submit, đối soát timeout trước retry, chặn refresh cũ phục hồi tin đã xóa hoặc đảo trạng thái đọc. Trang 1/2 có tin, trang 3 `[]` kết thúc. Hợp nhất unread/banner theo ID, badge tính trên tin đã tải. Giả lập cấp/từ chối quyền, xoay token và upsert theo installation.
4. **UI/điều hướng** · `App.tsx`, `notifications/{InboxScreen,PreferencesScreen,destination}.tsx` (`destination.ts`). Đủ loading, có tin, trống, lỗi, offline. Fixture push `{"notification_id":"1","type":"lab_result","reference_id":"82"}` đi qua cùng luồng mở tin. Adapter tạm F08/F17/F18 kiểm phiên, chủ tin, cặp type/ID, role, chính chủ hoặc phân công trước khi trả đích. Hiện quay về inbox vì thiếu màn đích hoặc quyền chưa xác minh. GET lab/đơn dùng ID phiên/hồ sơ, guard bệnh nhân còn so patient ID với account ID. Giữ adapter ở mock và inbox làm điểm đến duy nhất của demo.
5. **Verification** · `mobile/tests/notifications.test.mjs`. `npm run check` và export hai bundle QA đạt, gồm hồi quy F01/F03/F04.

## Nghiệm thu

- **Tự động:** Bảy mapper, JSON sai kiểu, 400/401/403/404/500, trang cuối, push trùng refresh, đọc/xóa và lưu chậm, timeout sau ghi, cache quá hạn, callback sau logout. Thử sai role/chủ/installation, ID đích giả, phiên hết hạn và hai máy cùng tài khoản.
- **Thủ công · bạn kiểm trên iPhone/Android:** Demo quyền bật/từ chối, âm thanh, xoay/nền, Back, cold start offline, đổi tài khoản và bấm tin cũ sau logout. Máy B giữ binding khi gỡ A. Ghi build/OS/role/nguồn/mạng.

Demo đạt khi kiểm tra tự động qua và hai máy xác nhận luồng fixture. TC7 native vẫn chờ đường chạy được duyệt để kiểm giao nhận FCM/APNs ở foreground, background và cold start. Lượt triển khai demo dùng fixture, không thêm SDK native, tạo credential hay gửi push thật.

**Chờ bạn duyệt phạm vi demo mock trước khi triển khai.**