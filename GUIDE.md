# Hướng dẫn Cài đặt, Chạy và Kiểm thử DrMayDay (IT4788)

Tài liệu này hướng dẫn chi tiết cách khởi chạy **Backend (Docker)**, cấu hình **Mobile (Expo / React Native)** ở cả hai chế độ **QA Mock (đủ 24/24 tính năng)** và **Remote (Backend thật)**, chạy trên **Android Emulator / iOS Simulator / điện thoại thật**, cũng như chạy **kiểm thử tự động (305 test)** và **kiểm thử thủ công theo 7 tiêu chí nghiệm thu**.

> **Lưu ý cho Windows PowerShell:** Nếu máy chặn thực thi script `.ps1`, thay `npm` bằng `npm.cmd` và `npx` bằng `npx.cmd`.

---

## 1. Yêu cầu môi trường

- **Node.js:** `>= 22.18.0` (kiểm tra bằng `node -v`).
- **Docker Desktop:** (đã bật WSL2 trên Windows) để chạy Backend + PostgreSQL 16 + Redis 7.
- **Android Emulator:** Android Studio (kèm Android SDK Platform-Tools `adb` và ít nhất 1 AVD, ví dụ Pixel 8).
- **iOS Simulator:** Máy Mac có Xcode + iOS Simulator (hoặc dùng **iPhone thật** cài ứng dụng **Expo Go** / bản build ký).
- **Git / PowerShell / Terminal.**

---

## 2. Chạy Backend bằng Docker

Thư mục backend nằm tại [`backend/`](backend/), gồm `docker-compose.yml` khởi chạy 3 service:
- `drmayday-postgres` (PostgreSQL 16, tự nạp schema [`backend/sql/init.sql`](backend/sql/init.sql), cổng host mặc định **`5433`**)
- `drmayday-redis` (Redis 7, cổng host mặc định **`6379`**)
- `drmayday-app` (Spring Boot API, cổng host mặc định **`8080`**)

### 2.1. Khởi chạy lần đầu

```powershell
cd backend

# Tạo file .env từ mẫu (chỉ làm lần đầu)
Copy-Item .env.example .env

# Build và chạy toàn bộ stack ở chế độ nền
docker compose up -d --build
```

> Nếu cổng `8080` trên máy đang bị chiếm, sửa `APP_HOST_PORT=18080` trong `backend/.env` rồi chạy lại `docker compose up -d`.

### 2.2. Kiểm tra Backend đã sẵn sàng

```powershell
# Xem trạng thái container (postgres & redis phải healthy, app đang Up)
docker compose ps

# Xem log khởi động Spring Boot (chờ dòng "DatabaseSeeder completed sample data initialization successfully.")
docker compose logs -f app
```

Kiểm tra nhanh API đăng nhập bằng PowerShell:

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/login" `
  -ContentType "application/json" `
  -Body '{"phone":"0900000001","password":"Admin@123"}'
```

### 2.3. Tài khoản mặc định do Backend tự seed (`DatabaseSeeder`)

| Vai trò | Số điện thoại | Mật khẩu | Ghi chú |
|---|---|---|---|
| **Quản trị viên (`admin`)** | `0900000001` | `Admin@123` | Tạo thêm tài khoản `bac_si` / `dieu_duong` qua F24 hoặc API `/api/v1/admin/*` |
| **Bệnh nhân (`benh_nhan`)** | `0912345678` | `Patient@123` | Đã có sẵn hồ sơ bệnh nhân mẫu |

### 2.4. Dừng / Reset sạch dữ liệu Docker

```powershell
cd backend

# Dừng container (giữ nguyên dữ liệu DB)
docker compose down

# Dừng và XÓA SẠCH volume PostgreSQL + Redis (khi muốn seed lại từ đầu)
docker compose down -v
docker compose up -d --build
```

---

## 3. Cài đặt & Cấu hình Mobile (`mobile/`)

### 3.1. Cài dependencies

```powershell
cd mobile
npm.cmd install
```

### 3.2. Chọn chế độ cấu hình trong `mobile/.env`

Tạo file `mobile/.env` (copy từ [`mobile/.env.example`](mobile/.env.example)).

> **Quan trọng:** Mỗi khi thay đổi nội dung `mobile/.env`, **bắt buộc** khởi động lại Metro với cờ xóa cache (`npx.cmd expo start -c`) vì Expo inline các biến `EXPO_PUBLIC_*` vào bundle.

#### Phương án A · Chế độ QA Mock đầy đủ (24/24 tính năng, không cần Backend)

Phù hợp để test toàn bộ luồng UI/UX, cả các tính năng backend chưa có API (`[MISSING]`), kiểm thử kịch bản lỗi (`slow`, `offline-before`, `offline-after`, ...):

```env
EXPO_PUBLIC_API_ORIGIN=https://api.example.invalid
EXPO_PUBLIC_AUTH_SOURCE=mock

# Bật toàn bộ tính năng QA opt-in (F02 signup, F04–F06, F08, F14–F16, F19–F22)
EXPO_PUBLIC_RECOVERY_QA=1
EXPO_PUBLIC_TRIAGE_QA=1
EXPO_PUBLIC_PATIENT_INTAKE_QA=1
EXPO_PUBLIC_PATIENT_DIRECTORY_QA=1
EXPO_PUBLIC_ENCOUNTERS_QA=1
EXPO_PUBLIC_PROVOCATION_TESTS_QA=1
EXPO_PUBLIC_DAILY_SCORES_QA=1
EXPO_PUBLIC_ACTIVITY_PROMS_QA=1
EXPO_PUBLIC_ATTACHMENTS_QA=1
EXPO_PUBLIC_LESION_TRACKING_QA=1
EXPO_PUBLIC_NOTIFICATIONS_QA=1
EXPO_PUBLIC_DYNAMIC_FORMS_QA=1

# Các tính năng kế thừa EXPO_PUBLIC_AUTH_SOURCE (F03, F07, F09–F13, F17–F18, F23–F24) tự động dùng mock.
```

**Danh sách tài khoản QA Mock** (mật khẩu chung: **`Demo-only-41`**, mã OTP mô phỏng F02: **`012345`**):

| Số điện thoại | Vai trò | Mã tài khoản (`accountId`) | Ghi chú test |
|---|---|---|---|
| `0900000041` | Bệnh nhân (`benh_nhan`) | `41` (`personId: 1041`) | Chính chủ hồ sơ `63`, có thông báo F21 (`81`/`82`/`83`) |
| `0900000042` | Bác sĩ (`bac_si`) | `42` (`personId: 1042`) | Bác sĩ được phân công trên hồ sơ mẫu |
| `0900000043` | Điều dưỡng (`dieu_duong`) | `43` | Kiểm tra phân quyền chặn trên F05–F20, F22, F24 |
| `0900000044` | Quản trị viên (`admin`) | `44` | Toàn quyền quản trị F07, F13, F14, F18, F22, F23, F24 |
| `0900000045` | Bệnh nhân khác (`benh_nhan`) | `45` (`personId: 1045`) | Có dữ liệu HIS mô phỏng (F03), dùng test chặn IDOR `403/3106` |

#### Phương án B · Chế độ Remote (kết nối Backend Docker thật)

```env
# Chọn ĐÚNG 1 trong các dòng EXPO_PUBLIC_API_ORIGIN dưới đây theo thiết bị bạn chạy:
# 1) Android Emulator (AVD):
EXPO_PUBLIC_API_ORIGIN=http://10.0.2.2:8080
# 2) iOS Simulator (macOS) hoặc Android Emulator/máy thật đã chạy `adb reverse tcp:8080 tcp:8080`:
# EXPO_PUBLIC_API_ORIGIN=http://127.0.0.1:8080
# 3) Điện thoại thật (iPhone/Android) cùng Wi-Fi LAN với máy tính (thay bằng IPv4 thật từ `ipconfig`):
# EXPO_PUBLIC_API_ORIGIN=http://192.168.1.100:8080

EXPO_PUBLIC_AUTH_SOURCE=remote
```

> Ở chế độ `remote`, các tính năng phụ thuộc API `[MISSING]` sẽ tự động tắt hoặc trả `unsupported` (0 HTTP call) và **không bao giờ fallback sang mock** khi backend trả lỗi.

---

## 4. Chạy App trên Simulator / Emulator và Điện thoại thật

### 4.1. Khởi động Expo Metro Bundler

```powershell
cd mobile
npx.cmd expo start -c
```

Trong cửa sổ terminal của Expo, bạn có thể nhấn phím tắt:
- **`a`**: Mở trên Android Emulator đang chạy (hoặc máy Android cắm USB).
- **`i`**: Mở trên iOS Simulator (chỉ trên macOS).
- **`r`**: Reload app.
- **`shift + m`**: Mở Dev Menu.

### 4.2. Chạy trên Android Emulator (Windows / macOS)

1. Mở **Android Studio → More Actions → Virtual Device Manager** và bấm **Play** khởi động 1 máy ảo (ví dụ `Pixel_8_API_35` hoặc `Pixel_8_API_36`).
   - Hoặc chạy từ dòng lệnh:
     ```powershell
     # Liệt kê danh sách AVD đã cài
     emulator -list-avds
     # Khởi chạy AVD
     emulator -avd <Ten_AVD>
     ```
2. Kiểm tra thiết bị đã nhận qua `adb`:
   ```powershell
   adb devices
   ```
3. *(Tùy chọn, rất tiện khi chạy Remote với Docker localhost)* Chuyển tiếp cổng `8080` từ Emulator về máy host:
   ```powershell
   adb reverse tcp:8080 tcp:8080
   ```
   Khi đã chạy lệnh này, bạn có thể đặt `EXPO_PUBLIC_API_ORIGIN=http://127.0.0.1:8080` cho cả Android Emulator lẫn máy Android cắm USB.
4. Ở terminal `npx.cmd expo start -c`, bấm phím **`a`** để mở app bằng Expo Go.

### 4.3. Chạy trên iOS Simulator (macOS)

1. Cài Xcode từ App Store và bật Command Line Tools (`Xcode → Settings → Locations`).
2. Mở Simulator (`open -a Simulator`), chọn một máy ảo iPhone.
3. Trong terminal `npx expo start -c`, bấm phím **`i`**.
4. Nếu chạy Remote với Docker trên cùng máy Mac, đặt `EXPO_PUBLIC_API_ORIGIN=http://127.0.0.1:8080`.

### 4.4. Chạy trên Điện thoại thật (iPhone & Android)

1. Cài ứng dụng **Expo Go** (tương thích SDK 56) trên iPhone (App Store) / Android (Google Play).
2. Đảm bảo điện thoại và máy tính **cùng mạng Wi-Fi** (hoặc chạy `npx.cmd expo start -c --tunnel` nếu mạng trường/công ty chặn LAN).
3. Quét mã QR hiển thị trên terminal:
   - **iPhone:** Mở app Camera mặc định → quét QR → mở trong Expo Go.
   - **Android:** Mở Expo Go → **Scan QR code**.
4. Nếu chạy **Remote** với Docker trên máy tính:
   - Lấy IPv4 máy tính bằng `ipconfig` (Windows) hoặc `ifconfig` (macOS), đặt `EXPO_PUBLIC_API_ORIGIN=http://<IP_MAY_TINH>:8080`.
   - Mở tường lửa Windows cho cổng `8080` (TCP Inbound) nếu điện thoại không gọi được vào máy tính.

> **Lưu ý nghiệm thu bản cài độc lập (TC1, TC2, TC5, TC6):** Expo Go không nạp lại JS bundle khi khởi động nguội (cold start) trong chế độ máy bay và không hỗ trợ full scheme `drmayday://` độc lập. Để nghiệm thu đầy đủ **cold start offline**, **deep link `drmayday://...`** và **push thật**, cần build bản cài ký (Development/Preview Build qua `npx expo prebuild` hoặc EAS Build).

---

## 5. Chạy Kiểm thử tự động & Export Bundle

### 5.1. Chạy toàn bộ Typecheck + 305 Unit/Integration Test

```powershell
cd mobile
npm.cmd run check
```

Lệnh này chạy lần lượt:
1. `tsc --noEmit` (kiểm tra kiểu TypeScript toàn bộ dự án)
2. `node --test tests/*.test.mjs` (toàn bộ **305 test** phủ đủ 24 tính năng F01–F24)

Nếu muốn chạy riêng 1 tính năng (ví dụ F17 hoặc F24):

```powershell
cd mobile
node --test tests/labs.test.mjs
node --test tests/admin-rbac.test.mjs
```

Nếu máy yếu và gặp test timeout khi chạy song song mặc định, dùng:

```powershell
cd mobile
node --test --test-concurrency=2 tests/*.test.mjs
```

### 5.2. Chạy Export Bundle iOS & Android (kiểm tra đóng gói Hermes)

```powershell
cd mobile

# Export bản QA Mock
$env:EXPO_PUBLIC_AUTH_SOURCE="mock"
$env:EXPO_PUBLIC_API_ORIGIN="https://api.example.invalid"
npx.cmd expo export --clear --platform ios --platform android --output-dir dist/check-qa

# Export bản Remote
$env:EXPO_PUBLIC_AUTH_SOURCE="remote"
$env:EXPO_PUBLIC_API_ORIGIN="http://127.0.0.1:8080"
npx.cmd expo export --clear --platform ios --platform android --output-dir dist/check-remote
```

### 5.3. Chạy Test của Backend (nếu cần)

```powershell
cd backend
.\mvnw.cmd test
```

---

## 6. Kiểm thử các kịch bản đặc biệt & Deep Link

### 6.1. Kích hoạt kịch bản lỗi / mạng chậm (Mock Scenarios)

Trong `mobile/.env` (chế độ `mock`), bạn có thể đặt biến `EXPO_PUBLIC_<FEATURE>_MOCK_SCENARIO` để test từng kịch bản cụ thể (ví dụ `EXPO_PUBLIC_AUTH_MOCK_SCENARIO`, `EXPO_PUBLIC_LABS_MOCK_SCENARIO`, `EXPO_PUBLIC_PRESCRIPTIONS_MOCK_SCENARIO`, ...):

| Giá trị scenario | Hành vi mô phỏng | Dùng để test |
|---|---|---|
| `happy` | Phản hồi thành công sau 250 ms | Luồng chuẩn |
| `slow` | Trễ 2 giây | Xoay màn hình, đưa về nền/mở lại, chống bấm gửi 2 lần (double-submit) |
| `empty` | Trả danh sách rỗng `[]` | Trạng thái Empty |
| `offline-before` | Lỗi mất mạng trước khi gửi | Giữ form/nháp, không ghi nhầm cache |
| `offline-after` | Server đã ghi nhưng mất phản hồi về app | Trạng thái `"Chưa xác nhận"` + đối soát bằng `GET`, không tạo trùng |
| `bad-request` / `unauthorized` / `forbidden` / `not-found` / `server-error` / `malformed` | Trả mã lỗi HTTP/JSON tương ứng | Xử lý lỗi, `401` khóa phiên, `403` chặn quyền, `malformed` không ghi đè cache |

### 6.2. Test Deep Link (`drmayday://...`)

- **Android Emulator / máy Android cắm USB:**
  ```powershell
  adb shell am start -W -a android.intent.action.VIEW -d "drmayday://home"
  adb shell am start -W -a android.intent.action.VIEW -d "drmayday://labs?examId=82&recordId=61"
  adb shell am start -W -a android.intent.action.VIEW -d "drmayday://prescriptions?examId=83&recordId=61"
  adb shell am start -W -a android.intent.action.VIEW -d "drmayday://topology?branchId=1"
  adb shell am start -W -a android.intent.action.VIEW -d "drmayday://admin-rbac"
  ```
- **iOS Simulator (macOS):**
  ```sh
  xcrun simctl openurl booted "drmayday://labs?examId=82&recordId=61"
  xcrun simctl openurl booted "drmayday://admin-rbac"
  ```

### 6.3. Checklist kiểm thử thủ công theo 7 tiêu chí nghiệm thu (`docs/tieuchi.txt`)

1. **TC1 & TC2 (iPhone thật & Android thật):** Cài bản chạy trên cả 2 nền tảng; test nút Back phần cứng Android, xoay màn hình, đưa app về nền rồi mở lại.
2. **TC3 (Đăng nhập):** Đăng nhập lần lượt 4 vai trò (`benh_nhan`, `bac_si`, `dieu_duong`, `admin`), xác nhận trang chủ và quyền truy cập đúng vai trò.
3. **TC4 (Sai dữ liệu đăng nhập):** Thử bỏ trống, sai định dạng SĐT, sai mật khẩu (`3008`), tài khoản không tồn tại (`3007`) → hiện lỗi rõ, giữ SĐT đã nhập, sửa đúng đăng nhập thành công.
4. **TC5 (Logout offline):** Đang xem dữ liệu y tế (F03, F07, F17, F18, F24...) → bật **Chế độ máy bay** → vào Cài đặt bấm **Đăng xuất** → tắt hẳn app (force-quit) và mở lại, thử bấm Back / mở deep link `drmayday://...` / bấm thông báo cũ → bắt buộc chỉ vào màn đăng nhập/công khai, không lộ cache cũ.
5. **TC6 (Cache offline):** Mở hồ sơ/đơn thuốc/xét nghiệm/chi nhánh khi có mạng → bật **Chế độ máy bay** → khởi động lại app trong phiên còn hạn → xem được đúng bản đã lưu kèm mốc giờ tải cuối và nhãn ngoại tuyến.
6. **TC7 (Push notification):**
   - Trong bản QA (`EXPO_PUBLIC_NOTIFICATIONS_QA=1`), mở **Hộp thư thông báo (F21)** để test mở thẳng đích phiên khám (`appointment` → `81`), xét nghiệm (`lab_result` → `82`), đơn thuốc (`prescription` → `83`) và test chặn tài khoản khác chủ.
   - Push thật qua FCM/APNs yêu cầu chứng thư và dịch vụ đẩy phía backend.

---

## 7. Xử lý lỗi thường gặp

- **Đổi `.env` nhưng app vẫn chạy chế độ cũ:** Tắt Metro, chạy lại `npx.cmd expo start -c` (cờ `-c` xóa cache Metro).
- **Android Emulator không kết nối được `127.0.0.1:8080`:** Dùng `http://10.0.2.2:8080` hoặc chạy `adb reverse tcp:8080 tcp:8080`.
- **Docker báo lỗi trùng cổng `5433` hoặc `8080`:** Đổi `DB_HOST_PORT` / `APP_HOST_PORT` trong `backend/.env` rồi chạy lại `docker compose up -d`.
- **Lỗi `403` khi gọi một số API Remote trên Backend thật:** Một số controller backend hiện có chênh lệch quyền/định danh đã được ghi nhận rõ trong [`CHECKPOINTS.md`](CHECKPOINTS.md) (ví dụ: `VitalSignsController`/`ExamFindingsController`/`LesionDetailsController` dùng role tiếng Anh `DOCTOR`/`PATIENT` thay vì `BAC_SI`/`BENH_NHAN`, hoặc `checkPatientAccess` so `patient_id` với `account_id` thay vì `person_id`). App không tự ý vượt quyền hay fallback sang mock; khi kiểm thử các luồng này trước khi backend sửa, dùng chế độ **QA Mock**.
