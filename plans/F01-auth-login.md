# Kế hoạch F01 · Đăng nhập và quản lý phiên

**Duyệt triển khai:** 2026-11-27. GPT-6.2 Sol · medium. Phiên Codex CLI `01a2196a-84d5-7d71-b769-7bd22e8ce877`.

Phần đã đối chiếu gồm 29 test auth hiện có đều đạt. Bổ sung test hồi quy cho mốc thời gian foreground và chỉ cập nhật checkpoint F01. Nếu lỗi BE không chỉ rõ trường, hiện phản hồi tại form và giữ hành vi hiện có. Ghi kết quả kiểm thử backend QA, FCM và hai điện thoại thật theo những ca đã chạy.


## 1. Mục tiêu và phạm vi

**F01 · `auth-login` · P0** trên Expo, React Native và TypeScript trong `mobile/`. Điểm vào là mở app hoặc mở liên kết `drmayday://home` hay `drmayday://settings`. Người dùng chưa có phiên hợp lệ thấy form đăng nhập bằng số điện thoại. Phiên hợp lệ mở trang chủ theo vai trò. Từ **Cài đặt → Đăng xuất**, người dùng trở về màn đăng nhập kể cả khi mất mạng. Back, mở lại app và liên kết cũ phải giữ trạng thái đã đăng xuất.

Code đã có nguồn remote/mock, mapper, SecureStore, bốn vai trò seed, màn giới hạn cho role lạ, chặn gửi lặp và kiểm tra thế hệ phiên cho request profile. `CHECKPOINTS.md` đang trống. Khảo sát này dựa trên mã nguồn và test hiện có. Các lệnh kiểm thử sẽ chạy sau khi duyệt.

Phần triển khai dự kiến gồm phản hồi lỗi tại trường, cách hiển thị cache trong phiên và một lỗi mốc thời gian khi foreground. Các luồng còn lại ưu tiên xác minh bằng test hiện có. Phạm vi chỉ gồm F01. `GET /profile/person` phục vụ định danh tối thiểu của phiên. Đăng ký và khôi phục mật khẩu thuộc F02, hồ sơ và cache bền vững thuộc F03, còn binding thiết bị, hộp thư và FCM/APNs thuộc F21.

## 2. Bảng API và nguồn dữ liệu

| Thao tác | Method/path và quyền | Đối chiếu | Nguồn | Mapper |
|---|---|---|---|---|
| Đăng nhập điện thoại | `POST /api/v1/auth/login` · public | **MATCH** · `AuthController.login`, `LoginRequest`, `LoginResponse`. `AuthServiceImpl.login` trả 404/`3007` khi thiếu tài khoản, 401/`3008` khi sai mật khẩu hoặc tài khoản không hoạt động. | Remote mặc định, mock theo cấu hình QA. | Dùng `AuthRepository.login` đọc `200/1000`, `token`, `user_info`. Giữ kiểm tra `sub` khớp `user_id`. Dùng claim `role` chọn trang, vì `role_id` phụ thuộc dữ liệu triển khai. |
| Đăng xuất | `POST /api/v1/auth/logout` · Bearer do service kiểm tra | **MISMATCH** · `SecurityConfig` cho namespace auth qua lớp phân quyền URL. `AuthController.logout` chuyển header cho service, `JwtTokenProviderImpl.invalidateToken` blacklist `jti` trong Redis đến `exp`. Tác dụng tháo binding FCM còn thiếu. | Remote một lần khi online, timeout 3 giây. QA dùng mock. Offline dọn cục bộ. | Dùng `AuthRepository.logout` chấp nhận `200/1000` với response Void có thể vắng `data`. |
| Đọc định danh tối thiểu | `GET /api/v1/profile/person` · JWT | **MATCH** · `ProfileController.getPersonProfile` lấy account ID từ principal. `ProfileServiceImpl` tra tài khoản rồi lấy person tương ứng. | Cùng nguồn với phiên F01. | Dùng `AuthRepository.profile` lấy `person_id`, `full_name`. Giữ `person_id` riêng với account ID. |
| Đăng nhập email | `POST /api/v1/auth/email-login` · route đề xuất | **MISSING** | Fixture `MockDataSource.emailLogin` hiện có. | Tái dùng shape `LoginResponse` trong fixture. |
| Tháo binding thiết bị | `DELETE /api/v1/notifications/installations/{id}` · route đề xuất | **MISSING** | Phụ thuộc backend và F21. | Mapper thuộc F21. F01 xác minh cổng phiên khi mở đích cũ. |

`featureSource['auth-login']` chọn nguồn khi khởi tạo. Lỗi remote được trả về UI theo hợp đồng của remote. Backend đăng nhập cấp một access token và chưa có endpoint refresh. FE dùng `exp` thực tế để quyết định khi nào yêu cầu đăng nhập lại.

## 3. Thứ tự công việc sau duyệt

| Thứ tự | Task và file/module | Dấu hiệu hoàn tất |
|---|---|---|
| 1 | **Data/DTO và fixture** · Rà `contracts.ts`, `repository.ts`, `mock.ts` và `tests/auth.test.mjs`. Tái dùng port và mapper hiện có. Bổ sung ca cần thiết cho đầu vào `+84` và lỗi validation trả từ BE, dùng fixture hiện có cho bốn role, credential sai, slow và mất mạng. | Hai dạng số đúng đi qua cùng hợp đồng. Mật khẩu gửi nguyên văn. `400/2001–2004`, `404/3007` và `401/3008` được phân loại đúng. Chỉ `200/1000` với payload hợp lệ mới tạo phiên. |
| 2 | **Repository/cache** · Rà `AuthRepository.profile`, `AuthSession.loadProfile/check/close`, `SecureSessionStore.load/clear` và `nativeSession.ts`. Dùng cache RAM hiện có, mốc làm mới 5 phút và giới hạn giữ 24 giờ trong phiên còn hạn. Kiểm tra thứ tự lưu mốc foreground, ghi dấu đã đóng và xóa SecureStore. | Lỗi payload giữ bản hợp lệ gần nhất. `403/404` gỡ dữ liệu tương ứng. Logout, hết hạn, đổi tài khoản hoặc đổi nguồn không làm lộ dữ liệu phiên trước. Khởi động offline khôi phục được phiên còn hạn và hiển thị trạng thái chưa có dữ liệu khi cache RAM trống. |
| 3 | **State/logic** · Sửa `AuthSession.check/foreground` để mốc thời gian dùng kiểm tra hạn không lùi. Hiện `foreground()` có thể ghi mốc giờ tường thấp hơn mốc đã suy ra từ đồng hồ đơn điệu, dù vẫn nằm trong dung sai. Thêm test tái hiện. Dùng promise trì hoãn để rà `start`, `login`, `loadProfile` và `close`. | Foreground lặp lại không kéo dài hạn phiên. Double-submit chỉ tạo một login. Phản hồi profile cũ, kể cả `401`, không ghi cache hay đóng phiên mới. Sau khi ghi được dấu đã đóng, khởi động lại vẫn về login dù bước xóa khóa bị gián đoạn. |
| 4 | **UI/navigation** · Sửa `Login` trong `mobile/src/App.tsx` để báo rỗng hoặc sai định dạng tại trường và giữ thông báo chung theo F01. Với `400/2004`, đánh dấu số điện thoại. Với lỗi BE không chỉ rõ trường, hiện lỗi ở form. Trang chủ hiển thị giờ tải khi dùng cache và trạng thái chưa có dữ liệu khi offline. Rà `useSession` và `AuthSession.openLink` với cold start, Back và liên kết đến muộn. | Form trống focus số điện thoại. Credential sai giữ số điện thoại, xóa mật khẩu và cho thử lại. Lỗi dịch vụ giữ dữ liệu nhập. Trang chủ đúng role, role lạ có lối đăng xuất. Liên kết cũ sau logout hoặc đổi phiên không mở dữ liệu riêng. |
| 5 | **Verification** · Chạy `npm.cmd test` trong `mobile/`, rồi `npm.cmd run check` khi có dependencies. Đối chiếu `AuthControllerTest` và `AuthServiceImplTest` trên môi trường JDK phù hợp. Chạy ma trận remote và thiết bị bên dưới khi đủ điều kiện. | Có kết quả riêng cho test tự động, mock trên thiết bị và remote trên thiết bị. Mỗi ca còn chờ ghi rõ điều kiện chạy. |

## 4. Ma trận nghiệm thu

| Nơi chạy | Ca và tiêu chí đạt |
|---|---|
| **Tự động · chạy được sau duyệt** | **TC3–4.** Bốn role seed và role lạ, `sub` khác `person_id`, số rỗng/sai định dạng không gửi HTTP. Kiểm tra `3007/3008`, `400`, `401` trên route riêng, `403/404`, `5xx`, timeout, JSON sai và mất mạng trước hoặc sau gửi. Xác minh thử lại được và không tạo phiên hoặc ghi nhầm cache khi lỗi. |
| **Tự động · vòng đời và TC5** | Slow và gửi hai lần, restore offline trong TTL và sau hạn, đổi giờ, profile trả muộn sau logout hoặc đổi tài khoản, cache quá hạn, SecureStore lỗi và thử dọn lại. Kiểm tra offline logout không gửi hay xếp hàng revoke, online logout chỉ thử một lần và lỗi revoke không cản dọn cục bộ. |
| **Backend QA · chờ môi trường** | Cần origin truy cập được, DB/Redis và tài khoản QA của bốn role, gồm tài khoản không tồn tại và tài khoản không hoạt động. Xác minh response thật, profile đúng chủ và token đã logout bị từ chối ở route riêng. Test controller dùng security chain riêng và mock service, nên ca này cần backend tích hợp. `pom.xml` yêu cầu Java 25, máy khảo sát hiện báo Java 23. |
| **iPhone thật và Android thật · chờ bản cài và máy** | Trên từng máy chạy **Login → Trang chủ theo role → Cài đặt → Đăng xuất**. Thử xoay, background/foreground trong lúc login chậm, bấm hai lần, cold start offline trong và ngoài TTL, logout ở chế độ máy bay rồi kill/mở lại, mở liên kết cũ, thử Back trên Android và nối mạng lại. Kiểm tra cache có giờ tải trong phiên và màn đăng nhập sau logout. Ghi riêng kết quả mock và remote. |
| **Thông báo cũ · phụ thuộc đầu vào F21** | Dùng URL QA để kiểm ngay cổng phiên của F01. Ca bấm thông báo hệ điều hành cũ trên hai máy cần thông báo thật đã được cấp cho bản QA. Ghi riêng ca này nếu còn chờ. Kiểm thử gửi push và tháo binding thuộc F21. |

## 5. Điều kiện hoàn thành và phê duyệt

Sau triển khai, ghi đúng một dòng `F01 · auth-login` trong [CHECKPOINTS.md](D:/Downloads/code_D_disk/dr_mayday_app/drmaydayfe/CHECKPOINTS.md), theo bốn cột **Feature**, **Trạng thái**, **Đã làm và xác minh**, **Còn lại**. Bằng chứng gồm build, thiết bị/OS, role QA, nguồn dữ liệu, trạng thái mạng và kết quả mong đợi/thực tế. Dùng **Chờ kiểm thử** khi các sửa đổi và kiểm tra khả dụng đã xong nhưng còn ca backend, thiết bị hoặc thông báo cũ. Dùng **Hoàn thành** khi đạt các tiêu chí F01 trên cả hai máy.

Quyết định cần xác nhận ở lượt này là **duyệt kế hoạch F01**. Dừng tại đây để chờ duyệt.