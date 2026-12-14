# DrMayDay mobile

Ứng dụng Android và iOS dùng Expo Router trong Expo Go SDK 58. Màn T tải A54 khi mở và khi trở lại foreground. Bác sĩ đăng nhập từ lối nhân viên, bệnh nhân qua sàng lọc và gắn lượt đúng chủ. Tab Tài khoản có [hồ sơ cá nhân F14](#kiểm-chứng-p51) và Đăng xuất. P43 và P51 chưa nghiệm thu.

## Cài và chạy

Khi kiểm thử luồng cần đăng nhập, lấy định danh và mật khẩu đúng vai trò QA từ [danh sách tài khoản kiểm thử](../docs/frontend-architecture/usable_accounts.txt). Nhập trực tiếp trên app hoặc cấp qua biến riêng của tiến trình integration/E2E. Không ghi giá trị vào EXPO_PUBLIC, lịch sử lệnh, log hoặc biên bản.

Đến hết P71, agent tự chạy backend trên Docker Desktop và ứng dụng trên Android Emulator (AVD) qua [Expo Go SDK 58](https://expo.dev/expo-go). Không cần điện thoại hay QR. Dùng Node 24 từ 24.3 hoặc Node 22 từ 22.13, npm và Android SDK. Các khối bên dưới dùng PowerShell từ gốc repo trong các terminal riêng. Dùng npm.cmd và npx.cmd nếu PowerShell chặn script.

### Backend Java

Kiểm tra Docker Desktop cục bộ bằng `docker info`. Nếu chưa chạy, agent chạy `docker desktop start` hoặc mở Docker Desktop từ Windows rồi chờ engine sẵn sàng. Xác nhận Docker context cục bộ, đúng stack thử và [biến backend](../backend/.env.example) riêng trước khi chạy. Nếu có stack QA đang chạy, dùng lại đúng project và cấu hình cổng của nó. Không ghi đè cấu hình, chạy JVM host song song hay xóa volume.

Ví dụ dưới dùng cổng mặc định và bucket drmayday. Chỉ dùng với DB thử biệt lập. Giới hạn các cổng trên loopback đến hết P71. Nếu đã cấu hình khác, giữ cổng và bucket thực ở tất cả các bước. DB_URL trong container phải trỏ postgres:5432.

```powershell
Set-Location backend
$env:DB_HOST_PORT = '127.0.0.1:5433'
$env:REDIS_HOST_PORT = '127.0.0.1:6379'
$env:MINIO_CONSOLE_HOST_PORT = '127.0.0.1:9001'
$env:MINIO_API_HOST_PORT = '127.0.0.1:9000'
$env:APP_HOST_PORT = '127.0.0.1:8080'
$env:MINIO_PUBLIC_ENDPOINT = 'http://10.0.2.2:9000'
$env:MINIO_PUBLIC_URL_PREFIX = "$env:MINIO_PUBLIC_ENDPOINT/drmayday"
docker compose config --services
docker compose up -d --build app
if ($LASTEXITCODE) { throw 'Không khởi động được Compose' }
docker compose ps
```

Kiểm app, postgres, redis và minio. Đợi API sẵn sàng bằng GET công khai A54 theo [hợp đồng](../backend/API_SPECIFICATION.md). Chỉ in kết quả kiểm tra. Nếu lỗi, xác minh cổng, trạng thái dịch vụ và schema trước khi chạy G. Không thay bằng API giả hay môi trường từ xa.

```powershell
$ready = $false
foreach ($attempt in 1..30) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop -Uri 'http://127.0.0.1:8080/api/v1/triage/red-alert/config'
    $config = $response.Content | ConvertFrom-Json -ErrorAction Stop
    $ready = $response.StatusCode -eq 200 -and $config.code -eq 1000 -and $config.data.questionnaire_version
    if ($ready) { break }
  } catch { }
  Start-Sleep -Seconds 2
}
if (!$ready) { throw 'A54 chưa sẵn sàng' }
Write-Output 'A54 OK'
```

### Expo Go trên AVD

Agent dùng AVD đang chạy hoặc chọn máy từ `emulator -list-avds` và mở bằng `emulator -avd DrMayDay_API36` nếu có tên này. Đợi khởi động xong, kiểm Expo Go tương thích. Dùng serial emulator từ `adb devices`, không chọn điện thoại đang cắm USB. Ví dụ với Metro cổng 8081 và một AVD đã mở, chạy `npm ci` ở mobile khi cần cài dependency.

```powershell
Set-Location mobile
$env:EXPO_PUBLIC_APP_ENV = 'development'
$env:EXPO_PUBLIC_API_BASE_URL = 'http://10.0.2.2:8080'
adb devices
adb -e reverse tcp:8081 tcp:8081
npx expo start --go --localhost --port 8081
```

Từ terminal khác mở dự án bằng `adb -e shell am start -W -a android.intent.action.VIEW -d exp://127.0.0.1:8081 host.exp.exponent`. Khi có nhiều AVD thay `-e` bằng `-s SERIAL_AVD` trong cả hai lệnh. Kiểm T tải được A54 qua Go trước khi đăng nhập. ADB reverse chỉ chuyển tiếp Metro. API và MinIO dùng 10.0.2.2 để tới host. Sau khi đổi biến, khởi động lại Metro.

### QA cuối P72

Chỉ ở P72 mới dùng Android thật và iPhone thật. Trên LAN riêng đã duyệt, cho phép đúng hai máy truy cập Metro, API và MinIO API qua IP LAN của host. Cập nhật cổng publish, origin API và địa chỉ MinIO trước khi ký, giữ DB, Redis và console trên loopback. Từ mobile chạy `npm start` để mở Expo Go qua LAN, quét QR trên từng máy và cho phép Local Network trên iOS. Kiểm lại A54, M01–07 và toàn bộ AC theo [chiến lược kiểm thử](../docs/frontend-architecture/testing-strategy.md).

### Biến công khai

Tra cứu endpoint trên [Swagger UI của backend](http://160.191.46.107:8090/swagger-ui/index.html#/) theo [hướng dẫn đối chiếu API](../docs/frontend-architecture/api-integration-architecture.md#tra-cứu-api). Trang này dùng HTTP, không nhập token hoặc dữ liệu bệnh nhân. Không dùng URL Swagger UI làm `EXPO_PUBLIC_API_BASE_URL`.

Chỉ dùng .env.local hoặc biến tiến trình. EXPO_PUBLIC được đóng vào bundle, tuyệt đối không đặt khóa, mật khẩu hay token. Chọn EXPO_PUBLIC_APP_ENV là development, staging hoặc production. Đặt EXPO_PUBLIC_API_BASE_URL là origin HTTP(S) gồm scheme, host, port nếu cần. Bỏ slash cuối, không có userinfo, path /api/v1, query hay fragment. Khi để trống hoặc sai, màn vẫn mở và báo cấu hình.

| Đích | Giá trị cho máy chạy API mặc định |
| --- | --- |
| Android Emulator chuẩn | `http://10.0.2.2:8080` |
| Integration trên Windows | `http://127.0.0.1:8080` |
| P72 · Android thật và iPhone thật | Lấy IPv4 LAN của host bằng `ipconfig`, dùng địa chỉ đó và port thực. Kiểm Spring lắng nghe trên giao diện LAN. localhost trỏ về thiết bị. |
| staging và production | Dùng hai origin HTTPS riêng được vận hành cấp. Thiếu thì để trống. Không tự chuyển sang development. |

HTTP chỉ dùng trên mạng development cô lập với dữ liệu thử. Nếu ATS hay chính sách cleartext chặn, dùng HTTPS có chứng thư được thiết bị tin cậy qua proxy đã duyệt. Không tắt TLS. Không thử trên production. Kiểm riêng kết nối API và Metro.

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

Chạy integration trong terminal riêng tại mobile, trỏ tới cùng backend Docker Desktop đã kiểm tra. Chỉ dùng dữ liệu QA được phép vì một số ca có ghi. Không dùng origin host của Jest để khởi động Metro cho AVD.

```powershell
$env:TEST_API_ORIGIN = 'http://127.0.0.1:8080'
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

## Kiểm chứng Phase 3

Ngày 14/12/2026. Baseline chạy lại 80/80 test. Dùng Metro LAN của dự án đang chạy và Java thử nghiệm của P23.

### P31 · COMPLETED

- Lint, typecheck, format:check, 105 test trong 8 suite, integration A54 thật 1/1, expo install --check, npm ls --all, Expo Doctor 20/20 và git diff --check đều đạt.
- Hai GET 401 cùng dùng một A05. Đã thử đổi role, đổi chủ, timer, resume, lỗi mạng, xóa khi refresh, hỏng file và sai tag. Jest dùng AES-GCM của Node để thử adapter, A05 dùng fixture. Kho dùng SecureStore cho khóa và con trỏ, FileSystem cho ciphertext, Expo Crypto cho AES-GCM. Trước A05, xóa bản bền để tránh phát lại sau khi app chết. Gián đoạn lúc này cần đăng nhập lại.
- Pixel 8 AVD Android 16 API 36, Expo Go 58.0.6 hiện T tải thành công sau đa nhiệm. ADB xác nhận cờ SECURE và điểm giữa ảnh chụp đen. iPhone 15 Pro Max (iOS 27.2.1, Go 58.0.8 theo biên bản trước, người dùng xác nhận cùng máy) hiện thẻ trắng khi đa nhiệm và tải thành công khi trở lại. Dùng expo-screen-capture và lớp che React.
- Khôi phục sau kill với khóa native, A05 thật, KT3 và che màn có thông tin đăng nhập cần kiểm ở P33. Chỉ nhận PATIENT và DOCTOR cho đến khi kiểm chứng alias. Không suy rộng kết quả AVD sang máy Android thật.

### P32 · COMPLETED

- Lint, typecheck, format:check, 114 test trong 9 suite, integration A54 1/1, expo install --check và git diff --check đạt. Typed routes sinh bởi Metro. Render Expo Router với provider thật, fixture cây riêng trong Jest, mô phỏng useEffectEvent vì reconciler của test-renderer thiếu hook này. Kiểm quyền chéo, đích D/J, A và reset về T không còn Back.
- Cùng thiết bị P31. Intent ngoài vào /account và /records trên AVD vẫn chỉ hiện T. Người dùng xác nhận iPhone chỉ thấy trạng thái sàng lọc. Các tab riêng mới có tiêu đề. L và lối nhân viên thuộc P33, cổng N thật ở P43.

### P33 · COMPLETED

- Dùng cùng lệnh kiểm tra P23. Bộ integration bổ sung chỉ chạy khi có cả DR_TEST_LOGIN và DR_TEST_PASSWORD trong tiến trình thử nghiệm, APP_ENV công khai là development và origin trùng TEST_API_ORIGIN. Chỉ cấp thông tin của bác sĩ QA ngoài repo, không đưa vào ứng dụng, tệp .env hoặc EXPO_PUBLIC. Thiếu thông tin thì Jest bỏ qua ca đăng nhập, không tính là đạt.
- Đã tạo một bộ hồ sơ và tài khoản bác sĩ thử trên drmayday-ios-api theo ủy quyền riêng, không đổi backend hoặc quyền tài khoản sẵn có. Không đưa chức năng quản trị vào mobile. Danh sách chi nhánh trả HTTP 500 nên dùng chi nhánh từ hồ sơ nhân viên quản trị mẫu. Không lưu thông tin đăng nhập trong repo.
- Lint, typecheck, format:check, 122/122 test trong 10 suite, integration thật 2/2, expo install --check, npm ls --all và git diff --check đạt. A54 và A03 → A05 → A04 qua Java thử nghiệm. KT3 xác nhận Bearer, TTL dương, user_id, person_id, is_active và bac_si trên cả hai phản hồi, refresh token thay đổi, A04 trả 1000. Cây N kiểm bằng fixture, chưa bật alias benh_nhan hay thử N thật trước P43.
- Pixel 8 AVD Android 16 API 36, Expo Go 58.0.6. Kiểm lỗi sai mật khẩu và cờ SECURE ở L. Đã sửa đích L → Bệnh án và chờ File.write hoàn tất trước khi đọc kiểm. Sau sửa, tắt hẳn Expo Go, mở lại thấy T, chọn lối nhân viên vào Bệnh án không nhập lại. Đã thấy xác nhận logout online. Khi tắt cả Wi-Fi và dữ liệu, kiểm tuyến tới API báo mất mạng, logout về T, chỉ báo thoát cục bộ. Bật mạng và mở lại thấy L, Back về T. Không có hàng đợi A04.
- iPhone 15 Pro Max, phiên bản theo biên bản P31. Người dùng xác nhận cả 5 bước đạt. Sai mật khẩu giữ tên và xóa bí mật, đăng nhập đúng vào Bệnh án, tắt hẳn Expo Go rồi chọn lối nhân viên khôi phục được phiên, logout online về sàng lọc, logout offline rồi bật mạng và mở lại thấy form trống.
- GET 401 đồng thời, hết hạn khi resume, hỏng tag, đổi chủ, đổi quyền, gửi trùng và Back kiểm bằng Jest. A05 thật được gọi chủ động từ integration host. Chưa chờ hết TTL trên thiết bị. Không suy từ Expo Go sang bản phát hành hoặc Android vật lý.

## Kiểm chứng P41

Ngày 14/12/2026 · Nền dc6016f và thay đổi chưa commit · Phase 4 theo [kế hoạch](../docs/frontend-architecture/implementation-plan.md) · **COMPLETED theo ngoại lệ người dùng phê duyệt**. P33 và P41 cho phép bắt đầu P42.

P41 là hạ tầng chung, không thêm F hay API. Dùng T hiện có (F01/A54, lối nhân viên F06) để thử giao diện, giữ điều kiện hiển thị và Back của P33. Không mở sàng lọc hay thay control trên L/A. Expo 58.1.3, RN 0.88.2, React 19.3.0. Không thêm plugin native.

### Dùng giao diện chung

- `design/tokens` xuất colors, typography, space, radius, sizes và shadows. `design/Fonts` nạp [Be Vietnam Pro](https://github.com/google/fonts/tree/main/ofl/bevietnampro) TTF 400/600/700 và giữ OFL trong assets/fonts. [expo-font](https://docs.expo.dev/versions/v58.0.0/sdk/font/) ~58.0.12 theo manifest. FontProvider không chặn render khi chờ hoặc lỗi. Jest tìm expo-asset từ cây dependency của Expo.
- `design/icons/Icon` dùng 8 hình UI và 6 hình đăng nhập từ [kho SVG](../docs/assets/svg/README.md), kích thước 24, nét 1,8. Đặt nhãn chữ tại control. LoginIcons giữ các export cũ.
- Import từng tệp trong `shared/ui`. ScreenFrame nhận title, onBack và footer tùy chọn. Router cung cấp SafeAreaProvider. Truyền `safeInsets={{ bottom: 0 }}` khi thanh tab đã xử lý cạnh dưới, `scroll={false}` khi thân là FlatList. Giới hạn mỗi vùng header/footer ở 33% và cho cuộn riêng để còn chỗ đọc khi xoay ngang.
- TextBlock nhận text, variant, tone, role và announce. ActionButton nhận label, onPress, variant, busy, busyLabel, disabled và disabledReason. Chủ thao tác phải truyền busy trong thời gian gửi.
- StatusPanel nhận state và message. Chỉ truyền retry cho lỗi có thể thử lại an toàn. Với saved, truyền updatedAt đã định dạng theo giờ địa phương. Không truyền thông báo thô của API.
- ConfirmDialog điều khiển qua visible. Dùng cùng ref của ActionButton mở hộp thoại cho trigger. Giữ component mounted khi đóng, đặt visible về false khi cancel hoặc confirm xong. Nếu xử lý bất đồng bộ, truyền busy trong lúc chờ. onRequestClose đi qua cancel. iOS trả focus khi onDismiss, Android ở khung hình tiếp theo sau đóng.

### Kết quả Q và G

| Kiểm tra | Thực tế |
| --- | --- |
| `npm run format`, `npm run format:check`, `npm run typecheck`, `npm run lint`, `git diff --check` | PASS |
| `npm test -- --runInBand` | PASS 134/134, 12 suite. Có ca fallback font, giữ ô nhập khi đổi inset, busy, retry, Back, chống xác nhận hai lần và gửi sự kiện focus mở/đóng trên hai OS. |
| `npm test -- --runInBand --preset=jest-expo/android Foundation BootstrapScreen LoginScreen` | PASS 11/11 |
| `npm ls --all`, `npx expo install --check`, `npx --yes expo-doctor@1.21.9` | PASS, Doctor 20/20. npm install báo 25 cảnh báo mức vừa, chưa xử lý trong P41. |
| `npm run test:integration -- --runInBand` | A54 PASS, HTTP 200 trên Java thử nghiệm image 15ed9ac với PostgreSQL 16 và Redis 7 biệt lập. Bỏ qua A03 → A05 → A04 vì thiếu biến tài khoản QA. |
| `npx expo start --go --lan --port 8082` | Được người dùng duyệt LAN riêng. Hai bundle trả 200. Cổng 8081 localhost thử trước đó không tải được trên Go, đã dừng. |
| Font và tương phản | PASS trên host. GlyphTypeface đọc được Đ/đ và 12 nguyên âm × 6 thanh × 2 kiểu hoa/thường trong cả 3 TTF. Trên trắng, ink 12,49, primary 6,11, danger 6,21, disabled 5,59. Trên mint thấp nhất 5,00. Đạt chữ ≥4,5 và biên điều khiển ≥3. Divider chỉ trang trí. Nền khóa #E5E7E7 với chữ ink 10,06 và viền #526D6A 4,51. |
| Pixel 8 DrMayDay_API36, Android 16, Go 58.0.6 | ADB đọc T tải thành công, nút nhân viên mở L và Back về T. Tiêu đề, trạng thái và nút còn trong khung khi xoay dọc và ngang theo UI Automator. Trên L, ADB xác nhận disabled → enabled → disabled khi để trống, điền đủ rồi xóa một ô, không gửi form. |
| Phản hồi iPhone | Người dùng xác nhận khóa khi trống nhưng màu chưa phân biệt rõ. Đã chỉnh riêng màu và viền nút L theo token, giữ logic và các thay đổi chưa commit. Sau cập nhật, người dùng xác nhận nút đã đổi màu và xoay hoạt động. Cùng iPhone theo biên bản trước (15 Pro Max, iOS 27.2.1, Go 58.0.8 theo P31, chưa đọc lại phiên bản). |

### Hướng dẫn đối chiếu khi mở lại các ca còn thiếu

1. Mở QR Metro trong Expo Go trên cùng Wi-Fi thử. Ghi model, OS, bản Go. Kiểm T có đủ dấu trong “Đã tải cấu hình sàng lọc.” và “Dành cho nhân viên”.
2. Xoay dọc và ngang. Kiểm mép an toàn, cuộn đến cuối và nhãn không bị cắt.

## Kiểm chứng P42

**COMPLETED theo ngoại lệ người dùng duyệt** · Ngày 14/12/2026 · Nền dc6016f cùng các thay đổi chưa commit P41 và P42 · Expo 58.1.3, RN 0.88.2, React 19.3.0.

### Sử dụng control

- L (F06) dùng Field và SecretField trong shared/forms. Truyền label, value, onChange, error và ref để chuyển focus. Mật khẩu mặc định ẩn, tắt tự sửa và autofill, ẩn lại khi gửi. Field dùng nút Xong của TextInput trên bàn phím số iOS. Giữ chuỗi đang nhập và chỉ gọi parseDecimal khi kiểm giá trị, không bỏ dấu phân cách để nối chữ số.
- DateField nhận mode date với YYYY-MM-DD hoặc datetime có offset. Dùng [datetimepicker 9.2.1](https://docs.expo.dev/versions/v58.0.0/sdk/date-time-picker/) theo manifest Go 58, không thêm plugin native. Android chọn ngày rồi giờ, iOS dùng sheet có Xong và Hủy. Hủy không đổi giá trị. ChoiceGroup nhận single hoặc multiple, đánh dấu exclusive cho phương án loại trừ.
- SourceValue trong shared/ui giữ giá trị 0, phân biệt false với thiếu và chỉ hiện unit khi có dữ liệu. ResourceList dùng FlatList trong ScreenFrame với scroll={false}. Truyền rows, keyOf, renderRow và emptyMessage. Chỉ truyền loadMore khi còn trang, truyền loadingMore trong lúc tải và moreError khi lỗi. Provider dữ liệu chịu trách nhiệm khóa request theo trang và chủ.
- FormSheet bọc màn tab bằng background, children giữ phần chỉnh sửa. Chủ giữ draft, dirty, submitting, xử lý lỗi onSave và đóng bằng visible. Dùng disabledReason nếu chưa thể lưu. RootTabs kiểm yêu cầu đổi hoặc chạm lại tab trước khi phát tabPress. Hủy và Android Back qua cùng xác nhận bỏ sửa. Giữ tab khả dụng khi sheet mở. Khi đổi phiên, cây cũ vẫn bị gỡ theo RootStack.
- A (F11, F12) dùng ActionButton và ScreenFrame cho đăng xuất. Giữ nguyên callback phiên, guard D/A cho B và J/H/A cho N. Không mở thêm chức năng tài khoản hoặc sàng lọc.

### Bằng chứng

| Phạm vi | Kết quả |
| --- | --- |
| Q | PASS npm run format, npm run format:check, npm run lint, npm run typecheck, git diff --check. npm test -- --runInBand đạt 157/157 trong 15 suite. |
| Preset Android | PASS 45/45 trong 7 suite với npm test -- --runInBand --preset=jest-expo/android Foundation BootstrapScreen LoginScreen Controls ResourceList RootStack values. |
| Dependency | PASS npm ls --all, npx expo install --check và npx --yes expo-doctor@1.21.9 (20/20). Metro trả HTTP 200 cho bundle Android và iOS. |
| G trên Pixel 8 DrMayDay_API36, Android 16 API 36, Go 58.0.6 | PASS qua ADB. T tải A54, mở L, hai ô trống khóa nút. Phím Tiếp sang mật khẩu. Nhập đủ bật nút, xoay khi đang nhập giữ focus và nút vẫn bật. Mắt chuyển ẩn → hiện → ẩn. Xóa một ô khóa lại, Back đóng bàn phím rồi về T. Không gửi tài khoản. |
| G trên iPhone 15 Pro Max theo P41, iOS 27.2.1 và Go 58.0.8 theo P31, chưa đọc lại phiên bản | Người dùng xác nhận ổn với T → L, phím Tiếp, hiện/ẩn, xoay khi mở bàn phím, xóa ô, trạng thái xám → xanh → xám và về T. |
| G và integration | Metro LAN cổng 8082. Java image 15ed9ac, PostgreSQL 16 và Redis 7 biệt lập dùng lại từ P41. A54 HTTP 200, npm run test:integration -- --runInBand qua 1, bỏ qua 1 do thiếu DR_TEST_LOGIN và DR_TEST_PASSWORD. Chưa chạy lại A03 → A05 → A04 trên Java hoặc thử tài khoản thật. |
| Giới hạn | Luồng đổi tab khi form chưa lưu thử với Expo Router thật và form trong Jest. Không có màn chỉnh sửa chạy trên thiết bị ở P42. Hủy chọn ngày, lỗi trang sau, nút Xong bàn phím số kiểm bằng test host. Kiểm lại focus thực với form nghiệp vụ đầu tiên, không thêm màn demo. npm báo 25 cảnh báo mức vừa. |

## Kiểm chứng P43

### Kiểm lại trên AVD ngày 14/12/2026

- Android Emulator `sdk_gphone64_x86_64`, Android 16 API 36, Expo Go 58.0.6, Expo SDK 58. Metro localhost qua ADB reverse, Java QA chạy trên Docker Desktop với PostgreSQL 16 và Redis 7 biệt lập.
- F01–03 · T hiển thị Online. Sàng lọc âm tính mở L. Khi đã tải bundle, tắt Wi-Fi và dữ liệu AVD, T chuyển Offline và hiện đủ bốn câu. Từ lúc ngắt mạng đến khi đọc được hộp thoại cảnh báo qua ADB mất 6,7 giây. Từ chối vẫn hiện số liên hệ và giữ Expo Go ở foreground. Đã khôi phục cài đặt mạng sau phép thử.
- F05 · Dùng tài khoản QA N/B từ danh sách kiểm thử. N qua sàng lọc âm tính, đăng nhập vào Nhật ký và đăng xuất về T. B đăng nhập qua lối Đăng nhập ngay, vào Bệnh án và đăng xuất về T. Integration xác nhận A53 gắn lượt âm tính của N sau khi A05 làm mới phiên. Chưa đối chiếu số lần A53 phát sinh trực tiếp từ từng luồng AVD trong lượt này.
- Q · `npm run lint`, `npm run typecheck`, `npm run format:check`, `git diff --check` đạt. Jest 269/269. Java QA integration đạt 4 ca. Bỏ qua hai ca ghi F14 ngoài phạm vi và ca A53 khác chủ do chỉ có một tài khoản bệnh nhân đăng nhập được.
- P43 COMPLETED · Người dùng xác nhận ca nhấn “Đồng ý gọi” từ Expo Go bằng số thử an toàn và ca thiết bị thiếu trình gọi đều đạt. Kết quả hai ca này theo xác nhận của người dùng và được bổ sung vào M01. Android thật và iPhone thật chờ P72.

### Phạm vi M01 và xác nhận iPhone ngày 14/12/2026

- M01 chỉ kiểm trong Expo Go. Kiểm Bước 0 dự phòng khi ngắt kết nối API sau khi ứng dụng đã tải. Bỏ ca cài mới hoàn toàn offline khỏi phạm vi nghiệm thu.
- Người dùng xác nhận trên iPhone rằng bệnh nhân vào Nhật ký sau sàng lọc âm tính, mở lại và sàng lọc để khôi phục phiên mà không nhập lại mật khẩu, rồi đăng xuất về T. Bác sĩ vào Bệnh án và đăng xuất. Chưa ghi nhận model, iOS và phiên bản Expo Go của iPhone.


### Cập nhật sàng lọc ngày 14/12/2026

- Bản dự phòng trong `step-zero.vi.json` dùng toàn bộ dữ liệu A54 APP_GD1_V1 của Java QA, giữ câu dẫn và câu xác nhận cục bộ. Đã so khớp từng trường với API. Khi cập nhật A54 cần đối chiếu lại bản đóng gói. Các ghi nhận bên dưới về khác biệt giữa DOCX và A54 thuộc bản trước.
- Khi Expo Network chưa xác nhận kết nối mạng, hiển thị dữ liệu có sẵn và không gửi A54. Khi có mạng, xác thực A54 trước khi cho gửi. Không tự gửi lại lựa chọn.
- “Từ chối gọi” đóng cảnh báo và cho sửa đáp án. Nếu đã gửi quyết định từ chối, lần sửa bắt đầu lượt mới với UUID khác khi gửi. Kiểm cả khi phản hồi cũ về muộn. “Đăng nhập ngay” vẫn kiểm quyền bác sĩ, bệnh nhân cần sàng lọc âm tính.
- Cần xác minh trực tiếp trên thiết bị sau khi tải lại Expo Go, gồm mất mạng, kết nối lại, đổi lựa chọn và mở đăng nhập sau từ chối. Kiểm thử mất mạng sau khi tải bundle không chứng minh cài mới offline.

### Thử số mock ngày 14/12/2026

Dùng 0000000000 trong Jest và trên DrMayDay_API36 (sdk_gphone64_x86_64, Android 16). Chạy `adb -e shell am start -W -a android.intent.action.DIAL -d tel:0000000000` trên AVD. Google Dialer mở thành công, UI Automator xác nhận đủ mười số 0. Đã quay lại, không bấm gọi. Giữ nguyên 115 trong ứng dụng. Phép thử ADB độc lập với Expo Go, chưa xác minh chuyển từ màn T sang trình gọi trên Android hoặc iOS. M01 còn mở.

**BLOCKED** · 14/12/2026 · Nền bf0de2f, P42 đã duyệt theo ngoại lệ. Expo 58.1.3, RN 0.88.2. P51 đủ điều kiện phát triển, chưa triển khai. Giữ AC P43 tại P43.

### Cổng và điều kiện mở

- F01–02 · Ưu tiên A54 công khai. Chỉ nhận APP_GD1_V1, đủ bốn khóa duy nhất, nhãn, mô tả, cảnh báo và số 115 đã duyệt. Dùng đúng nội dung và phiên bản A54 cho lượt online. Khi chưa tải được hoặc cấu hình không hợp lệ, dùng Bước 0 để cảnh báo cục bộ và khóa gửi. Không chuyển câu trả lời giữa hai gói.
- F03 · Chỉ gửi sau khi chọn rõ. UUID và lựa chọn ở RAM của provider. Chỉ HTTP 201, code 1000, đúng UUID, phiên bản, bốn câu, chưa có chủ và false + CHUYEN_BUOC_1 mới cho qua. G03 đã tái hiện 200 khi cập nhật cùng UUID. Giữ lượt chưa rõ, không phát lại, không cấp quyền. Cần chủ contract chốt 200/201 và cách giải quyết timeout.
- F04 · Cảnh báo trước mạng, đóng vẫn giữ liên hệ. Nhấn “Đồng ý gọi” mở ngay trình gọi. Ghi riêng hai cờ xác nhận và nhấn mở. Nếu chưa gửi thì gộp vào A56. Nếu A56 đang gửi, chỉ ghi A57 sau khi nhận 201 nguy cơ hợp lệ. Không suy ra kết nối. Không dùng số mặc định YAML để thử.
- F05 · N đăng nhập hoặc khôi phục gắn bằng application_session_id tại path session_id. Kiểm patient_id bằng person_id, lỗi tạm cho thử thủ công cùng chủ, xung đột khóa. B bỏ qua A53. Rời L, logout và đổi phiên loại bỏ quyền của lượt cũ. Đã bật alias benh_nhan sau khi đối chiếu A03 và A05 trên Java QA. Chưa mở F13, J/D chỉ kiểm guard.

### Ưu tiên A54 · 14/12/2026

- Thay điều kiện khớp từng chữ với DOCX bằng kiểm tra contract và phiên bản A54 hiện hành. Bước 0 vẫn là gói dự phòng. Nếu A54 về khi đã có cảnh báo, giữ cảnh báo và gói đang dùng. Chỉ chuyển sang gói mới sau khi bỏ hết lựa chọn nguy cơ. Khi nội dung đổi, cần chọn lại đáp án âm tính.
- PASS trên DrMayDay_API36, sdk_gphone64_x86_64, Android 16 API 36, Expo Go 58.0.6, Java QA 15ed9ac, PostgreSQL 16 và Redis 7 biệt lập. A54 hiển thị nhãn và cảnh báo từ API, dừng tại hộp thoại xác nhận 115, không mở trình gọi. Lượt âm tính khác tạo đúng một bản ghi và mở L sau sàng lọc. Ngắt cổng API giữ Bước 0, khóa gửi. Khôi phục cổng và quay về từ nền nạp lại A54, xóa lựa chọn cũ, không phát lại.
- Lint, typecheck, format:check, expo install --check và git diff --check đạt. Jest 221/221, integration Java 5/5 qua cùng bộ kiểm A54. Chưa kiểm toàn luồng N trên Go, iPhone hoặc M01 đầy đủ. Các mục dưới đây ghi trạng thái lịch sử.

### G04 · Xác minh hộp thoại ngày 14/12/2026

- Người dùng xác nhận Bước 0 trong [tài liệu gốc](../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx) và số 115. Đã so nguyên văn bốn câu, lời dẫn, cảnh báo, câu xác nhận và số. DOCX_STEP0_20261214 là mã cục bộ, nhãn Dấu hiệu 1–4 là số thứ tự. A54 APP_GD1_V1 khác phiên bản, nhãn, câu 2 và cảnh báo. Không trộn nội dung, không gửi khi lệch.
- PASS trên DrMayDay_API36, sdk_gphone64_x86_64, Android 16 API 36, Expo Go 58.0.6, Metro localhost, Java QA 15ed9ac, PostgreSQL 16 và Redis 7 biệt lập. A54 trả 200. Chọn dấu hiệu đầu tiên trên T, ADB xác minh cảnh báo, câu xác nhận, 115, Đồng ý gọi và Từ chối gọi. Dừng tại hộp thoại trong ứng dụng. Không thấy nút Mở trình gọi, không bấm đồng ý, không mở trình gọi. Số lượt sàng lọc QA trước và sau thao tác đều bằng 0.
- Lint, typecheck, format:check, expo install --check và git diff --check đạt. Jest 217/217, integration 5/5. Các ca ghi integration riêng dùng cấu hình Java thử nghiệm, không chứng minh gói Bước 0 khớp A54.
- P43 vẫn BLOCKED. M01, luồng N và trình gọi chưa nghiệm thu. iPhone và Android vật lý NOT RUN. Các ghi nhận thiếu gói dưới đây là lịch sử trước lần duyệt này.

### Đối chiếu G03 và P51

14/12/2026 · bf0de2f và thay đổi cục bộ. Kết quả trước khi duyệt Bước 0.

- Q đạt. Lint, typecheck, format:check, expo install --check trực tuyến, git diff --check. Jest 212/212 trong 16 suite. Integration Java 5/5 trong 3 suite. Không bỏ qua ca nào.
- Java 25.0.5.1, image drmayday-ios-test:15ed9ac, nguồn backend không có diff so với mốc image. PostgreSQL 16 và Redis 7 riêng, API chỉ localhost. Hai N và một B tổng hợp. A03/A05/A04 cả hai vai trò. A53 đúng N sau xoay token, sai chủ 409/1005, token không hợp lệ 401/1002. A56 ẩn danh trên lượt đã gắn bị từ chối 409/1005.
- A56 mới 201/1000. Trùng UUID chưa gắn 200/1000 bị client chặn vì POST ghi lại dữ liệu mà không chứng minh chủ. [G03](../docs/frontend-specification/gap-analysis.md#g03) còn mở. A53/A57 kiểm screening_id từ A56. Jest kiểm cả sai số đề xuất, cờ, thời gian, phản hồi muộn và cảnh báo khi đang gửi.
- Tái kiểm bằng lệnh integration ở trên với cờ ghi biệt lập, biến N/B đã nêu và DR_TEST_OTHER_LOGIN, DR_TEST_OTHER_PASSWORD cho N khác. Mỗi lần chạy đủ tạo bốn lượt QA. Chỉ cấp biến riêng cho tiến trình test.
- G · DrMayDay_API36, sdk_gphone64_x86_64, Android 16 API 36, Expo Go 58.0.6, Metro localhost qua adb reverse. Deep link /account dừng ở T. A54 tải thành công, T báo thiếu gói duyệt. Mở L nhân viên và Back về T đạt. Không gọi thật. Android vật lý và iPhone NOT RUN. M01, gói G04, toàn luồng N và thao tác trình gọi trên Go BLOCKED.
- [P51](../docs/frontend-architecture/task-dependencies.md) READY để phát triển sau P42. Chưa triển khai F14. Nghiệm thu đợi P43 và đủ N/B. P601–629 giữ phụ thuộc. P71, P72 và phát hành vẫn cần G04, M01 và toàn bộ AC.

### Kiểm tra lại sau audit ngày 14/12/2026 · lần trước

- P0-001 · Chọn dấu hiệu trong lúc chờ A56 âm tính mở cảnh báo ngay. Phản hồi muộn không mở L, không gắn A53 và không gửi lại. Đã kiểm bằng Jest với gate và Router.
- P1-001 · Java P41 trả `benh_nhan` trên A03 và A05 với cùng user_id, person_id, trạng thái active, Bearer và TTL dương. Integration kiểm A56 → A03 → A05 → A53 → A04 với N. Ca B bỏ qua do thiếu tài khoản QA B.
- P1-002 · GET và A53 cùng nhận 401/1002 dùng chung một lần A05. Chỉ GET tự phát lại. A53 chờ người dùng thử lại khi còn đúng chủ. Jest kiểm cả lỗi xoay token và đổi chủ.
- P2-001 và P2-002 · Kiểm snapshot cũ sau invalidate và sau khi nạp lại cùng khóa. Kiểm cờ gọi, số và thời điểm có múi giờ khớp lần nhấn.
- Q · Lint, typecheck, format:check, git diff --check và expo install --check trực tuyến đạt. Jest 193/193, bộ chọn Android như bảng dưới 76/76. Integration 3 đạt, 1 bỏ qua. Để chạy thêm ca N, cấp `DR_TEST_PATIENT_LOGIN` và `DR_TEST_PATIENT_PASSWORD` riêng cho tiến trình integration cùng cờ ghi biệt lập bên dưới. Ca N tạo thêm một lượt QA và gắn vào tài khoản thử.
- G · AVD DrMayDay_API36, sdk_gphone64_x86_64, Android 16 API 36, Expo Go 58.0.6 qua ADB reverse. T tải A54, báo thiếu gói, mở L nhân viên và Back về T. Deep link /diary và /records giữ T. Tắt Wi-Fi và data thấy lỗi, bật lại và về foreground tải thành công. Chưa có gói G04 để thử cảnh báo và toàn luồng N trên Go. Không thử gọi thật. P43 vẫn BLOCKED.

### Bằng chứng Q và G trước audit

| Phép kiểm | Kết quả |
| --- | --- |
| Q trong mobile | PASS exit 0 từng lệnh `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test -- --runInBand` (176/176, 16 suite), `npx expo install --check`, `git diff --check`. Không thay dependency hoặc lockfile. |
| Android Jest | PASS exit 0 `npm test -- --runInBand --preset=jest-expo/android Foundation BootstrapScreen LoginScreen Controls ResourceList RootStack values gate.test` 64/64, 8 suite. |
| Java QA P41 | `npm run test:integration -- --runInBand` exit 0, 2 PASS, 1 SKIPPED. Image 15ed9ac, PostgreSQL 16 và Redis 7 biệt lập. A54 200, hai phiên QA ẩn danh A56 201, ca đối chiếu cùng UUID 200 bị client từ chối, A57 200 với hai cờ false. Không thử nhấn gọi thật. Thiếu thông tin đăng nhập B nên bỏ qua A03/A05/A04. A53 thật chưa chạy. |
| Metro | Tự động duyệt từ chối LAN do rủi ro lộ bundle cho máy khác. Dùng `npx expo start --go --localhost` và adb reverse. Khởi động lại Metro CI để nhận file mới sau lỗi iOS 500, hai bundle sau đó trả 200. Còn cảnh báo scheme và redirectTo dạng link của Expo Router. |
| Android | AVD DrMayDay_API36, Pixel 8 theo cấu hình P42, adb model sdk_gphone64_x86_64, Android 16 API 36, Go 58.0.6. PASS phần mở lạnh T, thiếu gói, T → L nhân viên → Back về T, deep link /diary vẫn T. Tắt Wi-Fi và data, xác nhận không có tuyến tới Java, mở T thấy lỗi. Bật mạng lại tải được. Bundle qua ADB. Flow Maestro patient-triage yêu cầu APK mock và reset fixture nên không chạy. |
| AC-T và M01 | BLOCKED G04. Jest kiểm bốn câu, loại trừ, cảnh báo, chuyển và trả focus iOS/Android, từ chối, lỗi trình gọi, lỗi ghi. Chưa chứng minh trên thiết bị, chưa đo 30 giây hoặc cài mới offline. |
| AC-L | PASS Jest cho 1007, xóa mật khẩu, giữ định danh và chặn role lạ. NOT RUN đọc lỗi trên thiết bị. F05 PASS Jest với N, khôi phục, B, xung đột và phản hồi trễ. |
| AC-J, AC-D | NOT RUN nghiệp vụ theo phạm vi. PASS Jest cho đích và guard. |
| iPhone | NOT RUN. P42 ghi iPhone 15 Pro Max, iOS 27.2.1, Go 58.0.8. Chưa xác nhận lại P43. |

Chỉ bật `DR_TEST_TRIAGE_WRITES=isolated` trong tiến trình kiểm thử sau khi xác minh Java biệt lập và được phép ghi trên dữ liệu QA. Dùng biến development, TEST_API_ORIGIN và TEST_TRIAGE_VERSION như P23. Ca lặp UUID là phép đối chiếu contract riêng trong test. Không dùng cờ này cho Metro.

### Checklist P43 trên AVD và kiểm lại trên hai máy thật ở P72

1. Kiểm A54 theo phiên bản hỗ trợ và số đã duyệt trước khi gửi. Cần đích QA riêng, số thử an toàn và quy trình được duyệt. Lấy tài khoản QA N/B từ [danh sách tài khoản kiểm thử](../docs/frontend-architecture/usable_accounts.txt). Chỉ dùng LAN khi đã duyệt mạng riêng cụ thể.
2. Ghi model, OS, Expo Go 58. Kiểm mở lạnh, deep link /diary và /records về T, L nhân viên quay lại T. Khi thiếu gói, xác nhận không có câu hỏi, nút gọi hoặc lối N. Kiểm A54 online, mất mạng và khôi phục.
3. Khi có gói QA duyệt, ngắt API sau khi tải bundle. Cài mới offline ngoài phạm vi M01. Đo từ lúc mở T đến cảnh báo trong 30 giây. Kiểm bốn hàng trống, loại trừ, xoay và safe area. Từ chối giữ số và không mở trình gọi.
4. Chỉ trên cấu hình số thử đã duyệt, nhấn “Đồng ý gọi” khi mất kết nối API và xác minh trình gọi mở ngay. Dừng tại giao diện trình gọi. Không xác nhận cuộc gọi. Kiểm máy thiếu trình gọi vẫn thấy số. Đối chiếu hai cờ A56/A57.
5. Thử âm tính, 1007, N đúng vào J sau đúng một A53, B vào D không gắn. Thử khôi phục đúng chủ, lỗi mạng, 409, logout khi đang chờ và đổi tài khoản. Kiểm Back không về mật khẩu, deep link không vượt guard. Ghi kết quả đã ẩn danh.

## Kiểm chứng P51

**14/12/2026 · Nền 5ed9364 · COMPLETED trong phạm vi F14.** P43 đã nghiệm thu. Kết quả Q, Java QA và hai đường vào A trên AVD bên dưới là bằng chứng nghiệm thu P51. Các phiếu Phase 6 mở theo phụ thuộc.

- Docker Desktop 29.10.1, Compose project drmayday-p41. Tái sử dụng PostgreSQL 16 và Redis 7 healthy. Dừng app cũ publish LAN, chạy lại image Java QA 15ed9ac bằng Compose run với cấu hình DB của P41, container drmayday-p51-qa, loopback 8080. Cấu hình mặc định không khớp DB. MinIO alpine/minio RELEASE.2025-10-15T17-29-55Z chạy trên loopback 9000/9001. Health live trả HTTP 200. Không kiểm upload trong F14. Không thay backend hoặc reset DB.
- A54 HTTP 200, code 1000, APP_GD1_V1. Metro localhost 8081 qua adb reverse. AVD DrMayDay_API36, sdk_gphone64_x86_64, 1080 × 2400, Android 16 API 36, Expo Go 58.0.6, Expo 58.1.3, RN 0.88.2. Không có Maestro CLI. Kiểm bằng ADB và UI Automator, chỉ xem nhãn, trạng thái, vị trí và kết quả so khớp đã che. Giữ bảo vệ chụp màn hình. Không dùng số cấp cứu.
- Q đạt với `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test -- --runInBand` (269/269, 18 suite), `npx expo install --check` trực tuyến và `git diff --check`. Có cảnh báo redirectTo của Expo Router và chuyển đổi LF/CRLF trên Windows.
- `npm run test:integration -- --runInBand` đạt 6 ca trong 4 suite, bỏ qua 1 ca A53 chéo chủ do chưa có N thứ hai. Hai ca F14 đạt. Dùng cấu hình development và origin QA đã kiểm ở trên, TEST_API_ORIGIN trùng origin, TEST_TRIAGE_VERSION trùng A54. Cấp DR_TEST_LOGIN, DR_TEST_PASSWORD, DR_TEST_PATIENT_LOGIN, DR_TEST_PATIENT_PASSWORD ngoài repo trong tiến trình test. Chỉ đặt DR_TEST_PROFILE_WRITES và DR_TEST_TRIAGE_WRITES bằng `isolated` khi được phép ghi. Ca N tạo và gắn một lượt âm tính. Mỗi ca F14 sửa riêng street_address, so năm hoặc null ở PUT và GET rồi ghi trả giá trị hiển thị trước đó. A13 bỏ qua null, không khôi phục được phân biệt null với chuỗi trống.

|AC và bước kiểm|Kết quả thực tế|
|---|---|
|N và B vào A đúng quyền|PASS trên Go. N chọn không có dấu hiệu → L → J → A. B từ lối nhân viên → L → D → A. Đăng nhập sai vẫn ở L, đăng nhập đúng mới vào tab riêng. Java xác nhận person_id của từng phiên.|
|Họ tên, năm, giới, điện thoại và địa chỉ|PASS. N có năm, B thiếu năm và địa chỉ lúc đầu. Không điền thay ngày tháng. Chỉ F14, giữ Đăng xuất.|
|Sheet sửa, dirty, hủy và Back|PASS. Chưa đổi thì khóa Lưu. Xóa tên hiện lỗi. Back cảnh báo, tiếp tục giữ nháp, bỏ thay đổi về A. Jest kiểm giới hạn, ngày lịch, giới tính, điện thoại, lỗi field_errors và ngày không hợp lệ.|
|A12 → A13 → A12|PASS N/B. Đổi địa chỉ, nhấn Lưu liên tiếp, chuyển tab rồi mở lại thấy giá trị mới. Jest xác nhận một PUT chỉ street_address. Java kiểm năm không đổi. Không lưu bền F13.|
|Mạng và phục hồi|PASS trên AVD. Ngắt Wi-Fi và data khóa Lưu, bật lại giữ nháp và không tự gửi. Tạm dừng Java làm A12 quá hạn, vẫn có Đăng xuất. Khôi phục Java và Thử lại đọc đúng năm. Tạm dừng Java khi nhấn Lưu hai lần, A13 timeout, A12 đọc lại và màn báo chưa xác nhận, không báo thành công. Jest kiểm số lần PUT, 5xx, phản hồi sai và chỉ thử lại GET.|
|Ghi muộn sau timeout|Lần đầu, GET ngay sau khi tiếp tục Java trả địa chỉ cũ. Mở lại A thấy thay đổi đã được ghi. Đã thêm cảnh báo, khóa sửa và yêu cầu Tải lại hồ sơ chỉ bằng GET. PASS khi thử lại trên AVD. Cảnh báo và nút Tải lại hồ sơ thay cho Sửa. Tải lại thấy giá trị ghi muộn rồi mới cho sửa. Jest tái hiện đúng thứ tự này.|
|Cách ly phiên|PASS trong phạm vi đã thử. Logout khi A12 đang chờ về T, tiếp tục Java không hiện lại A. Đổi B → N không thấy địa chỉ B. Jest kiểm đổi phiên offline, 401, 403, sai chủ, logout trong PUT và hết hạn. Chưa tạo các lỗi quyền trên AVD.|
|AC-A liên quan bảo hiểm và bản lưu|BLOCKED cho toàn màn. Lỗi nhóm bảo hiểm cần F15, bản lưu có thời điểm cần F13. Không dựng nhóm hoặc bản lưu trong P51.|
|QA cuối|CHỜ P72 cho Android thật và iPhone.|
|M07 trên AVD|Xoay ngang khi đang sửa A giữ được nháp.|

Đã gỡ phần địa chỉ thử của N và xóa giá trị thử ở B qua A13. Địa chỉ đường của B ban đầu null, sau khi xóa là chuỗi trống trên giao diện. Cần tài khoản N khác được phép cho ca chéo chủ A53. Giữ bản nháp trong RAM theo phiên, không lưu hồ sơ ra đĩa để khôi phục sau khi Go khởi tạo lại.
