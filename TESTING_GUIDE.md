# Tự kiểm thử DrMayDay trên Android Emulator (Windows)

Dùng máy ảo **DrMayDay_API36** cho lượt thử Android. Bắt đầu với dữ liệu giả có sẵn (mock), rồi chuyển sang backend QA (remote) để kiểm dữ liệu sau khi lưu. Ghi kết quả với nhãn **Android Emulator / API 36**. Hai tiêu chí chấm TC1 và TC2 yêu cầu iPhone thật và Android thật. [Tiêu chí gốc](docs/tieuchi.txt) · [Bản đồ chức năng](spec/00-overview.md)

## 1. Mở máy ảo và app

Mở PowerShell tại thư mục gốc repo. Các biến dưới đây áp dụng cho cửa sổ PowerShell hiện tại. Nếu máy ảo đã mở, bỏ qua dòng Start-Process.

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:ANDROID_HOME\platform-tools;$env:Path"
& "$env:ANDROID_HOME\emulator\emulator.exe" -list-avds
Start-Process "$env:ANDROID_HOME\emulator\emulator.exe" -ArgumentList '-avd','DrMayDay_API36'
adb devices
```

Chờ đến màn hình chính của Android. Kết quả `adb devices` phải có một dòng dạng `emulator-5554 device`. Số cuối có thể khác. Nếu danh sách AVD trống, chạy hai lệnh sau rồi mở máy như trên.

```powershell
$tools = "$env:ANDROID_HOME\cmdline-tools\15859902\bin"
& "$tools\sdkmanager.bat" "--sdk_root=$env:ANDROID_HOME" 'platform-tools' 'emulator' 'system-images;android-36;google_apis;x86_64'
'no' | & "$tools\avdmanager.bat" create avd -n DrMayDay_API36 -k 'system-images;android-36;google_apis;x86_64' -d pixel_8
```

**Lượt đầu với tài khoản mẫu.** Từ thư mục gốc, chạy lệnh dưới trong cùng cửa sổ. Giữ Metro chạy trong lúc test. Nếu APK chưa cài, chạy `npm.cmd ci` trong mobile và `npx.cmd expo run:android` thay cho dòng expo start để dựng và cài bản debug.

```powershell
cd mobile
$env:NODE_OPTIONS = '--dns-result-order=ipv4first'
$env:EXPO_PUBLIC_INTERNAL_FIXTURES = '1'
$env:EXPO_PUBLIC_API_ORIGIN = 'http://10.0.2.2:8080'
adb reverse tcp:8081 tcp:8081
npx.cmd expo start --localhost -c
```

Nếu Metro đã chạy và app mở được, dùng luôn phiên đó. Trên máy Windows này, tùy chọn IPv4 ở trên giúp emulator kết nối đúng cổng 8081. Có thể kiểm tra bằng `curl.exe --noproxy "*" http://127.0.0.1:8081/status`. Kết quả cần thấy là `packager-status:running`. APK debug đã build nằm ở `mobile/android/app/build/outputs/apk/debug/app-debug.apk`. Nếu chỉ cần cài lại APK, từ thư mục gốc dùng `adb -e install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk`.

Mở **DrMayDay** trong danh sách ứng dụng của máy ảo. Đầu tiên, bấm Đăng nhập khi để trống và kiểm lỗi ở hai trường. Sau đó dùng **0900000041 / Demo-only-41** để đăng nhập bệnh nhân, mở Hồ sơ và bấm Back. Bác sĩ, điều dưỡng và admin mẫu có số lần lượt kết thúc bằng **42, 43, 44**, cùng mật khẩu. Đây là dữ liệu mock.

**Lượt tích hợp backend.** Mở Docker Desktop, đợi engine sẵn sàng. Trong PowerShell mới tại thư mục gốc repo chạy:

```powershell
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --build
docker compose ps
docker compose logs --tail 80 app
```

Đăng xuất tài khoản mẫu. Tại cửa sổ Metro, bấm Ctrl+C, đặt `$env:EXPO_PUBLIC_INTERNAL_FIXTURES='0'` rồi chạy lại `npx.cmd expo start --localhost -c` và mở app. Emulator dùng `10.0.2.2` để truy cập backend trên Windows. Nếu đã đổi cổng host của Docker, đổi cổng tương ứng trong origin. [Cấu hình mobile](mobile/README.md)

**Expo Go trên Android Emulator và iPhone.** Khi hai thiết bị cùng kiểm dữ liệu sau khi lưu, dùng chung backend QA. Chế độ mock giữ thay đổi trong bộ nhớ của từng thiết bị. Đăng xuất tài khoản mẫu, dừng Metro rồi chạy các lệnh sau từ `mobile`. Thay `192.168.1.23` bằng IPv4 LAN của máy Windows và dùng cổng host đã publish của backend. Kết nối iPhone vào cùng mạng LAN với máy Windows và mở lại app qua Metro trên cả hai thiết bị.

```powershell
$env:EXPO_PUBLIC_INTERNAL_FIXTURES = '0'
$env:EXPO_PUBLIC_API_ORIGIN = 'http://192.168.1.23:8080'
npx.cmd expo start --go --lan --clear
```

**Dữ liệu cho lượt remote**

Nếu Metro của lượt cài đầu đang chạy nền, bạn có thể chuyển sang remote ngay trong cùng ngày bằng cách dừng đúng Metro đó trước. Trong PowerShell, chạy hai dòng dưới. Lệnh chỉ chọn tiến trình Node có bộ tham số dùng lúc cài này và hỏi xác nhận trước khi dừng. Sau đó mở PowerShell trong `mobile`, đặt lại origin, tùy chọn IPv4 và biến fixture như phần remote ở trên.

```powershell
$metroQA = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*node_modules/expo/bin/cli start --localhost --port 8081 --max-workers 2*' }
$metroQA | ForEach-Object { Stop-Process -Id $_.ProcessId -Confirm }
```

1. **Tài khoản.** Backend local khởi tạo admin `0900000001` / `Admin@123` và bệnh nhân `0912345678` / `Patient@123`. Gọi bệnh nhân này là **A**. Chuẩn bị thêm bệnh nhân **B** có số khác, một bác sĩ được phụ trách hồ sơ A, một điều dưỡng có danh sách quyền đã biết và một tài khoản QA bị khóa. Admin có thể cấp tài khoản nhân viên qua F24. Dùng dữ liệu giả cho toàn bộ lượt thử.
2. **Dữ liệu để nhận biết đúng người, đúng lần khám.** Chuẩn bị cho A một hồ sơ, hai phiên khám phân biệt được theo ngày, một kết quả xét nghiệm và một đơn mẫu. Ghi mã hồ sơ, mã phiên và một giá trị dễ đối chiếu. Chừa một mục chưa từng mở trên máy để thử cache. Chuẩn bị ảnh thử, tài khoản liên kết HIS nếu kiểm F03, số nhận được SMS QA nếu kiểm F02. Ghi rõ dữ liệu nào còn thiếu.

## 2. Đối chiếu 7 tiêu chí trên máy ảo

**Thứ tự trên máy ảo:** kiểm tra bản cài → thử đăng nhập sai → đăng nhập đúng → kiểm push và giữ lại một thông báo chưa bấm → đọc cache khi mất mạng → đăng xuất ngay lúc vẫn mất mạng. Khi thử lạnh, đóng hẳn app và mở từ biểu tượng. Khi thử offline, bật chế độ máy bay và kiểm tra Wi-Fi cũng đã tắt.

Dùng thanh công cụ cạnh emulator để xoay máy, chụp màn hình hoặc bấm Back. Mở Quick Settings của Android để bật chế độ máy bay, kiểm tra cả Wi-Fi đã tắt. Với TC5/TC6, ưu tiên bản QA có JS bundle đóng gói sẵn. Nếu cold start của bản debug dừng ở lỗi tải Metro, ghi BLOCKED cho bước đó và thử lại bằng bản standalone trỏ HTTPS QA. Ghi riêng kết quả logout offline đã quan sát.

| Mã | Thao tác trên emulator | Kết quả cần ghi |
|---|---|---|
| TC1 · iPhone thật | Để dành cho lượt iPhone. | CHƯA CHẠY trên thiết bị yêu cầu. |
| TC2 · Android thật | Tập trên máy ảo: mở Sàng lọc, đăng nhập, mở hồ sơ, xoay khi nhập, về Home rồi mở lại, thử Back. | Trong bảng mục 5, ghi “Pixel 8 Emulator / API 36” ở cột “Thiết bị / OS / build”, mô tả điều quan sát được ở “Thực tế” và chọn trạng thái cho ca vừa thử. Dành một dòng riêng cho TC2 trên Android thật, trạng thái CHƯA CHẠY. |
| TC3 · Đăng nhập | Khi online, đăng nhập lần lượt bằng A, bác sĩ, điều dưỡng, admin. Mỗi lần kiểm vai trò, mở một mục có quyền, đóng/mở app khi phiên còn hạn rồi đăng xuất trước khi đổi người. | Đúng trang chủ, đúng người và chức năng đã cấp. Phiên còn hạn khôi phục đúng tài khoản. Ghi kết quả riêng cho bốn vai trò. |
| TC4 · Dữ liệu sai | Ở màn đăng nhập, lần lượt thử bỏ trống từng trường, số sai định dạng, số đúng nhưng sai mật khẩu, số chưa đăng ký, tài khoản bị khóa. Cuối cùng sửa thành thông tin hợp lệ và gửi lại. | Rỗng/sai định dạng có lỗi cạnh trường. Ba trường hợp thông tin xác thực sai đều báo “Số điện thoại hoặc mật khẩu chưa đúng”, giữ số để sửa, không mở trang riêng. Lần nhập đúng vào được. |
| TC5 · Đăng xuất offline | Sau TC6, vẫn ở chế độ máy bay, vào **Cài đặt → Đăng xuất**. Thử Back, đóng/mở app, bấm thông báo cũ nếu có. Bật mạng lại, đăng nhập B rồi tìm dữ liệu vừa xem của A. | Đăng xuất có hiệu lực ngay. Mở lại hoặc bấm tin cũ chỉ đến màn công khai/đăng nhập khi chưa có phiên. B không thấy hồ sơ hay ảnh đã lưu của A. Quay video từ lúc tắt mạng tới khi mở lại. |
| TC6 · Cache offline | Khi phiên A còn hạn, mở **Hồ sơ → Hành chính**, ghi giá trị hiển thị và giờ tải. Mở thêm một đơn hoặc kết quả. Tắt mạng, đóng/mở app, vào lại các mục vừa tải. Thử thêm mục chưa tải, sau đó bật mạng và làm mới. Tắt mạng lại trước TC5. | Mục đã tải hiện đúng giá trị, nhãn ngoại tuyến và thời điểm lưu. Mục chưa tải báo chưa có dữ liệu trên thiết bị. Khi có mạng, tải lại được. Chụp cùng một mục trước/sau, có dấu hiệu trạng thái mạng. |
| TC7 · Push | Chạy quy trình dưới trên AVD Google APIs có Google Play services và bản native đã cấu hình push. | Có thông báo thực sự đến thiết bị, bấm vào mở đúng dữ liệu thuộc tài khoản đang đăng nhập. Giữ video nhận và mở cùng mã phiên QA để đối chiếu. |

### Cách tạo một push có thể kiểm chứng

1. Dùng bản native có project ID Expo/EAS, cấu hình FCM cho Android đúng application ID của bản QA. Backend QA phải bật thuộc tính Spring `notifications.expo.enabled=true` cho tiến trình app và có kết nối ra dịch vụ Expo. App lấy Expo push token, backend gửi qua Expo tới nhà cung cấp của từng nền tảng. [Cấu hình build](mobile/app.config.js) · [Đăng ký token](mobile/src/notifications/native.ts) · [Bộ gửi backend](backend/src/main/java/com/example/drmayday/features/notification/ExpoPushDelivery.java)
2. Đăng nhập A trên máy nhận, cho phép thông báo và bật nhận push. Trên phiên bác sĩ riêng, lưu **kết quả xét nghiệm mới** cho phiên khám của A. Ghi giờ lưu và mã phiên. Có thể lặp với đơn mới hoặc lịch tái khám theo đặc tả. [Trigger nghiệp vụ](backend/sql/migrations/f21-notifications.sql)
3. Tạo **ba sự kiện riêng** khi máy nhận lần lượt đang mở app, ở nền, và khi tiến trình app đã đóng nhưng hệ điều hành vẫn cho phép nhận thông báo. Trên Android tránh dùng nút hệ thống **Buộc dừng** cho ca nhận push. Kiểm banner khi đang mở, thông báo hệ thống khi ở nền, và mở từ thông báo khi app đang đóng. Mỗi lần đối chiếu đúng phiên, đúng loại nội dung, trạng thái đã đọc và chỉ một mục tương ứng trong hộp thư.
4. Từ chối quyền thông báo rồi làm mới hộp thư online. Hộp thư vẫn dùng được. Nếu có máy thứ hai cùng đăng nhập A, đăng xuất máy thứ nhất, tạo sự kiện mới và kiểm máy thứ hai vẫn nhận. Sau khi đổi sang B, bấm tin cũ của A phải bị chặn truy cập.
5. Nếu chỉ thấy mục trong hộp thư, ghi riêng “hộp thư đã nhận” và trạng thái push trên máy. Nếu thiếu bản có cấu hình push hoặc chưa có dịch vụ gửi, ghi **BLOCKED** và nêu điều kiện thiếu. Nếu đã đủ điều kiện mà máy không nhận, ghi **FAIL**, kèm giờ gửi, trạng thái quyền và trạng thái app.

## 3. Kiểm tra nghiệp vụ F01–F24

Mỗi ca dưới đây là một kịch bản bắt đầu. Để kết luận đạt **toàn bộ một tính năng**, mở liên kết ở tên ca và chạy từng ô trong **§7 Acceptance Criteria** trên máy ảo. §2 mô tả màn hình, §4 mô tả API/lỗi, §5 mô tả offline. Ghi một dòng kết quả cho từng ô, ví dụ `F05-AC02`. Nếu yêu cầu kiểm payload, đối chiếu request trong log QA đã che dữ liệu hoặc đọc lại bản ghi qua API được cấp quyền. Chỉ đánh dấu phần đã quan sát được.

| Ca | Thao tác | Đối chiếu sau thao tác |
|---|---|---|
| [F01 Đăng nhập](spec/features/auth-login.spec.md) | Chạy TC3–TC5, sau đó mở màn riêng với phiên QA đã hết hạn. | Về đăng nhập một lần, không hiện lại dữ liệu riêng khi bấm Back. |
| [F02 Khôi phục tài khoản](spec/features/account-recovery.spec.md) | Đăng ký bằng số QA mới, đăng nhập, đổi mật khẩu rồi đăng xuất. Dùng Quên mật khẩu, thử mã hết hạn, gửi lại và nhập mã SMS mới. | Mã hết hạn bị từ chối. Mật khẩu mới đăng nhập được, mật khẩu cũ bị từ chối. Giữ số 0 đầu nếu mã có số 0. |
| [F03 Hồ sơ cá nhân](spec/features/profile.spec.md) | Tạo bệnh nhân với năm sinh 1989 và giới tính Khác, đăng nhập ngay bằng số ở xác nhận. Mở Hành chính, sửa trường được phép và BHYT, mở lại offline. Với tài khoản liên kết HIS mở bản HIS đã lưu. | Đúng năm sinh, mã người, mã tài khoản và giá trị vừa sửa. Trường liên kết chỉ đọc theo đặc tả. Nếu login lỗi, ghi riêng bước đăng ký và bước bị chặn. |
| [F04 Sàng lọc](spec/features/patient-triage.spec.md) | Khi chưa đăng nhập và mất mạng, chọn lần lượt từng dấu hiệu đỏ, mở xác nhận gọi rồi hủy. Chạy lại với cả bốn âm tính, thử thời gian dưới và đúng 6 tuần. | Dấu hiệu đỏ dừng bảng hỏi. Hủy không gọi. Âm tính cho tiếp tục định danh, dưới 6 tuần vào A, đúng 6 tuần vào B. |
| [F05 Bảng hỏi](spec/features/patient-intake.spec.md) | Chạy trọn A.1–A.9 và B.1–B.8. Ở B chọn cả sẩn và phù, nhập B.4, đổi thành chỉ sẩn, xem lại rồi gửi. | B.3 giữ giá trị, B.4 bị ẩn và không có trong dữ liệu gửi. Lịch sử ghi đúng hồ sơ. |
| [F06 Danh sách bệnh nhân](spec/features/patient-directory.spec.md) | Bác sĩ tìm theo số A, lọc giới/năm sinh, chuyển trang nếu có. Chọn A rồi quay lại tạo một bệnh nhân mới. | Hồ sơ mở đúng A. Bệnh nhân mới tìm lại được theo số vừa nhập. |
| [F07 Bệnh án](spec/features/medical-records.spec.md) | Chọn A, tạo/nhận hồ sơ, thử tạo trùng hồ sơ đang hoạt động, sau đó chốt một hồ sơ QA dùng riêng. | Danh sách phản ánh đúng người phụ trách và trạng thái, lần tạo trùng có phản hồi theo đặc tả. |

### [F08 Phiên khám](spec/features/encounters-follow-up.spec.md)

**Vai trò:** Bác sĩ phụ trách A, sau đó bệnh nhân A.

1. **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → ở lần khám đầu, bấm **Xem chi tiết phiên khám**.
2. Ở tab **A. Hành chính**, nhập mã phòng QA → sang **C. Tái khám**, nhập dặn dò mẫu → **Lưu nháp 4 tab → Danh sách phiên** → mở lại phiên đầu và kiểm hai giá trị.
3. Về **Danh sách phiên → Khởi tạo phiên khám → Tái khám** → nhập ngày khám → nhập ngày hẹn sớm hơn ngày khám → bấm **Tạo phiên khám** và kiểm lỗi.
4. Sửa ngày hẹn bằng hoặc sau ngày khám → nhập hai nội dung khác nhau vào **Tóm tắt buổi khám (nội bộ)** và **Dặn dò bệnh nhân** → bấm **Tạo phiên khám** hai lần liên tiếp → tải lại danh sách và đếm phiên mới.
5. Đăng nhập bằng A → **Trang chủ → Dặn dò & Tái khám** → nhập cùng mã hồ sơ → **Tải phiên khám** → tại đúng mã phiên, bấm **Xem dặn dò & tái khám** → đọc dặn dò và kiểm tra nội dung nào hiển thị.

**Đối chiếu sau thao tác:** Khôi phục đúng nháp, chỉ có một lần tái khám. Bệnh nhân thấy đúng dặn dò, phần tóm tắt nội bộ chỉ dành cho người có quyền.

### [F09 Bệnh sử](spec/features/clinical-history.spec.md)

**Vai trò:** Bệnh nhân A, sau đó bác sĩ phụ trách A.

1. A vào **Trang chủ → Khai hồ sơ bệnh án** → chọn hồ sơ cấp (CAP) → điền nhánh A, ghi lại một giá trị tiền sử → xem lại và xác nhận gửi → ghi mã hồ sơ.
2. Bác sĩ vào **Trang chủ → Bệnh sử** → nhập mã hồ sơ vừa ghi → **Tải bệnh sử** → đối chiếu dữ liệu khai trước → **Tiếp tục: Đợt trước / Nhiễm trùng**.
3. Ở **Nhiễm trùng khác**, chọn **Có** → nhập mô tả QA → chọn **Không → Lưu tình trạng nhiễm trùng** → mở **5. Xem lại** để rà soát bản đã lưu.
4. Đổi về A → **Trang chủ → Bệnh sử** → tải cùng mã hồ sơ → kiểm tra dữ liệu đã xác nhận và quyền sửa.

**Đối chiếu sau thao tác:** Dữ liệu khai trước hiển thị đúng, giá trị con đã ẩn bị loại, quyền sửa phù hợp trạng thái duyệt.

### [F10 Sinh hiệu](spec/features/vital-signs.spec.md)

**Vai trò:** Bác sĩ phụ trách A.

1. **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → tại phiên cần kiểm, bấm **Xem chi tiết phiên khám → B. Chuyên môn** → **Mở sinh hiệu**.
2. Điền các trường bắt buộc của lần đo → nhập SpO₂ `101` → **Lưu lần đo** → kiểm lỗi → sửa thành `98`, nhập thời điểm đo có múi giờ → **Lưu lần đo**.
3. Ghi lần hai với thời điểm khác và SpO₂ `97` → **Lưu lần đo** → mở lại cùng phiên và đối chiếu hai dòng theo giờ.

**Đối chiếu sau thao tác:** Chặn giá trị ngoài miền; lịch sử giữ đúng hai thời điểm và giá trị tương ứng.

### [F11 Khám lâm sàng](spec/features/exam-findings.spec.md)

**Vai trò:** Bác sĩ phụ trách bệnh nhân QA.

1. **Trang chủ → Khám thực thể** → nhập mã phiên cấp (CAP) → **Mở phiên khám** → chọn **Có sẩn phù**, điền các trường liên quan → **Lưu khám thực thể**.
2. Quay về **Trang chủ → Khám thực thể** → nhập mã phiên mạn (MAN) → **Mở phiên khám** → bật phù mạch → chọn **Vị trí khác** → điền **Ghi rõ vị trí phù khác** → **Lưu khám thực thể**.
3. Mở lại lần lượt hai mã phiên → đối chiếu từng biểu mẫu và giá trị vừa lưu.

**Đối chiếu sau thao tác:** Hiện trường mô tả theo lựa chọn; mở lại mỗi phiên thấy đúng dữ liệu và đúng biểu mẫu.

### [F12 Chẩn đoán](spec/features/diagnoses.spec.md)

**Vai trò:** Bác sĩ phụ trách A.

1. **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → tại phiên cần kiểm, bấm **Xem chi tiết phiên khám → B. Chuyên môn** → **Mở chẩn đoán** (dùng phiên MAN).
2. Chọn **Mày đay cảm ứng khác** → để trống mô tả → **Lưu chẩn đoán mạn** → kiểm lỗi → nhập mô tả QA → lưu lại.
3. Chọn **Quay lại hồ sơ (A0)** → đọc chẩn đoán của hồ sơ A và so với nội dung vừa lưu.

**Đối chiếu sau thao tác:** A0 cập nhật từ dữ liệu đã lưu; chọn mục cần mô tả buộc nhập trường tương ứng.

### [F13 Chi tiết tổn thương](spec/features/lesion-details.spec.md)

**Vai trò:** Bác sĩ phụ trách các phiên QA.

1. **Trang chủ → Chi tiết tổn thương** → nhập mã phiên CAP → chọn loại CAP → **Tải bảng tổn thương**.
2. Nhập dòng thứ nhất ở cẳng tay → **+ Thêm dòng** → nhập dòng thứ hai ở cẳng chân → điền trường bắt buộc → **Gửi danh sách**.
3. Chọn **Sửa** trên dòng cẳng tay → đổi ghi chú hoặc mô tả → **Lưu chỉnh sửa** → chọn **Xóa** trên dòng cẳng chân → tải lại cùng bảng.
4. Lặp lại từ Trang chủ với mã phiên MAN và loại MAN. Chọn đặc điểm sẩn phù, nhập giá trị và vị trí theo các trường của mẫu MAN.

**Đối chiếu sau thao tác:** Còn đúng dòng vừa sửa tại đúng phiên và loại tổn thương.

### [F14 Nghiệm pháp](spec/features/provocation-tests.spec.md)

**Vai trò:** Bác sĩ phụ trách phiên mạn của A.

1. **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → tại phiên cần kiểm, bấm **Xem chi tiết phiên khám → B. Chuyên môn** → **Nghiệm pháp kích thích** (dùng phiên MAN).
2. Điền thông tin chuẩn bị → **Thêm dòng nghiệm pháp** → chọn loại và kết quả thử → bỏ trống một trường bắt buộc của loại đó, chẳng hạn tên phương pháp khi chọn loại khác → **Lưu kết quả**.
3. Đọc lỗi → bổ sung trường còn thiếu, nhập ngưỡng theo đơn vị ghi bên cạnh ô và điểm NRS theo loại → **Lưu kết quả → Tải lại**.

**Đối chiếu sau thao tác:** Form báo đúng trường, kết quả đọc lại khớp ngưỡng, đơn vị, NRS theo loại đã chọn.

### [F15 Nhật ký](spec/features/daily-scores.spec.md)

**Vai trò:** Bệnh nhân A có hồ sơ mạn đang theo dõi.

1. **Trang chủ → Nhật ký điểm → Bắt đầu chu kỳ 7 ngày**. Nếu A đang có chu kỳ, chọn dòng có khoảng ngày chứa hôm nay.
2. Chọn **Ghi UAS hôm nay** → chọn sẩn `2` và ngứa `3` → **Gửi điểm ngày…** → **Tải lại** → xem điểm hôm nay và một ngày chưa khai.
3. Thử mở lại thao tác ghi hôm nay → kiểm số bản ghi của ngày đó. Với hồ sơ có phù mạch, mở **Trang chủ → Nhật ký điểm → Lịch sử AAS** để đối chiếu dữ liệu AAS hiện có.

**Đối chiếu sau thao tác:** Điểm UAS ngày bằng 5; lịch sử có một bản cho ngày đó. Ngày chưa khai được thể hiện là thiếu.

### [F16 Hoạt động bệnh và PROM](spec/features/activity-proms.spec.md)

**Vai trò:** Bác sĩ phụ trách A, dùng phiên MAN có hai chu kỳ nhật ký mẫu.

1. **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → tại phiên cần kiểm, bấm **Xem chi tiết phiên khám → B. Chuyên môn** → **Hoạt động bệnh và PROMs**.
2. Trong **Nhật ký người bệnh tự khai**, chọn khoảng ngày của chu kỳ đủ 7 ngày → ghi tổng và số ngày hợp lệ → chọn chu kỳ 6 ngày → tìm ngày thiếu và đối chiếu tổng hiển thị.
3. Cuộn đến **Điểm PROMs đã xác nhận** → nhập điểm UCT mẫu `12` trên thang 16 → **Lưu điểm PROMs → Tải lại** → đối chiếu điểm theo mã phiên. Nếu bản QA có bảng câu hỏi PROM, bỏ trống một câu bắt buộc → thử lưu → điền câu còn thiếu và lưu lại. Nếu chỉ có ô điểm tổng, ghi rõ phần kiểm lỗi theo câu chưa chạy được.

**Đối chiếu sau thao tác:** Chu kỳ đủ hiển thị 7/7 và tổng khớp nhật ký. Chu kỳ thiếu hiển thị 6/7 và chỉ ra ngày chưa ghi. Mở lại đúng phiên thấy UCT 12/16. Nếu bản QA có bảng câu hỏi, kiểm thêm lỗi ở câu bắt buộc bị bỏ trống.

### [F17 Xét nghiệm](spec/features/labs.spec.md)

**Vai trò:** Bác sĩ phụ trách A, sau đó bệnh nhân A.

1. **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → tại phiên cần kiểm, bấm **Xem chi tiết phiên khám → B. Chuyên môn** → **Mở xét nghiệm**.
2. Trong phần chỉ định, thêm hạng mục QA → **Gửi chỉ định** → nhập kết quả mẫu vào trường tương ứng → **Lưu kết quả cận lâm sàng** → ghi mã phiên và giá trị.
3. Đăng nhập bằng A → **Trang chủ → Dặn dò & Tái khám** → nhập cùng mã hồ sơ → **Tải phiên khám** → tại đúng mã phiên, bấm **Xem dặn dò & tái khám** → **Xem kết quả xét nghiệm** → so với giá trị của bác sĩ.
4. Quay về **Danh sách phiên** → mở một phiên khác của A đã chỉ định nhưng còn chờ kết quả → **Xem kết quả xét nghiệm** → đọc trạng thái.

**Đối chiếu sau thao tác:** Kiểm bằng hai tài khoản remote trên cùng backend. Nếu A đang mở sẵn màn hình **Cận lâm sàng**, bấm **Làm mới** sau khi bác sĩ lưu thành công. A thấy đúng kết quả đã xác nhận và phiên còn chờ hiển thị đúng trạng thái.

### [F18 Đơn thuốc](spec/features/prescriptions.spec.md)

**Vai trò:** Bác sĩ phụ trách A, sau đó bệnh nhân A.

1. **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → tại phiên cần kiểm, bấm **Xem chi tiết phiên khám → B. Chuyên môn** → **Mở đơn thuốc → + Kê đơn mới**.
2. Chọn thuốc QA → nhập thời gian dùng, để trống **Liều dùng** → **Kê đơn thuốc** → kiểm lỗi → bổ sung liều → **Kê đơn thuốc**.
3. Ở **Hướng dẫn ngừng thuốc trước lần khám tiếp theo**, chọn **Có** → nhập thuốc cần ngừng, thời gian và mục đích → **Lưu chỉ dẫn ngừng thuốc**.
4. Đăng nhập bằng A → **Trang chủ → Lịch sử hồ sơ** → tìm đúng dòng phiên theo mã và ngày → **Đơn thuốc** → đọc tên thuốc, liều và chỉ dẫn.

**Đối chiếu sau thao tác:** Chặn trường thiếu, tên/liều/chỉ dẫn khớp đơn của đúng phiên.

### [F19 Kho ảnh](spec/features/attachments.spec.md)

**Vai trò:** Bệnh nhân A, dùng hồ sơ QA của mình.

1. Kéo ảnh QA từ Windows thả vào emulator → trong app mở **Trang chủ → Kho ảnh** → nhập mã hồ sơ A → **Mở kho ảnh của hồ sơ**.
2. Trên bản native, chọn **Chụp ảnh** hoặc **Chọn ảnh từ thư viện** → khi Android hỏi quyền, chọn từ chối → thử lại và cấp quyền (qua Cài đặt Android nếu cần) → chụp hoặc chọn đủ 3 ảnh QA.
3. Bấm **Tải lô lên kho ảnh → Tải lại** → đếm từng tệp. Trong lô mới, thử chọn 11 ảnh (bản mock có nút **Thử 11 ảnh (chặn)**).
4. Với lô QA có một tệp tải lỗi, chọn **Tải lại tệp lỗi** ở tệp đó → tải lại kho → so số tệp trước và sau.

**Đối chiếu sau thao tác:** Lô 11 bị chặn. Lô hợp lệ hiện từng tệp sau tải lại; thử lại tệp lỗi không nhân đôi tệp thành công.

### [F20 Theo dõi tổn thương](spec/features/lesion-tracking.spec.md)

**Vai trò:** Bệnh nhân A.

1. **Trang chủ → Nhật ký đợt tổn thương** → điền thông tin đợt QA → **Tạo đợt tổn thương** → chọn đợt vừa tạo.
2. Nhập vị trí, ví dụ cẳng tay → **Thêm vị trí tổn thương** → tại vị trí đó chọn **Xem ảnh vị trí** → **Chọn / tải ảnh từ Kho ảnh** → chọn ảnh thứ nhất và mốc bắt đầu → **Lưu ảnh vào nhật ký**.
3. Giữ nguyên vị trí → thêm ảnh thứ hai cho mốc đỉnh → lưu → cuộn đến **So sánh theo 3 mốc thời gian** → đối chiếu từng ảnh với mốc đã chọn.
4. Tại vị trí QA đang chứa hai ảnh, thử **Xóa vị trí** → đọc phản hồi → **Tải lại** để kiểm tra vị trí và ảnh.

**Đối chiếu sau thao tác:** Ảnh so sánh đúng vị trí/giai đoạn, mục còn phụ thuộc được bảo vệ.

### [F21 Thông báo](spec/features/push-notifications.spec.md)

**Vai trò:** Bệnh nhân A trên máy nhận push, bác sĩ phụ trách A trên phiên đăng nhập riêng.

1. A vào **Trang chủ → Cài đặt → Cài đặt thông báo** → cho phép thông báo và bật nhận push theo TC7.
2. Bác sĩ vào **Trang chủ → Phiên khám & Tái khám** → nhập mã hồ sơ của A → **Tải phiên khám** → tại phiên cần kiểm, bấm **Xem chi tiết phiên khám → B. Chuyên môn** → **Mở xét nghiệm** → nhập kết quả QA mới → **Lưu kết quả cận lâm sàng** → ghi giờ gửi và mã phiên.
3. Trên máy A, chạm thông báo → đối chiếu mã phiên → **Trang chủ → Thông báo** → chọn **Mở tin** ở sự kiện vừa nhận → **Làm mới** → kiểm trạng thái đã đọc. Lặp với ba trạng thái ứng dụng và các trường hợp quyền/đổi tài khoản trong TC7.

**Đối chiếu sau thao tác:** Trạng thái đọc được giữ; log gửi và thông báo đến khớp cùng sự kiện.

### [F22 Biểu mẫu động](spec/features/dynamic-forms.spec.md)

**Vai trò:** Bác sĩ phụ trách A, dùng mẫu dành cho bác sĩ có câu bắt buộc và câu phụ thuộc.

1. **Trang chủ → Biểu mẫu động → Chọn mẫu** → nhập mã hồ sơ A → **Áp dụng hồ sơ** → tìm mẫu QA → ghi phiên bản → **Mở biểu mẫu**.
2. Bỏ trống một câu bắt buộc → **Lưu câu trả lời** → cuộn tới câu báo lỗi → nhập câu trả lời.
3. Chọn đáp án cha làm hiện câu con → điền câu con → đổi đáp án cha để ẩn câu con → **Lưu câu trả lời → Lịch sử** → đối chiếu hồ sơ, phiên bản và nội dung gửi.

**Đối chiếu sau thao tác:** Lần đầu báo lỗi, lần sau lưu được đúng phiên bản; câu con đã ẩn không được gửi.

### [F23 Cơ sở khám](spec/features/topology.spec.md)

**Vai trò:** Quản trị viên (Admin), dùng danh mục QA có ít nhất hai chi nhánh.

1. **Trang chủ → Chi nhánh & Phòng khám** → chọn chi nhánh thứ nhất → chọn một khoa → chọn một phòng của khoa → ghi tên ba mục.
2. Chọn chi nhánh thứ hai → xem lại khoa, phòng đang chọn và các phòng trong danh sách.
3. Chọn chi nhánh có phòng trực thuộc → chọn **Tất cả khoa** → chọn phòng trực thuộc chi nhánh → **Tải lại danh mục** → đối chiếu tên phòng và chi nhánh.

**Đối chiếu sau thao tác:** Xóa lựa chọn cũ không còn hợp lệ; phòng hiển thị đúng cấp, tải lại đúng cơ sở.

### [F24 Tài khoản và quyền](spec/features/admin-users-rbac.spec.md)

**Vai trò:** Quản trị viên (Admin), sau đó nhân viên QA vừa tạo.

1. Admin vào **Trang chủ → Tài khoản và phân quyền → Tạo tài khoản** → nhập thông tin người QA mới → **1. Tạo người**.
2. Nhập tên đăng nhập và mật khẩu QA → chọn vai trò **Bác sĩ** → **2. Tạo tài khoản** → điền thông tin hồ sơ nhân viên → **3. Tạo hồ sơ nhân viên**.
3. Chọn nơi công tác → **4. Phân công nhân sự** → quay về danh sách tài khoản → mở **Chi tiết** của nhân viên và đối chiếu phân công.
4. Vào **Cài đặt → Đăng xuất** → đăng nhập bằng bác sĩ vừa tạo → **Trang chủ → Tìm bệnh nhân** → kiểm tra mở được danh sách. Quay về **Trang chủ** → kiểm tra mục **Tài khoản và phân quyền** chỉ xuất hiện với Admin. Ghi kết quả riêng cho ca quản trị web khi chạy trên môi trường web QA.

**Đối chiếu sau thao tác:** Đúng phân công và quyền hiệu lực. Kiểm riêng màn quản trị trên nền tảng mà đặc tả yêu cầu.

Với thao tác ghi, lặp các ca §7 có mạng chậm, bấm hai lần, đưa app xuống nền và mất phản hồi sau khi gửi. Khi kết quả chưa rõ, tải lại đúng bản ghi trước khi thử lại. Kiểm số bản ghi và giá trị sau tải lại. Phần quản trị web, SMS, đồng bộ HIS và hạ tầng push cần ghi kết quả theo đúng môi trường đã chạy. [Quy tắc cache, lỗi và phân quyền](spec/02-cross-cutting-concerns.md)

## 4. Kiểm tra tự động bổ trợ

Tại thư mục `mobile` đã cài dependencies, chạy `npm.cmd run check` để kiểm TypeScript và bộ test Node. Với Maestro CLI đã cài và một thiết bị QA dành riêng đang kết nối, có thể chạy flow từ **thư mục gốc repo**. Ví dụ F02 tạo tài khoản thật trong backend QA, đổi mật khẩu, chuyển trạng thái mạng và xóa trạng thái ứng dụng lúc bắt đầu. Dùng số QA chưa đăng ký cho mỗi lượt, thay ba giá trị minh họa trước khi chạy.

```powershell
maestro test -e PHONE=SO_QA_MOI -e INITIAL_PASSWORD=MatKhauQA1x -e NEXT_PASSWORD=MatKhauQA2x .maestro/account-recovery-remote.yaml
```

Kiểm tra mạng đã bật lại sau flow. Đọc bước assertion cuối cùng trong log để biết flow đã xác minh tới đâu. Các flow fixture cần đúng bản/môi trường fixture. [Flow F02 remote](.maestro/account-recovery-remote.yaml) · [Danh sách flow](.maestro)

**Ưu tiên kiểm lại từ lần trước.** Báo cáo ngày 29/11/2026 ghi nhận 21 PASS, 1 FAIL, 2 BLOCKED trên Pixel_8 giả lập. F03 remote bị từ chối đăng nhập sau đăng ký. F19 dừng trước khi tải lô ảnh. F22 dừng ở bước tìm phản hồi khi bỏ trống câu trả lời. Khi thử tay, ghi rõ nút có bấm được không, nội dung sau khi bấm và dữ liệu sau khi mở lại. Nhiều tính năng khác mới có kết quả trên mock. [Báo cáo và log từng ca](qa-retest-2026-11-29/report.md)

## 5. Mẫu ghi kết quả

Sao chép dòng dưới cho từng ca và từng thiết bị. **PASS** khi quan sát đủ kết quả mong đợi, **FAIL** khi đủ điều kiện chạy và kết quả sai, **BLOCKED** khi thiếu điều kiện để kiểm chứng, **CHƯA CHẠY** khi chưa thực hiện. Nếu flow dừng vì selector, ghi bước cuối cùng đã chạy và kiểm tay phần còn lại.

| Mã ca | Thiết bị / OS / build | Nguồn / vai trò / mã dữ liệu QA | Mạng và bước làm | Mong đợi | Thực tế | Trạng thái | Ảnh/video/log |
|---|---|---|---|---|---|---|---|
| TC6 | … | remote / bệnh nhân A / phiên … | Mở kết quả online → ngắt mạng → đóng/mở app | Cùng kết quả, nhãn offline và giờ tải | … | CHƯA CHẠY | … |

Khi báo lỗi, thêm bước tái hiện ngắn nhất và giờ xảy ra. Che số điện thoại, mật khẩu, OTP, token và dữ liệu định danh trong bằng chứng. Ghi model AVD, API, chế độ mock/remote và kết quả TC3–TC7. Để riêng các ca cần chạy lại trên máy thật. Giữ các ca còn thiếu thiết bị, dữ liệu hoặc dịch vụ ở trạng thái thực tế.
