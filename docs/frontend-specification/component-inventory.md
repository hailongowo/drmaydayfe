# Danh mục thành phần

[Nguồn và ký hiệu](frontend-specification.md) · Tên và props là đề xuất kiến trúc. Dùng chung Android/iOS. Các thành phần nhiều màn dùng lại theo cấu hình, một màn giữ tại tính năng. Callback tùy theo quyền, thành phần chỉ đọc không nhận callback sửa. Mọi dòng kế thừa [token và hành vi thiết bị](mobile-requirements.md).

| Thành phần | Màn | Props lõi | Trách nhiệm và trạng thái | Nguồn | Lưu ý nền tảng |
| --- | --- | --- | --- | --- | --- |
| ScreenFrame | Tất cả | safeInsets,title,onBack | Giữ header, vùng cuộn và thanh dưới khi xoay | U Nguyên tắc | Inset và system bar |
| TextBlock | Tất cả | variant,text,role | Xuống dòng, thông báo tiêu đề hoặc lỗi | U Màu và chữ | Dynamic Type và font scale |
| ActionButton | Tất cả | label,onPress,busy,disabled | Khóa khi bận, báo trạng thái bằng chữ | U Vùng chạm | 52 pt/dp |
| ChoiceGroup | T E X O W | label,items,value,mode,onChange | Chọn đơn, nhiều hoặc loại trừ. Đọc lựa chọn | U Nguyên tắc | TalkBack và VoiceOver |
| Field | L R F A D W X Y Z O G | name,label,type,value,error,onChange | Trống, lỗi, chỉ đọc. Cuộn đến lỗi | U Lỗi | Bàn phím theo kiểu |
| SecretField | L R F A | label,value,onChange,visible | Ẩn mặc định, bật hiện có tên đọc | U Đăng nhập | Không tự sửa chữ |
| DateField | R A C X Y Z G | kind,value,bounds,onChange | Chọn, hủy, kiểm khoảng và múi giờ | B B8, U Ảnh | Bộ chọn ngày giờ |
| RootTabs | J H A D | role,active,onSelect | Chỉ cây hiện tại, giữ cuộn | P, B, U | Inset dưới |
| SectionTabs | W | tabs,active,offsets,onSelect | Ẩn D nội bộ khi CAP, phục hồi vị trí | U Bác sĩ | Cuộn ngang khi chữ lớn |
| FormSheet | A W G Z | heading,dirty,onSave,onCancel | Mở, đang ghi, xác nhận bỏ | U Phản hồi | Vuốt đóng và Back |
| StatusPanel | Tất cả | state,message,retry,updatedAt | Chờ, rỗng, lỗi, bản lưu, thông báo thành công | U Lỗi | Vùng đọc thông báo |
| ResourceList | D H J W Q V G | rows,keyOf,refresh,loadMore | Phân trang khi hỗ trợ, lỗi cuối danh sách | U API | Ảo hóa |
| SourceValue | A W V Q | label,value,source,unit | Nguồn đã biết, thiếu, chỉ đọc, giữ 0 | U Nguồn dữ liệu | Không cắt đơn vị |
| ConfirmDialog | T A W X Y Z O C | summary,confirm,cancel | Trả tiêu điểm sau hủy, ngăn bấm đúp | U Sàng lọc, B | Back đóng lớp trên |
| EmergencyPanel | T | config,flags,onConfirm,onDial | Cảnh báo độc lập mạng, giữ số | U P0 | Trình gọi hệ thống |
| WeekStrip | J W | days,logs,current,onSelect | Bảy ngày, thiếu, 0, hôm nay, xem lại | U Nhật ký | Đọc cả ngày và điểm |
| RecordHeader | W V X Y Z O | recordId,type,name | Ghim đúng chủ, bỏ trường thiếu | U Bác sĩ | Safe area trên |
| VisitRow | H W | visit,onOpen | Ngày hẹn, loại và số lần, thiếu khóa chặn mở | B C | Chạm cả dòng |
| MeasurementGroup | V Y | values,units,errors,onChange | Đọc hoặc nhập, kiểm đơn vị | B B4 | Số thập phân địa phương |
| DrugRows | Q Z | items,editable,errors,onChange | Danh sách lặp, sửa tại Z, xác nhận thay | B B7 | Giữ dòng khi cuộn |
| TestBlock | V O | session,canEdit,onChange | Số ngày theo cờ, kết quả chỉ đọc | B B2.4 | Nhóm thu gọn |
| PhotoViewer | G C | asset,capturedAt,stage,onClose | Đang tải, hết hạn, phóng to, so sánh | U Hình ảnh | Che đa nhiệm |
| PhotoPicker | C | permission,onSelect,onCancel | Từ chối, chọn lại, xem trước | U Hình ảnh I IV · [Mẫu chụp ở màn C](screen-inventory.md#c) | Camera và picker |
| UploadProgress | C | phase,attachmentId,retry | Đang tải, chờ liên kết, lỗi một phần | U Ảnh | Khôi phục khi foreground |
