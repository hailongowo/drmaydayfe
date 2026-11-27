# Phiên đăng nhập, dữ liệu offline và thông báo trên thiết bị thật

Các hành vi FE dưới đây là quyết định thiết kế đề xuất cho IT4788. Thời hạn JWT, HTTP và quy tắc RBAC được đối chiếu với [cấu hình backend](../backend/src/main/resources/application.yml), [mã xác thực](../backend/src/main/java/com/example/drmayday/features/auth/) và [chuỗi lọc bảo mật](../backend/src/main/java/com/example/drmayday/features/security/). [Ma trận nghiệm thu](00-overview.md) · [Danh mục API](01-api-gap-and-mock-strategy.md)

## 1. Đăng nhập và vòng đời phiên

1. Mở app → cho phép đi vào sàng lọc công khai. Với route riêng tư, đọc session từ Keychain (iOS) hoặc vùng lưu trữ mã hóa bằng khóa trong Android Keystore. Chỉ khôi phục nếu tài khoản, khóa cache, thời hạn token và thế hệ phiên hợp lệ. Khi đồng hồ không đáng tin sau khi thay đổi giờ, yêu cầu xác thực online trước khi mở dữ liệu y tế.
2. Đăng nhập thật cần mạng. Gửi JSON `{"phone":"0900000000","password":"mat-khau-gia-lap"}` tới `POST /api/v1/auth/login`. Chuẩn hóa khoảng trắng ngoài số điện thoại, giữ nguyên mật khẩu. DTO nhận tiền tố 0 hoặc +84 rồi chín chữ số. Mã HIS, email và ngày sinh không phải credential của endpoint này. Mục email trong 1.pdf tr. 11 là một gap với luồng thật.
3. Khi HTTP 200/code `1000`, đọc `data.token`, `data.user_info.{user_id,full_name,phone,role_id}`. Lưu atomically phiên và khóa cache trước khi chuyển trang. Đọc claim `role` để chọn shell, claim `sub` là **account ID**, `exp` là giây Unix. So khớp `sub` với user_id. Dùng API profile lấy person_id. Role lạ → trang giới hạn và logout. Role ID số phụ thuộc dữ liệu triển khai. Chỉ BE quyết định quyền truy cập.
4. Interceptor gắn `Authorization: Bearer <JWT>` cho route riêng tư. JWT access mặc định 3.600.000 ms, dùng `exp` thực tế khi tính hạn. Cấu hình có `refresh-token-expiration-ms` nhưng login chỉ cấp một token, controller chưa có refresh. Hết hạn lúc online hoặc offline → khóa cache, yêu cầu đăng nhập lại, không tự phát lại thao tác ghi.
5. Khi mở lại từ nền, kiểm tra phiên trước khi khôi phục navigation, draft hoặc deep link. Một lỗi phiên chỉ tạo một chuyển hướng dù nhiều request nhận 401. Xử lý 401 login/sai mật khẩu ngay tại form. Bỏ kết quả từ request thuộc thế hệ phiên trước.
6. Khôi phục mật khẩu qua SMS: forgot-password → reset-password (phone, reset_token, new_password, confirm_password). Mã do BE sinh sáu chữ số, TTL mặc định năm phút trong Redis. Đổi mật khẩu cần phiên, current_password và hai trường mật khẩu mới khớp nhau. Sau đổi/reset thành công BE tăng phiên bản token của tài khoản, đổi mật khẩu còn thu hồi token hiện tại. Quay lại login, xóa credential và khóa cache cũ. Tránh log OTP, mật khẩu, JWT, số điện thoại, ảnh hoặc nội dung bệnh án.

### Logout trong và ngoài mạng

| Thời điểm | Thao tác và hậu điều kiện |
|---|---|
| Người dùng nhấn logout | Chặn điều hướng riêng tư, tăng thế hệ phiên, hủy request/subscription, dừng đồng bộ. Ghi dấu phiên đã đóng trước khi bắt đầu dọn để nếu app bị kill giữa chừng, lần khởi động sau tiếp tục dọn. |
| Có kết nối | Có thể dùng token trong bộ nhớ cho một lần `POST /api/v1/auth/logout` với timeout ngắn. Backend blacklist `jti` trong Redis đến `exp`. Dọn local ngay cả khi 401, 500 hoặc timeout. Backend hiện chưa tháo liên kết FCM trong AuthServiceImpl. |
| Đang mất mạng | Hoàn tất logout ngay trên máy. Hủy khóa mã hóa, token, cache, draft, file ảnh tạm, thumbnail, thông báo đã hiển thị và đích deep link; xóa back stack. Khởi động lại, nút Back hay nối mạng đều phải giữ trạng thái đã đăng xuất. Không giữ JWT để gửi lại. Token trên máy chủ có thể còn hiệu lực đến hạn. |
| Nối lại / đổi tài khoản | Request cũ không được ghi cache vào phiên mới. Đăng ký lại binding cho thiết bị khi có phiên hợp lệ, ràng buộc một installation với chủ hiện hành. API gỡ binding là gap. Cho đến khi BE hỗ trợ, push trên màn khóa chỉ chứa thông điệp chung; trước khi hiện nội dung hoặc mở đích phải xác thực lại quyền. |

## 2. Quyền và định danh

`SecurityConfig` cho phép namespace auth đi qua bộ lọc URL nhưng change-password còn có kiểm tra method, logout kiểm tra token trong service. API admin và thay đổi cơ sở yêu cầu ADMIN. `UserPrincipal.create` chỉ tạo một authority `ROLE_` + role viết hoa. Seed `bac_si` trở thành `ROLE_BAC_SI`. Các controller findings/vital-signs/lesion-details lại dùng tên tiếng Anh. GET quyền của role đã xác thực không có nghĩa mọi quyền động trong 1.pdf đã được enforce theo endpoint.

| Ranh giới | FE và hành động BE cần đồng bộ |
|---|---|
| Tài khoản, người, hồ sơ | Dùng `user_id` để phân vùng session, `person_id` cho người, `his_code` cho mã HIS, `record_id` cho bệnh án và `exam_id/phien_kham_id` cho lần khám. Một người có nhiều phiên. Một số service (bệnh án, đơn, xét nghiệm) so ID bệnh nhân với subject tài khoản. Kiểm thử có account_id khác person_id; BE phải resolve qua tài khoản → người trước khi dùng dữ liệu thật. |
| Bác sĩ được phân công | 1.pdf tr. 20 yêu cầu bác sĩ chỉ xem hồ sơ được giao. Các guard role ở controller và thao tác đọc danh sách chưa chứng minh kiểm soát phân công. Chỉ hiện thao tác được phép; BE phải kiểm quyền theo đối tượng cho cả list/detail/write trước nghiệm thu bảo mật. |
| Bệnh nhân tự khai | Cấp một port riêng cho câu trả lời tự khai. Có 403 khi ghi chẩn đoán chuyên môn là kết quả đúng của phân quyền. Giữ draft đúng chủ, không đổi role, tạo JWT test hay thử API admin từ app. |
| Phạm vi dữ liệu | Theo Data Dictionary tr. 1, bảng ánh xạ `patient_uuid`–PII (AES-256) thuộc hệ thống bệnh viện. Không phát sinh bảng đối chiếu định danh trong telemetry hay gửi A1 sang AI. Cache hoạt động lâm sàng được mã hóa, tách tài khoản + môi trường, loại khỏi cloud backup. |
| Công cụ dev | DevAuthController có route cấp token thử, không thấy giới hạn profile trong class. Loại khỏi bản phục vụ thật ở BE/gateway, release mobile chỉ dùng login. SQL và file HTTP minh họa không phải nguồn credential của app. |

## 3. Chính sách cache, nháp và đồng bộ

Đề xuất sau đáp ứng TC6 và 1.pdf tr. 19. Cache entry lưu version schema, chủ, vai trò, môi trường, feature/source, resource ID, filter/page, fetchedAt và lastVerifiedAt. Đọc trong phiên hợp lệ theo **stale-while-revalidate**: hiển thị bản đã tải với thời điểm → khi online tải mới → thay atomically cả dữ liệu và metadata. Kết nối mạng do hệ điều hành báo chỉ là tín hiệu để thử. Một request timeout cũng phải xử lý được ngoại tuyến.

| Loại | TTL trước khi làm mới / giới hạn giữ đề xuất | Khi mất mạng |
|---|---|---|
| Mẫu phiếu và danh mục không có PII | 24 giờ / 7 ngày, khóa theo template_id + version | Mở được mẫu đúng phiên bản. Khi mẫu đổi, giữ draft cũ để đối chiếu câu hỏi, không tự đổi ID câu trả lời. |
| Hồ sơ cá nhân, lịch sử trả lời, đơn, xét nghiệm, nhật ký đã mở | 5 phút / 24 giờ và chỉ trong phiên còn hiệu lực | Hiện bản cuối, giờ tải, nhãn “Đang xem bản đã lưu”. Hết giới hạn giữ hoặc chưa tải → “Chưa có dữ liệu trên thiết bị”, có nút thử lại; phân biệt với danh sách server trả rỗng. |
| Danh sách theo trang | 5 phút / 24 giờ, cùng khóa lọc/sort, từng trang độc lập | Chỉ hiện các trang đã tải. Trang kế chưa tải không đồng nghĩa hết kết quả. Sau refresh đầu trang, loại trang cũ nếu tập dữ liệu đã đổi. |
| Nháp biểu mẫu/nhật ký | Mã hóa theo account, record, exam, version, ngày ghi và local draft ID; giữ đến khi gửi, loại bỏ hoặc logout, tối đa 24 giờ theo đề xuất | Autosave phần đã nhập, phân biệt “Nháp trên máy” và “Đã gửi”. Đọc lại đúng draft sau xoay/kill. Chụp ảnh tạm trong app-private storage, xóa sau upload xác nhận hoặc logout. |
| Bước 0 và màn công khai | Nội dung đã duyệt đóng gói cùng bản build, có version | Dùng ngay, không yêu cầu cache cá nhân, đăng nhập hay chờ câu trả lời mạng. |

**Mất mạng trong lúc ghi.** Khóa double-submit theo thao tác. Trước khi gửi thì giữ draft. Nếu mất phản hồi sau khi đã gửi thì đánh dấu “Chưa xác nhận”, tra cứu lại theo khóa tài nguyên hoặc chu kỳ/ngày. Chỉ thử lại sau khi xác định server chưa ghi. Với endpoint chưa có khóa đối soát, yêu cầu người dùng kiểm tra trạng thái khi online; không tự lặp POST. Không xếp hàng tự động cho kê đơn, chẩn đoán hoặc xóa. Khi 409 do đã có điểm trong ngày, tải bản ghi hiện hành rồi cho xem. Sau 403/404 xác nhận mất quyền/tài nguyên, vô hiệu hóa bản cache tương ứng. Mỗi lần đổi tài khoản tạo khóa và namespace mới.

**Năm trạng thái dùng chung.** Loading chỉ che vùng chưa có dữ liệu. Populated hiển thị dữ liệu và thời điểm. Empty hiển thị bước tiếp phù hợp khi server xác nhận rỗng. Error giữ dữ liệu/form hợp lệ, hiển thị lỗi cạnh field hoặc nút thử lại. Offline (Cached) hiển thị bản đã tải và hạn chế thao tác cần mạng. Không dùng giá trị 0 thay cho số đo thiếu; cùng quy tắc cho danh sách kết quả xét nghiệm.

## 4. HTTP, lỗi và khôi phục UI

Mỗi repository đọc cả HTTP và `code` dạng chuỗi, chỉ đánh dấu đã lưu sau 200/1000 hoặc 201/1001 thích hợp. Chấp nhận thiếu thuộc tính `data` với thao tác trả Void. Lỗi transport/JSON không hợp lệ phải có nhánh báo lỗi riêng. Nguồn mã thực là [ErrorCode](../backend/src/main/java/com/example/drmayday/common/exception/ErrorCode.java) và [GlobalExceptionHandler](../backend/src/main/java/com/example/drmayday/common/exception/GlobalExceptionHandler.java).

| Tình huống | Phản hồi trên app |
|---|---|
| Rỗng hoặc SĐT không hợp lệ | Chặn gửi, đánh dấu trường, “Nhập số điện thoại”, “Nhập mật khẩu” hoặc “Số điện thoại không hợp lệ”. HTTP 400/2001, 2004 map về form. |
| 401/3008 hoặc 404/3007 trong login | “Số điện thoại hoặc mật khẩu chưa đúng”. BE dùng 3008 cho cả tài khoản không hoạt động; giữ số điện thoại và cho nhập lại mật khẩu. |
| 401/3001, 3002, 3003 trên route riêng | Token sai/bị thu hồi, hết hạn, hoặc thiếu. Kết thúc quyền truy cập phiên, về login một lần. Tách khỏi lỗi credential của form. |
| 400/2002, 2003 | Sai kiểu hoặc giá trị. Kiểm tra chuỗi ngày, enum, cặp field điều kiện. DTO sai kiểu trong JSON có thể nhận 2003. Handler thường chỉ trả lỗi đầu; FE validate tất cả field hiển thị. |
| 403/3102, 3106 | “Bạn không có quyền thực hiện thao tác này”. Chặn mở chi tiết từ push/cache. 3102 có thể là thông điệp chung cho method bị từ chối. |
| 404/2006, 4001, 5008, 8104 | Phân biệt không tìm thấy tài nguyên, hồ sơ, phiên hoặc kết quả. Quay lại danh sách hoặc cho nhập kết quả nếu có quyền. |
| 409/4006, 4007 hoặc trùng khóa | Hiện bản ghi hiện có/phụ thuộc, giữ form. Các mã nghiệp vụ cụ thể ưu tiên trước lỗi chung. |
| 5xx/9999, mất mạng, timeout | Cho tải lại dữ liệu đọc. Với mutation, áp dụng đối soát ở §3. Offline login phải báo cần kết nối, không kiểm tra mật khẩu từ cache. |

## 5. Push và điều hướng

Tài liệu 1.pdf tr. 19, 21 và 10.pdf dùng Firebase Cloud Messaging. Bốn API hộp thư/token hiện là [MISSING]. Cùng một NotificationRepository cho push đến trực tiếp và thao tác inbox. `POST /api/v1/notifications/token` đề xuất dùng `fcm_token,device_type` (ios/android), xác định chủ từ JWT. Token thiết bị khác access token. Gửi lại khi login, quyền hoặc token thay đổi; upsert theo installation/token để tránh bản ghi trùng. Đăng ký thất bại không được chặn sử dụng app.

- iOS cần định danh ứng dụng và provisioning hỗ trợ Push Notifications, đăng ký remote notification, APNs kết nối với dự án FCM đúng môi trường. Android cần đúng application ID, cấu hình client FCM, kênh thông báo và xử lý quyền runtime trên phiên bản yêu cầu. Người dùng từ chối vẫn có hộp thư khi online; có lối tới cài đặt nếu muốn bật.
- Đề xuất payload chỉ chứa `notification_id`, `type`, `reference_id` và nội dung chung; không đưa chẩn đoán, tên bệnh nhân hay token vào phần hiển thị trên màn khóa. Cặp type/id dẫn tới một route được phép. Thông báo đến lúc mở app → banner trong app; khi ở nền → hệ điều hành hiển thị; bấm khi app đóng → khôi phục phiên trước rồi tải tài nguyên. Dedupe theo ID khi cùng sự kiện tới qua push và inbox.
- Mở đúng tin → đánh dấu đọc (map chuỗi “0”/“1” theo schema), tải lại khi lỗi. Nếu hai thiết bị dùng chung một tài khoản, logout máy A chỉ tháo binding của A. Nếu offline hoặc thiếu binding server, xác thực lại trên mỗi lần mở; không lộ cache của người trước. Tin đến khi mất mạng có thể tới muộn, refresh inbox khi reconnect.
- Hai bài test độc lập: mock API kiểm tra UI token/inbox/đọc/xóa; gửi từ FCM/APNs thật sang điện thoại kiểm tra TC7. Trigger từ cập nhật đơn, xét nghiệm và lịch hẹn cần dịch vụ gửi phía BE; FE không giữ khóa gửi của nhà cung cấp.

## 6. Cấu hình thiết bị và biên bản nghiệm thu

| Cấu hình | Quy ước thực hiện |
|---|---|
| API | Cấu hình base URL theo môi trường. `application.yml` mặc định 8080. Điện thoại truy cập hostname HTTPS của máy chủ hoặc địa chỉ LAN có thể định tuyến ở dev. `localhost` trên máy thật là chính điện thoại. Thử login và đọc profile từ cả Wi-Fi lẫn mạng di động nếu môi trường cho phép. Không tắt xác minh TLS toàn ứng dụng. |
| iOS | Build ký bằng team/provisioning phù hợp bundle ID, cài lên iPhone; khai báo mục đích camera/thư viện, quyền push. Nếu dev dùng LAN, cấu hình truy cập mạng cục bộ phù hợp. Kiểm tra foreground/background, cold launch, xoay hoặc thay đổi kích thước chữ. |
| Android | Build APK kiểm thử ký, cài trên Android thật, dùng cùng môi trường API/FCM. Kiểm tra quyền Internet, camera/thư viện đúng luồng, kênh push và quyền thông báo; thử Back, kill/relaunch, đổi mạng và xoay khi đang nhập form. |
| Tham số bản build | `environment`, `apiBaseUrl`, cấu hình FCM theo nền tảng, nguồn remote/mock từng feature. Không phân phối cấu hình mock cùng dữ liệu thật; hiện môi trường demo trong bản QA. Framework/build commands được chốt cùng lựa chọn stack. |
| Bằng chứng | Với mỗi dòng TC1–TC7 ghi thiết bị, bản OS/build, account/role giả lập, nguồn dữ liệu, trạng thái mạng, bước làm, kết quả mong đợi/thực tế. Đính kèm ảnh hoặc log đã khử danh tính. Thử nhận push trên thiết bị A sau logout, trên thiết bị B còn phiên và sau đổi tài khoản. |

Điều kiện hoàn thành TC5/6 là kiểm tra cả cold start sau khi tắt mạng. Điều kiện hoàn thành TC7 là có bản tin đến thiết bị qua hạ tầng thật. Giai đoạn khảo sát này đặc tả các phép thử; kết quả chạy thiết bị được ghi khi có bản cài mobile.
