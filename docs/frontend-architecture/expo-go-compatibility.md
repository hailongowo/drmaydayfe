# Ma trận Expo Go 58

Ngày 14/12/2026. [Expo Go](https://expo.dev/expo-go) liệt kê SDK 58, [App Store Hoa Kỳ](https://apps.apple.com/us/app/expo-go/id982107779) đã ghi hỗ trợ SDK 58 trong lịch sử 58.0.8. Đây là bằng chứng mới hơn thông báo chờ phát hành ở [changelog](https://expo.dev/changelog/sdk-58). Đến hết P71 kiểm phiên bản và mở ứng dụng qua ADB trên Android Emulator. Chỉ ở QA cuối P72 mới kiểm QR trên Android thật và iPhone thật. Theo [hướng dẫn cài đặt](https://docs.expo.dev/get-started/set-up-your-environment/?device=physical&platform=ios) đăng nhập cùng tài khoản Expo trên CLI và Go khi được yêu cầu. Nếu thiếu bản tương thích, dừng xác nhận thiết bị. Không đổi SDK hay build.

Phân loại theo khả năng runtime ở [từng package](technology-stack.md), độc lập với trạng thái API và kết quả QA. EXPO_GO_SUPPORTED có API dùng được trên cả hai OS. PLATFORM_LIMITED cần xử lý khác nhau. UNVERIFIED chưa đủ bằng chứng. DEVELOPMENT_BUILD_REQUIRED chỉ ghi nhận ranh giới, không đưa vào kế hoạch.

|Phạm vi|Phân loại|Cách làm và tiêu chí|
|---|---|---|
|F01–03, T trước định danh|EXPO_GO_SUPPORTED|Asset công khai trong bundle, expo-crypto randomUUID, cảnh báo cục bộ và fetch. Chỉ âm tính hợp lệ qua cổng. G03 không replay|
|M01 trên Expo Go|Trong phạm vi kiểm thử|Nạp bundle từ Metro rồi ngắt kết nối API để kiểm tra Bước 0 dự phòng. Cài mới hoàn toàn offline nằm ngoài phạm vi M01 theo quyết định ngày 14/12/2026. Thiếu gói duyệt chặn phát hành|
|F04|PLATFORM_LIMITED|[RN Linking](https://reactnative.dev/docs/linking) mở tel sau xác nhận. Không dựa vào canOpenURL khi hạn chế scheme. iOS có thể hỏi thêm, máy giả lập hoặc tablet thiếu dialer giữ số. Chỉ ghi sự kiện bấm|
|F05–06, F08–11|EXPO_GO_SUPPORTED|Form và HTTPS, nhập mã thủ công, không quyền SMS. Dịch vụ SMS thật cần kiểm riêng|
|F07, F12–13, M03–04|EXPO_GO_SUPPORTED|SecureStore không sinh trắc, AES-GCM và file riêng, logout cục bộ. Thử khóa mất, token dài và mở lại sau kill, không dùng dữ liệu thật trong Go|
|Che đa nhiệm F06–39|PLATFORM_LIMITED|[ScreenCapture](https://docs.expo.dev/versions/v58.0.0/sdk/screen-capture/) enableAppSwitcherProtectionAsync trên iOS và preventScreenCaptureAsync trên Android trước khi hiện dữ liệu. Che thêm khi inactive/blur, kiểm resume. Kiểm cả tác dụng chặn screenshot Android|
|F14–16|EXPO_GO_SUPPORTED|GET/PUT nhóm độc lập, chọn ngày theo OS, kiểm năm và ngày|
|F17–21|EXPO_GO_SUPPORTED|AppState, FlatList, thời điểm theo server, radio có nhãn, không tác vụ nền|
|F22–28, F38–39|EXPO_GO_SUPPORTED|Stack, sheet, form, pager, đo và quyền tài nguyên. Giữ giới hạn G22/23/27/39|
|F29, F34–37|EXPO_GO_SUPPORTED|Mảng điều khiển, ngày, thay bảng độc lập, không suy liên kết thiếu|
|F30–31, F33|EXPO_GO_SUPPORTED|Ảnh ký không cache đĩa, zoom và so sánh tại máy. Kiểm storage từ AVD, kiểm LAN ở P72, tải theo viewport|
|F32|PLATFORM_LIMITED|ImagePicker system UI, camera xin đúng lúc, hủy hoặc từ chối có đường khác. Android kiểm getPendingResultAsync sau hủy Activity, chỉ dùng khi còn đúng chủ và ngữ cảnh. iOS kiểm limited access và định dạng HEIC. Không xin toàn thư viện|
|Giữ màu, EXIF, hướng, tắt làm đẹp F32|UNVERIFIED|Camera hệ thống và OEM có thể xử lý ảnh. Không crop, không filter, kiểm tệp trước/sau. Nếu biến đổi ngoài yêu cầu thì chưa nghiệm thu nhánh đó, cho chọn ảnh tương thích|
|Back, date, safe area và xoay M07|PLATFORM_LIMITED|Android Back và edge-to-edge. iOS swipe và keyboard. Kiểm bố cục khi xoay theo [UI](design-system-architecture.md)|
|LAN HTTP, TLS, ký URL|PLATFORM_LIMITED|Chính sách mạng và quyền LAN khác nhau, ưu tiên HTTPS tin cậy. Xem [kết nối](api-integration-architecture.md)|
|F40–48, F50–63|UNVERIFIED|Ngoài phạm vi theo [gap](../frontend-specification/gap-analysis.md). Không đánh giá như cam kết runtime. M09 chưa chạy|
|F49, T7, M08 push từ xa trên Android|DEVELOPMENT_BUILD_REQUIRED|[Expo Notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) loại remote push Android khỏi Go từ SDK 53. API dự án cũng thiếu. iOS không đủ để nghiệm thu hai nền tảng. Không thay bằng thông báo cục bộ|
|Tùy biến manifest, Info.plist hoặc native module ngoài Go|DEVELOPMENT_BUILD_REQUIRED|Không yêu cầu trong F01–39. Không dùng để sửa lỗi HTTP, quyền hoặc font|

Xem [biên bản từng lần chạy](../../mobile/README.md#kiểm-chứng-p11-và-p12). Không có lý do loại toàn bộ một F trong F01–39 chỉ vì SDK. Chưa cam kết kết quả M01, camera, bảo mật đa nhiệm hay phân phối production từ phép thử Go.
