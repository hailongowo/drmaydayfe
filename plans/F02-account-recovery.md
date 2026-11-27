# Plan F02 · Khôi phục tài khoản

**Duyệt triển khai ngày 2026-11-27.** GPT-6.2 Sol · medium · phiên Codex CLI 01a21aa6-18fd-7722-8ffd-b94abaf30545.

- Duyệt đăng ký trực tiếp theo hợp đồng mock QA. SMS chỉ thuộc luồng khôi phục, không tạo thêm bước OTP cho đăng ký. Các endpoint forgot/reset/change dùng remote thật theo DTO, đồng thời có thể chạy riêng bằng fixture.
- Quyền gửi lại và hạn OTP trên bản remote dựa theo kết quả máy chủ. Chặn gửi lặp khi request đang chạy. Không áp thời gian chờ cố định 60 giây lên người dùng khi API chưa có hợp đồng tương ứng. Mock có thời hạn OTP xác định để kiểm thử.
- Change đặt lại phiên và dọn cache qua F01. Test chỉ dùng SMS giả lập, giữ OTP dạng chuỗi, tuyệt đối không lưu bền hoặc log OTP hay mật khẩu. Phần thiết bị thật để sau, thêm một dòng F02 vào checkpoint.


**Mục tiêu.** Từ Login, khách yêu cầu SMS, nhập OTP, đặt lại mật khẩu và đăng nhập lại qua F01. Bản QA có thêm đăng ký bệnh nhân và xác nhận tạo tài khoản. Từ Cài đặt, người dùng đổi mật khẩu của mình, thấy xác nhận và trở về Login.

**Nền hiện có.** Expo React Native TypeScript. Dùng F01/F03/F04/F21 đang chờ QA làm nền. `App.tsx` đã có Login/Cài đặt, `AuthSession` đã có vòng đời phiên và dọn cache. F02 bổ sung form, adapter và fixture. Auth/navigation chỉ thêm điểm vào, kiểm phạm vi request và đóng phiên.

## API

Path có tiền tố `/api/v1/auth`. `AuthController` và `SecurityConfig` cho phép forgot/reset công khai. Change có `isAuthenticated()` và `AuthServiceImpl` lấy chủ tài khoản từ JWT, áp dụng cho cả bốn vai trò.

| Thao tác | Method/path | Đối chiếu và nguồn | DTO → kết quả |
|---|---|---|---|
| Quên · Excel 8 | `POST /forgot-password` | MATCH · public · remote/mock | `ForgotPasswordRequest` gửi `phone` → 200/1000, Void |
| Đặt lại · Excel 9 | `POST /reset-password` | MATCH · public · remote/mock | `ResetPasswordRequest` gửi `phone`, `reset_token`, `new_password`, `confirm_password` → 200/1000, `data: {}` |
| Đổi · Excel 10 | `PUT /change-password` | MATCH · JWT · remote/mock | `ChangePasswordRequest` gửi `current_password`, `new_password`, `confirm_password` → 200/1000, Void |
| Đăng ký | `POST /signup` | MISSING · public · QA mock | `full_name`, `phone`, `password` ≥6 ký tự, `year_of_birth` nguyên và `gender` tùy chọn → 201/1001, hồ sơ bệnh nhân fixture |

DTO signup theo spec. Backend hiện có `CreatePersonRequest` (`phone_number`, `date_of_birth`, `Nam/Nu`), `CreateUserRequest` (`person_id`, `username`, `role_id`, `password`) và `CreatePatientRequest` (`person_id`) qua route ADMIN. Signup thật cần giao dịch tạo người, tài khoản và hồ sơ phía backend.

`ErrorCode` → lỗi trường cho 400/2001, 2004 và 2003; 404/3007 cho tài khoản thiếu; 401/3008 cho mật khẩu cũ sai, giữ phiên; 401/3001–3003 khóa phiên. Hiện lỗi phù hợp cho 403, 500/9999, JSON sai và lỗi mạng.

## Task theo thứ tự

1. **Data/DTO · `src/recovery/{contracts,mock}.ts`.** Hoàn tất khi mapper giữ OTP chuỗi, kiểm kiểu phản hồi và fixture có `012345`, hết hạn, gửi lại, slow, lỗi, offline trước/sau ghi. Kết quả fixture chỉ hiện từ phản hồi hợp lệ. Mock chia sẻ trạng thái tài khoản QA với F01 để kiểm đăng nhập lại và token cũ.
2. **Repository/cache · `src/recovery/{remote,repository}.ts`, `nativeSession.ts`.** Hoàn tất khi tái dùng `requestApi`, gắn JWT riêng cho change, chọn nguồn rõ qua `featureSource['account-recovery']`. Signup chỉ bật khi QA mock opt-in. Lỗi remote giữ nguyên nguồn. Form chỉ ở RAM, cấm lưu hoặc log mật khẩu, OTP và body đăng ký. Mất phản hồi sau ghi → “Chưa xác nhận”, kiểm qua Login khi có mạng, không tự gửi lại.
3. **State · `src/recovery/state.ts`, `auth/session.ts`.** Hoàn tất khi chặn gửi trùng, kiểm sáu chữ số và xác nhận mật khẩu, giữ `0` đầu. Dùng hạn OTP cấu hình, mặc định 5 phút; đề xuất cooldown UI 60 giây theo số vì BE chưa trả cooldown. Gửi lại thay mã cũ. Reset tiêu thụ OTP và vô hiệu token tài khoản; change còn thu hồi JWT hiện hành phía BE. Callback reset/change phải khớp luồng và thế hệ phiên; kết quả cũ không được ghi đè UI hoặc đóng phiên mới. Change thành công dùng cleanup F01, xóa form, khóa/cache và back stack.
4. **UI/navigation · `src/recovery/Screens.tsx`, `App.tsx`.** Hoàn tất khi Login có Quên mật khẩu và Đăng ký QA, Cài đặt có Đổi mật khẩu; đủ form trống, loading, xác nhận, lỗi và offline. Xoay/foreground giữ form trong luồng còn hợp lệ; rời luồng hoặc hết phiên xóa dữ liệu nhạy cảm.
5. **Verification · `tests/recovery.test.mjs`, `CHECKPOINTS.md`.** Hoàn tất phần triển khai khi check/export đạt, ghi riêng kết quả mock, backend QA và thiết bị còn chờ.

## Kiểm tra và duyệt

- **Tự động:** `npm run check`, export iOS/Android. Kiểm wire/DTO, bốn vai trò và khách, lỗi trên, OTP sai/hết hạn/đã dùng, cooldown, double-submit, offline trước/sau ghi, callback muộn sau đổi phiên, token cũ bị từ chối và đăng nhập lại. Dùng fixture, HTTP giả lập hoặc backend QA có SMS sender giả; tắt gửi SMS thật.
- **Thủ công do bạn chạy:** iPhone/Android thật, kiểm hai điểm vào, signup QA, SMS giả lập → reset → Login, change → Login, xoay/nền khi slow, chế độ máy bay và cold start, Back/thông báo cũ sau logout. Ghi build, OS, role, nguồn và mạng. F02 hoàn thành khi đạt các ca này.

**Chờ duyệt.** Tôi hiểu “hóa đơn fixture” là xác nhận kết quả QA. Signup thành công về Login theo phản hồi 201; SMS thuộc luồng Quên mật khẩu. Chưa sửa file hay chạy kiểm thử.