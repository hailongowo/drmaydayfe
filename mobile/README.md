# DrMayDay mobile

Ứng dụng Android và iOS dùng Expo Router trong Expo Go SDK 58. Màn gốc T tải cấu hình công khai A54 khi mở và khi ứng dụng trở lại foreground. Chỉ hiển thị trạng thái tải. Chưa mở đăng nhập hay chọn dấu hiệu.

## Cài và chạy

Cần Node 24 từ 24.3 hoặc Node 22 từ 22.13, npm đi kèm và [Expo Go hỗ trợ SDK 58](https://expo.dev/expo-go). Trên iPhone kiểm tra [lịch sử App Store](https://apps.apple.com/us/app/expo-go/id982107779), bản 58.0.8 đã ghi nhận SDK 58. Kiểm phiên bản thực ở khu vực của máy.

PowerShell tại gốc repo, dùng npm.cmd và npx.cmd nếu execution policy chặn script PowerShell.

```powershell
Set-Location mobile
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
notepad .env.local
npm start
```

`npm start` chạy `npx expo start --go --lan`. Đăng nhập cùng tài khoản Expo trên CLI và Go nếu được yêu cầu. Android dùng Scan QR trong Go, iPhone dùng Camera. Cho phép Local Network trên iOS. Máy và host cùng LAN tin cậy, không bật client isolation. Chỉ mở firewall cho mạng thử và cổng cần thiết, mặc định TCP 8081 cho Metro, 8080 cho API. Nếu Metro dùng cổng khác, theo QR mới. Khi đổi biến dừng Metro và khởi động lại, dùng `npm start -- --clear` nếu còn cache.

### Biến công khai

Chỉ dùng .env.local hoặc biến tiến trình. EXPO_PUBLIC được đóng vào bundle, tuyệt đối không đặt khóa, mật khẩu hay token. Chọn EXPO_PUBLIC_APP_ENV là development, staging hoặc production. Đặt EXPO_PUBLIC_API_BASE_URL là origin HTTP(S) gồm scheme, host, port nếu cần. Bỏ slash cuối, không có userinfo, path /api/v1, query hay fragment. Khi để trống hoặc sai, màn vẫn mở và báo cấu hình.

| Đích | Giá trị cho máy chạy API mặc định |
| --- | --- |
| Android Emulator chuẩn | `http://10.0.2.2:8080` |
| iOS Simulator trên cùng Mac | `http://127.0.0.1:8080` |
| Android và iPhone thật, Simulator khi API trên máy khác | Lấy IPv4 LAN của host bằng `ipconfig`, dùng địa chỉ đó và port thực. Kiểm Spring lắng nghe trên giao diện LAN. localhost trỏ về thiết bị. |
| staging và production | Dùng hai origin HTTPS riêng được vận hành cấp. Thiếu thì để trống. Không tự chuyển sang development. |

HTTP chỉ dùng trên mạng development cô lập với dữ liệu thử. Nếu ATS hay chính sách cleartext chặn, dùng HTTPS có chứng thư được thiết bị tin cậy qua proxy đã duyệt. Không tắt TLS. Không thử trên production. Kiểm riêng kết nối API và Metro.

## Backend Java

Từ gốc repo trong terminal riêng, cần Docker Engine, JDK 25, JAVA_HOME và PATH đúng JDK. Dùng Maven Wrapper 3.9.16. Cấp biến riêng theo [mẫu backend](../backend/.env.example) và [cấu hình Spring](../backend/src/main/resources/application.yml). Đặt DB_NAME, DB_USER, DB_PASSWORD, DB_URL, REDIS_HOST, REDIS_PORT, JWT_SECRET trong môi trường host phù hợp với Compose. Maven không tự nạp .env của Compose. Với DB mặc định dùng `jdbc:postgresql://localhost:5433/drmayday`, Redis localhost cổng 6379. Không đưa biến backend vào mobile.

```powershell
Set-Location backend
java -version
.\mvnw.cmd -v
docker compose config --services
docker compose up -d postgres redis
docker compose ps
.\mvnw.cmd spring-boot:run
```

Chỉ dùng DB thử biệt lập. Giữ Postgres và Redis ngoài phạm vi truy cập LAN bằng firewall. Compose nạp sql/init.sql khi volume PostgreSQL 16 trống. Spring dùng ddl-auto none. Nếu thiếu schema, kiểm tra với chủ DB, không reset volume. Có thể dùng `docker compose up -d --build` thay cho JVM host khi đã cấu hình môi trường container riêng, gồm DB nội bộ và MinIO. Không chạy song song hai cách.

Spring mặc định cổng 8080 (SERVER_PORT, hoặc APP_HOST_PORT nếu chạy Compose app). Đường dẫn API bắt đầu bằng /api/v1. Từ terminal khác kiểm tra GET công khai A54 theo [hợp đồng](../backend/API_SPECIFICATION.md), mong đợi HTTP 200. Lệnh sau chỉ in mã trạng thái.

```powershell
curl.exe -sS -o NUL -w "%{http_code}" http://127.0.0.1:8080/api/v1/triage/red-alert/config
```

## Cấu trúc và kiểm tra

- src/app chứa Stack và route index. src/features/triage chứa BootstrapScreen và smoke test. src/core/config đọc môi trường. Alias @/* ánh xạ src/* trong TypeScript, Metro và Jest.
- test/setup.ts mô phỏng safe area trong Jest. scripts/format.mjs dùng formatter TypeScript của workspace cho TS, TSX và JS. Chạy `npm run format` để sửa.
- src/core/http chứa registry, decoder, raw transport và client nhận port phiên. src/core/query giữ cache trong RAM và phân trang A71/A95. Khi kết thúc phiên phải gọi client.clear() để hủy request và xóa cache.

```powershell
npm run lint
npm run typecheck
npm run format:check
npm test -- --runInBand
npm ls --all
npx expo install --check
npx --yes expo-doctor@1.21.9
git diff --check
```

Smoke test dùng fetch của Node, chạy riêng trên Java development đã được phép. Đặt TEST_API_ORIGIN trong tiến trình PowerShell chỉ tới origin thử nghiệm đã xác nhận. Lấy phiên bản đối chiếu từ cùng máy chủ và chỉ gọi GET công khai.

```powershell
$env:EXPO_PUBLIC_APP_ENV = 'development'
$env:EXPO_PUBLIC_API_BASE_URL = $env:TEST_API_ORIGIN
$env:TEST_TRIAGE_VERSION = (Invoke-RestMethod "$env:TEST_API_ORIGIN/api/v1/triage/red-alert/config").data.questionnaire_version
npm run test:integration -- --runInBand
```

## Kiểm chứng P11 và P12

Ngày 14/12/2026, Windows, thay đổi trên nền 15ed9ac. Node 24.12.0, npm 11.6.2. Template expo-template-default 58.0.39 tách trong thư mục tạm, giữ entry và tsconfig, bỏ demo. Bản chính xác trong [lockfile](package-lock.json).

| Nhóm | Phiên bản đã thử |
| --- | --- |
| Runtime | Expo 58.1.3, RN 0.88.2, React 19.3.0, expo-router 58.1.0 |
| Native | expo-constants 58.0.16, expo-linking 58.0.17, expo-status-bar 58.0.6, safe-area-context 5.11.1, screens 4.31.0 |
| Peer theo manifest | gesture-handler 3.3.0, reanimated 4.7.1, worklets 0.13.0. React DOM 19.3.0 cho peer Radix và @react-native/metro-config 0.88.2 cho tooling. Không có target web. |
| Công cụ | TypeScript 6.0.3, @types/react 19.3.3, ESLint 9.39.5, eslint-config-expo 58.0.4 |
| Test | jest-expo 58.0.16, Jest 30.5.2, @types/jest 30.0.0, @testing-library/react-native 14.1.1, test-renderer 1.0.0 |

| Kiểm tra | Kết quả |
| --- | --- |
| P11 npm ls và expo install --check | PASS sau căn chỉnh peer. Lint, typecheck, format và Jest chưa có ở P11, đã chạy lại tại P12. |
| P12 cài sạch npm ci, npm ls --all, expo install --check, Doctor | PASS, 20/20 Doctor. Jest 30.4.2 ban đầu lệch yêu cầu ~30.5.2. |
| P12 thử lỗi tạm | PASS. TS2322 trả 2 và no-explicit-any trả 1. Đã xóa file thử. |
| Q và format:check | PASS. 18 test trong 2 suite, gồm render Text async và kiểm tra môi trường. |
| G trên AVD Pixel 8 Android 16 API 36, Expo Go 58.0.6 | PASS qua ADB reverse cổng 8081. Đọc được tiêu đề, trạng thái khi thiếu biến và khi development hợp lệ. Xoay ngang 2400×1080 giữ nội dung. |
| Bundle Metro Android và iOS | PASS HTTP 200 cả hai. |
| npm audit | FAIL, 22 cảnh báo moderate, 0 high/critical. Theo dõi cập nhật Expo và Jest tương thích. Không ép hạ Expo 52 hoặc Jest 30.4.2. ESLint 9 đã hết hỗ trợ, cần xem lại khi nâng stack. |
| A54 trên host qua địa chỉ Wi-Fi | PASS HTTP 200 sau khi bật Docker Desktop và build lại Dockerfile từ source trên nền 15ed9ac. Image cũ trả 401. Dùng Java 25 trong container, PostgreSQL 16 và Redis 7 biệt lập, chỉ publish API trên IP Wi-Fi. |
| iPhone 15 Pro Max 256 GB | PASS theo xác nhận của người dùng. Mở ứng dụng và xoay màn hình trên iOS 27.2.1, Expo Go Client 58.0.8, SDK 58.0.0. |
| A54 từ iPhone qua LAN | PASS theo xác nhận của người dùng khi mở trực tiếp URL và nhận mã 1000. Kiểm tra qua ứng dụng thuộc P23. |
| Android Emulator qua LAN | PASS trên Pixel 8 Android 16 API 36, Expo Go 58.0.6 có sẵn. Mở URL exp:// của Metro qua ADB, kiểm tra màn DrMayDay ở 1080×2400 → 2400×1080 → 1080×2400. Trạng thái development và địa chỉ API hợp lệ vẫn hiển thị. |
| A54 từ Android Emulator | PASS khi gọi GET từ shell Android qua LAN, HTTP 200, code 1000 và có data. Chưa gọi từ mã ứng dụng. |
| Android thật | SKIPPED theo yêu cầu người dùng cho P11 và P12. Dùng kết quả AVD cho đợt khởi tạo này. |

### Kết quả nghiệm thu

P11 và P12 đạt trạng thái COMPLETED theo phạm vi kiểm thử đã thống nhất cho Phase 1.

## Kiểm chứng P21 đến P23

Ngày 14/12/2026, trên nền 9ccd4fd. Người dùng xác nhận dùng Android Emulator cho mọi bước Android. Không suy rộng kết quả máy ảo sang phần cứng thật.

| Kiểm tra | Kết quả |
| --- | --- |
| P21 | 67 test qua, gồm origin, 46 thao tác đối chiếu phụ lục và API Specification, HTTP, auth, mã chuỗi, thiếu data, Void, list, binary và số không an toàn. |
| P22 | 78 test qua. Hai subscriber dùng một GET, hủy khi hết subscriber, đổi chủ hoặc xóa phiên chặn kết quả cũ, mất phản hồi PUT chỉ gửi một lần. Đã thử phân trang A71/A95. |
| P23 trên host | Lint, typecheck, format:check, 80 test trong 5 suite, expo install --check và git diff --check qua. Smoke test riêng qua trên Java thử nghiệm, HTTP 200, code 1000, phiên bản trùng lần đọc trực tiếp và đủ bốn khóa A56 duy nhất. Metro trả HTTP 200 cho Android và iOS. |
| AVD Pixel 8, Android 16 API 36, Go 58.0.6 | T tải thành công. Tắt Wi-Fi và dữ liệu di động, xác minh mất đường tới API, đưa ứng dụng về nền rồi mở lại thấy lỗi an toàn. Bật lại mạng và mở lại thấy tải thành công. |
| iPhone 15 Pro Max, iOS 27.2.1, Go 58.0.8 | Người dùng xác nhận tải thành công. Lần đầu mất mạng còn hiện trạng thái tải. Sau khi giới hạn cả thời gian chờ fetch và đọc body, người dùng xác nhận hiện lỗi trong 20 giây khi tắt Wi-Fi và dữ liệu di động. |

Trên thiết bị, trạng thái thành công yêu cầu đúng HTTP, code, phiên bản không trống và bộ khóa hợp lệ. So khớp giá trị phiên bản trực tiếp chỉ chạy trên host. Không hiển thị hay ghi payload. Gói sàng lọc được duyệt và luồng chọn dấu hiệu thuộc P43.
