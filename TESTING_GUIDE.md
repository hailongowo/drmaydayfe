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

Mỗi dòng dưới đây là một ca bắt đầu. Để kết luận đạt **toàn bộ một tính năng**, mở liên kết ở đầu dòng và chạy từng ô trong **§7 Acceptance Criteria** trên máy ảo. §2 mô tả màn hình, §4 mô tả API/lỗi, §5 mô tả offline. Ghi một dòng kết quả cho từng ô, ví dụ `F05-AC02`. Nếu yêu cầu kiểm payload, đối chiếu request trong log QA đã che dữ liệu hoặc đọc lại bản ghi qua API được cấp quyền. Chỉ đánh dấu phần đã quan sát được.

| Ca | Thao tác | Đối chiếu sau thao tác |
|---|---|---|
| [F01 Đăng nhập](spec/features/auth-login.spec.md) | Chạy TC3–TC5, sau đó mở màn riêng với phiên QA đã hết hạn. | Về đăng nhập một lần, không hiện lại dữ liệu riêng khi bấm Back. |
| [F02 Khôi phục tài khoản](spec/features/account-recovery.spec.md) | Đăng ký bằng số QA mới, đăng nhập, đổi mật khẩu rồi đăng xuất. Dùng Quên mật khẩu, thử mã hết hạn, gửi lại và nhập mã SMS mới. | Mã hết hạn bị từ chối. Mật khẩu mới đăng nhập được, mật khẩu cũ bị từ chối. Giữ số 0 đầu nếu mã có số 0. |
| [F03 Hồ sơ cá nhân](spec/features/profile.spec.md) | Tạo bệnh nhân với năm sinh 1989 và giới tính Khác, đăng nhập ngay bằng số ở xác nhận. Mở Hành chính, sửa trường được phép và BHYT, mở lại offline. Với tài khoản liên kết HIS mở bản HIS đã lưu. | Đúng năm sinh, mã người, mã tài khoản và giá trị vừa sửa. Trường liên kết chỉ đọc theo đặc tả. Nếu login lỗi, ghi riêng bước đăng ký và bước bị chặn. |
| [F04 Sàng lọc](spec/features/patient-triage.spec.md) | Khi chưa đăng nhập và mất mạng, chọn lần lượt từng dấu hiệu đỏ, mở xác nhận gọi rồi hủy. Chạy lại với cả bốn âm tính, thử thời gian dưới và đúng 6 tuần. | Dấu hiệu đỏ dừng bảng hỏi. Hủy không gọi. Âm tính cho tiếp tục định danh, dưới 6 tuần vào A, đúng 6 tuần vào B. |
| [F05 Bảng hỏi](spec/features/patient-intake.spec.md) | Chạy trọn A.1–A.9 và B.1–B.8. Ở B chọn cả sẩn và phù, nhập B.4, đổi thành chỉ sẩn, xem lại rồi gửi. | B.3 giữ giá trị, B.4 bị ẩn và không có trong dữ liệu gửi. Lịch sử ghi đúng hồ sơ. |
| [F06 Danh sách bệnh nhân](spec/features/patient-directory.spec.md) | Bác sĩ tìm theo số A, lọc giới/năm sinh, chuyển trang nếu có. Chọn A rồi quay lại tạo một bệnh nhân mới. | Hồ sơ mở đúng A. Bệnh nhân mới tìm lại được theo số vừa nhập. |
| [F07 Bệnh án](spec/features/medical-records.spec.md) | Chọn A, tạo/nhận hồ sơ, thử tạo trùng hồ sơ đang hoạt động, sau đó chốt một hồ sơ QA dùng riêng. | Danh sách phản ánh đúng người phụ trách và trạng thái, lần tạo trùng có phản hồi theo đặc tả. |
| [F08 Phiên khám](spec/features/encounters-follow-up.spec.md) | Mở phiên đầu, nhập nháp ở các tab, quay lại. Tạo tái khám, thử ngày không hợp lệ rồi sửa, nhập dặn dò và lưu hai lần liên tiếp. | Khôi phục đúng nháp, chỉ có một lần tái khám. Bệnh nhân thấy đúng dặn dò, phần tóm tắt nội bộ chỉ dành cho người có quyền. |
| [F09 Bệnh sử](spec/features/clinical-history.spec.md) | Bệnh nhân khai tiền sử, bật nhánh nhiễm trùng rồi bỏ chọn. Bác sĩ mở lại và duyệt. | Dữ liệu khai trước hiển thị đúng, giá trị con đã ẩn bị loại, quyền sửa phù hợp trạng thái duyệt. |
| [F10 Sinh hiệu](spec/features/vital-signs.spec.md) | Trong phiên khám, thử SpO₂ 101%, sửa thành 98%, ghi hai lần đo khác giờ. | Chặn giá trị ngoài miền; lịch sử giữ đúng hai thời điểm và giá trị tương ứng. |
| [F11 Khám lâm sàng](spec/features/exam-findings.spec.md) | Mở riêng phiên cấp (CAP) và mạn (MAN), chọn vị trí phù “Khác” ở phiên mạn, nhập và lưu. | Hiện trường mô tả theo lựa chọn; mở lại mỗi phiên thấy đúng dữ liệu và đúng biểu mẫu. |
| [F12 Chẩn đoán](spec/features/diagnoses.spec.md) | Bác sĩ lưu chẩn đoán phù hợp loại phiên, thử nhánh cảm ứng “Khác”, quay về A0. | A0 cập nhật từ dữ liệu đã lưu; chọn mục cần mô tả buộc nhập trường tương ứng. |
| [F13 Chi tiết tổn thương](spec/features/lesion-details.spec.md) | Trong CAP/MAN, thêm hai dòng có vị trí khác nhau, sửa một dòng, xóa dòng kia rồi tải lại. | Còn đúng dòng vừa sửa tại đúng phiên và loại tổn thương. |
| [F14 Nghiệm pháp](spec/features/provocation-tests.spec.md) | Bác sĩ ghi thông tin chuẩn bị và kết quả nghiệm pháp mẫu; thử thiếu đơn vị hoặc thông tin bắt buộc theo loại, bổ sung rồi lưu. | Form báo đúng trường, kết quả đọc lại khớp ngưỡng, đơn vị, NRS theo loại đã chọn. |
| [F15 Nhật ký](spec/features/daily-scores.spec.md) | Với A đủ điều kiện, mở chu kỳ 7 ngày, nhập UAS với sẩn 2 và ngứa 3, thử ghi trùng ngày. Kiểm thêm AAS với hồ sơ có phù mạch. | Điểm UAS ngày bằng 5; lịch sử có một bản cho ngày đó. Ngày chưa khai được thể hiện là thiếu. |
| [F16 Hoạt động bệnh và PROM](spec/features/activity-proms.spec.md) | So sánh chu kỳ mẫu đủ 7 ngày với chu kỳ chỉ có 6 ngày. Điền một thang PROM theo đặc tả rồi bỏ trống một câu bắt buộc. | Tổng và số ngày hợp lệ khớp nhật ký. Phân biệt thiếu dữ liệu và điểm 0, báo câu chưa trả lời. |
| [F17 Xét nghiệm](spec/features/labs.spec.md) | Bác sĩ lập chỉ định, lưu kết quả mẫu cho phiên A. Bệnh nhân mở cùng phiên, rồi mở phiên chưa có kết quả. | A thấy đúng kết quả đã xác nhận; phiên còn chờ hiển thị đúng trạng thái. |
| [F18 Đơn thuốc](spec/features/prescriptions.spec.md) | Bác sĩ thêm thuốc mẫu, thử bỏ liều rồi bổ sung, thêm chỉ dẫn ngừng, lưu. A mở đơn từ lịch sử. | Chặn trường thiếu, tên/liều/chỉ dẫn khớp đơn của đúng phiên. |
| [F19 Kho ảnh](spec/features/attachments.spec.md) | Kéo ảnh QA từ Windows thả vào emulator, rồi thử từ chối và cấp quyền ảnh, chụp/chọn 3 ảnh, tải lên. Thử chọn 11 ảnh trong một lô và thử lại một ảnh tải lỗi. | Lô 11 bị chặn. Lô hợp lệ hiện từng tệp sau tải lại; thử lại tệp lỗi không nhân đôi tệp thành công. |
| [F20 Theo dõi tổn thương](spec/features/lesion-tracking.spec.md) | Tạo đợt, thêm vị trí và ảnh ở hai giai đoạn, mở so sánh; thử xóa mục cha còn ảnh. | Ảnh so sánh đúng vị trí/giai đoạn, mục còn phụ thuộc được bảo vệ. |
| [F21 Thông báo](spec/features/push-notifications.spec.md) | Chạy TC7, mở hộp thư, đánh dấu đọc và tải lại. | Trạng thái đọc được giữ; log gửi và thông báo đến khớp cùng sự kiện. |
| [F22 Biểu mẫu động](spec/features/dynamic-forms.spec.md) | Mở mẫu đúng vai trò, để trống câu bắt buộc rồi bấm lưu, cuộn tới lỗi; điền đủ, đổi lựa chọn cha và gửi lại. | Lần đầu báo lỗi, lần sau lưu được đúng phiên bản; câu con đã ẩn không được gửi. |
| [F23 Cơ sở khám](spec/features/topology.spec.md) | Chọn chi nhánh → khoa → phòng rồi đổi chi nhánh; kiểm thêm phòng trực thuộc chi nhánh ngoài khoa. | Xóa lựa chọn cũ không còn hợp lệ; phòng hiển thị đúng cấp, tải lại đúng cơ sở. |
| [F24 Tài khoản và quyền](spec/features/admin-users-rbac.spec.md) | Admin tạo một nhân viên QA, cấp vai trò và phân công. Đăng nhập bằng nhân viên đó, mở một mục được cấp và một mục bị hạn chế. | Đúng phân công và quyền hiệu lực. Kiểm riêng màn quản trị trên nền tảng mà đặc tả yêu cầu. |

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
