# Design system React Native

[UI gốc](../DrMayDay-Mobile-UI.html) và [quy tắc máy](../frontend-specification/mobile-requirements.md) quyết định token. Bỏ khung điện thoại, menu tài liệu, trình diễn và hành vi sao chép màu trong HTML. Chỉ một theme sáng đã được duyệt.

|Nhóm|Giá trị và quy tắc|
|---|---|
|Màu|surface #FFFFFF, ink và nội dung mạn #193937, primary #006E69, selected #E1F7F2, danger #B72936, onStrong #FFFFFF. #DAE7E5 chỉ phân cách trang trí. Dùng primary hoặc ink cho biên điều khiển cần tương phản|
|Chữ|Be Vietnam Pro cục bộ 400/600/700 với OFL kèm asset. Font TTF/OTF đã xác minh tiếng Việt, không lấy WOFF2 nhúng HTML. Đề xuất size/lineHeight question 24/36 hoặc 22/32, action 16/24 semibold, body 16/24, caption 15/22. Căn trái, không cắt dấu|
|Khoảng cách|8 giữa lựa chọn, padding 16, lề 16 khi hẹp và 24 khi đủ rộng, nhóm 24, vùng lớn 32. dp/pt logic, không nhân PixelRatio|
|Bo và bóng|Đề xuất control 12, card 16, sheet 24 ở góc trên, pill tròn cho nhãn. Mặt phẳng elevation 0, lớp phủ Android 4, iOS shadowColor ink opacity 0.12 radius 8 offset 0/4. Ưu tiên biên rõ trên nền phẳng|
|Kích thước|Nút chính và hàng chọn minHeight 52, padding ngang 16. Đề xuất field và action phụ cũng 52, tăng theo nội dung. Icon 24, nét tròn 1.8–2, có nhãn, vùng bấm cả hàng|
|Trạng thái|Primary, secondary viền, danger và text. Pressed thêm nền hoặc biên rõ. Focus viền 2. Selected nền mint và dấu chọn. Disabled có giải thích, busy khóa nhấn và nhãn tiến độ. Error kèm chữ và hướng sửa. Không chỉ dùng màu|

## Tài nguyên SVG

[Kho SVG](../assets/svg/README.md) lưu hình gốc đã tách khỏi HTML. P41 dùng các biểu tượng sau làm mẫu khi dựng component bằng `react-native-svg` trong `src/design/icons/`. Giữ `viewBox`, lấy màu nét từ token theo nền và trạng thái. Không đưa menu của tài liệu vào ứng dụng.

| ![](../assets/svg/icons/shield-check.svg) Sàng lọc | ![](../assets/svg/icons/phone.svg) Gọi điện | ![](../assets/svg/icons/journal.svg) Nhật ký | ![](../assets/svg/icons/clipboard.svg) Bệnh án | ![](../assets/svg/icons/camera.svg) Chụp ảnh |
|---|---|---|---|---|
| T | T · F04 | J | W | C · F32 |

## Thứ tự và giao diện component

Theo [inventory 24 component và props](../frontend-specification/component-inventory.md). Mỗi control điều khiển bằng value và callback, chỉ đọc thì không nhận callback ghi.

1. P41 dựng tokens → TextBlock → ActionButton → ScreenFrame → StatusPanel → ConfirmDialog. Tải, rỗng, lỗi, thành công, bản lưu có thời điểm. Retry chỉ tại bước lỗi hợp lệ. T không chờ font hoặc mạng, dùng system fallback nếu chưa tải.
2. P42 dựng Field → SecretField → DateField → ChoiceGroup → SourceValue → FormSheet → ResourceList → RootTabs. Label cố định. Ẩn mật khẩu mặc định, tắt autocorrect. Ngày thuần giữ ngày lịch, datetime giữ offset. Hỗ trợ đóng bàn phím số iOS. Chấp nhận dấu phẩy thập phân hợp lệ, không nối chữ số. Dirty và đang gửi độc lập.
3. P43 EmergencyPanel riêng T, không minh họa khi cảnh báo. P607 WeekStrip phân biệt thiếu với 0. P611 SectionTabs và RecordHeader. P614 VisitRow. P618 MeasurementGroup. P619 TestBlock. P621 DrugRows. P626 PhotoViewer và P629 PhotoPicker, UploadProgress. Giữ component một feature tại feature trừ phần đã xác định dùng chung.

## Chuyển hành vi

|Trong hướng dẫn HTML|Tương đương trên máy|
|---|---|
|CSS variables, cascade, rem, media query, grid|Token TypeScript, StyleSheet, useWindowDimensions, Flexbox. Một cột mặc định, đề xuất maxWidth 680 căn giữa. Không mất draft, focus và offset khi xoay, chia cửa sổ hoặc tăng chữ|
|sticky và thanh dưới|ScreenFrame với SafeAreaProvider, useSafeAreaInsets, header/CTA ngoài vùng cuộn. Không bù trùng inset tab/header. Đảm bảo system bar đọc được và nội dung cuối vượt bàn phím bằng KeyboardAvoidingView hoặc inset có kiểm tra|
|button, label, input, details, dialog|Pressable, Text, TextInput, nhóm có expanded, Modal. onRequestClose theo cùng luật Back. Không dùng DOM, CSS web hoặc WebView|
|aria-live, focus, scrollIntoView|accessibilityRole, Label, State, liveRegion Android và AccessibilityInfo trên iOS. Sau layout mở nhóm, cuộn và focus lỗi đầu/cảnh báo. Khóa focus nền modal, trả focus khi hủy. Ẩn icon trang trí|
|Danh sách và ảnh|FlatList key ID, không lồng cuộn cùng chiều, draft dòng ngoài item ảo hóa. Ảnh contain, giữ hướng, zoom bằng nút có nhãn và cuộn, không kéo dãn|

Kiểm TalkBack và VoiceOver ở chữ 100% và 200%, tương phản chữ thường ≥4,5:1 và viền ≥3:1. Một nhiệm vụ mỗi bước. Xưng “bạn” với N. Thứ tự đọc tiêu đề → hướng dẫn → giá trị, đơn vị và lỗi → hành động. Đọc trạng thái chọn, vô hiệu, bận và kết quả một lần. Không tự thay nhãn HSS/ISS hoặc nội dung cảnh báo.
