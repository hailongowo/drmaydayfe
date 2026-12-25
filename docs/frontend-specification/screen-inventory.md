# Danh mục và đặc tả màn hình

[Nguồn và ký hiệu](frontend-specification.md) · 18 route gốc + 8 màn mở rộng. ID một chữ dùng trong sơ đồ. Tên route là đề xuất. Mỗi F liên kết đến đặc tả bắt buộc của hành động gồm điều kiện, input, output, lỗi và đích. Áp dụng [quyền](permission-matrix.md) và [quy tắc thiết bị](mobile-requirements.md) cho từng màn.

> [!NOTE]
> **Phân tách nền tảng hiện tại (12/2026):** Ứng dụng di động `mobile/` chỉ phục vụ vai trò **Bệnh nhân (`N`)** (các màn `T`, `L`, `R`, `F`, `HOME`, `J`, `E`, `U`, `H`, `I`, `V`, `P`, `K` chỉ đọc, `Q`, `G`, `C`, `N`, `A`). Toàn bộ màn hình **Bác sĩ (`B`)** (`D`, `W`, `S`, `B`, `X`, `Y`, `M`, `O`, `Z`, `K` ghi, `Q`, `G` xem, `N`, `A`) và **Quản trị viên (`ADMIN`)** đã được triển khai trên ứng dụng web [web/](../../web/README.md).

| ID | Route | Mục đích | Nhóm | Tham số | Nguồn |
| --- | --- | --- | --- | --- | --- |
| [T](#t) | Alert | Sàng lọc trước định danh | K | — | U Sàng lọc, P0, M3 |
| [L](#l) | Login | Đăng nhập | K | — | P1, U Đăng nhập, T3–4 |
| [R](#r) | Register | Tạo tài khoản bệnh nhân | K | — | P1, H A1 |
| [F](#f) | Recovery | Khôi phục mật khẩu | K | — | U Lỗi, P1 |
| [A](#a) | Account | Hồ sơ của tôi | N+B | — | U Hồ sơ, H A1, T5–6 |
| [J](#j) | Diary | Nhật ký bảy ngày | N | — | P phụ lục A, U Nhật ký, M9 |
| [E](#e) | DailyEntry | Ghi điểm hôm nay | N | cycleId, scoreId? | P phụ lục A, U Nhật ký |
| [H](#h) | History | Lịch sử lần khám | N | — | U Bệnh án, P B9–10 |
| [D](#d) | Records | Tìm bệnh án | B | — | U Không gian bác sĩ, B A0 |
| [W](#w) | Workspace | Bệnh án bác sĩ | B | recordId | B A/B/D/C, V A0–2, U Bác sĩ |
| [V](#v) | Visit | Chi tiết lần khám | N+B | recordId, examId | B B4/8/9 và C, U Bệnh án |
| [X](#x) | VisitForm | Ghi lần khám | B | recordId, examId? | B B4/8/9 và C |
| [Y](#y) | Vitals | Ghi sinh hiệu | B | recordId, examId | B B4, V 4 |
| [Q](#q) | Prescriptions | Đơn theo hồ sơ | N+B | recordId | U Bệnh án, B B7/C |
| [G](#g) | Gallery | Theo dõi ảnh | N+B | recordId | U Ảnh, P B3–4, B D, I IV |
| [C](#c) | Capture | Thêm ảnh | N | recordId, episodeId, locationId | U Hình ảnh, P B3–4, I IV |
| [Z](#z) | PrescriptionForm | Soạn đơn theo hồ sơ | B | recordId, prescriptionId? | B B7 V 7 |
| [O](#o) | TestSession | Phiên và kết quả nghiệm pháp CIndU | B | recordId, examId | B B2.4 V |
| [I](#i) | Intake | Tự khai Bước 2–3 & `CAP_TU_KHAI` | N | recordId? | P2–3, P A, M5–8 |
| [U](#u) | Aas7Entry | Ghi/sửa nhật ký phù mạch AAS7 | N | scoreId? | P phụ lục B, M16 |
| [P](#p) | PreVisitReport | Báo cáo trước tái khám B.9 | N+B | recordId, examId | P B9, M15 |
| [N](#n) | Notifications | Hộp thư thông báo & nhắc lịch | N+B | — | T7, U, M9 |
| [S](#s) | PatientSearch | Danh bạ & chi tiết hành chính BN | B | patientId? | B A1, V |
| [K](#k) | ClinicalData | CLS, khám CAP/MAN, hoạt động bệnh & PROMs | N+B | recordId, examId | B B3–5, H, V |
| [M](#m) | LesionDetails | Bảng tổn thương lặp CAP/MAN | B | recordId, examId? | B B3, V |
| [B](#b) | RecordContext | Chi tiết bệnh án, tự khai, bối cảnh & chẩn đoán | B | recordId | B B2–3, B6, V |

## Mẫu tương tác và nghiệm thu chung

Tất cả dùng nền trắng và safe area, tiêu đề ở đầu, nút quay lại trên màn con, thân cuộn dọc, thanh hành động không che nội dung. Trên màn hẹp chuyển hàng sang cột. Bàn phím đẩy vùng nhập và lỗi lên, nút Tiếp chuyển ô. Không khóa chiều cao. Tab gốc giữ cuộn. Sheet có Hủy và xác nhận bỏ phần sửa. Cảnh báo T ưu tiên hơn mọi lớp khác. Nguồn U Nguyên tắc, Màu và chữ, Kiểm thử.

Mỗi màn phải qua các trường hợp phù hợp sau cùng với AC riêng bên dưới.

1. Khởi tạo chưa chọn đáp án, chưa cho ghi khi thiếu khóa. Khi đọc lần đầu dùng khung chờ trừ T. Tải lại giữ dữ liệu đúng chủ với chỉ báo riêng. Danh sách không có tham số trang dùng một GET, không tự sinh trang. Khi rỗng nói rõ thiếu gì, cho tải lại hoặc trở về.
2. Lỗi mạng hiển thị tại nhóm và cho thử lại an toàn. Dữ liệu thiếu hiện “Chưa có kết quả” hoặc —, giữ 0 và false. Thiếu khóa cha chặn tải con. Khi dữ liệu một phần, chỉ cho sửa nhóm đã nạp đủ. Không có mạng chỉ đọc bản lưu A theo F13 và cảnh báo T, vẫn cho đăng xuất.
3. Khi gửi khóa nút và thông báo đang lưu. Lỗi giữ dữ liệu nhập trong phiên trừ bí mật theo L/F. Thành công kiểm mã, đối chiếu ID, thông báo và thực hiện đích F. Từ chối quyền và hết phiên theo đặc tả chung, không để màn cũ trong Back.
4. Hiện ngày dd/MM/yyyy, giờ 24h kèm ngày và múi giờ khi cần so sánh. Date-only giữ nguyên ngày, thời điểm có offset mới đổi múi giờ. ID giữ nguyên độ chính xác. Không làm tròn số lâm sàng khi ghi.

## T

**Sàng lọc trước định danh** · Alert · K · U Sàng lọc, P0, M3

Bốn thẻ questions theo field_key, label và description, nút riêng “Không có dấu hiệu nào”. Cảnh báo toàn màn hình ngay khi chọn, giữ số và lời duyệt trên vùng nhìn thấy.

Không có tham số. Lối nhân viên ngoài tình huống cấp dẫn đến L trước khi trả lời. Mở khi vào cấp, kể cả đã có phiên. Cảnh báo là lớp phủ trong T. Giữ thông tin liên hệ sau khi đóng hộp thoại. Không có gói duyệt thì chặn phát hành, không soạn cảnh báo dự phòng. Khi không mạng vẫn cho mở hồ sơ đã lưu hợp lệ sau lựa chọn âm tính rõ ràng, không tạo kết quả phía máy chủ.

[F01](api-mapping.md#f01) Mở sàng lọc · [F02](api-mapping.md#f02) Chọn dấu hiệu hoặc không có · [F03](api-mapping.md#f03) Gửi phiên mới · [F04](api-mapping.md#f04) Xác nhận và mở trình gọi

**AC-T** Sau khi Expo Go đã tải ứng dụng, mở T khi API không truy cập được phải đọc được cả bốn câu dự phòng. Chọn một dấu hiệu chuyển tiêu điểm ngay, không đợi POST. Đóng hộp thoại không ghi đã gọi.

## L

**Đăng nhập** · Login · K · P1, U Đăng nhập, T3–4

Nhãn cố định định danh và mật khẩu, hiện/ẩn, Đăng nhập, Đăng ký bệnh nhân, Quên mật khẩu. Có lối về T.

T âm tính hoặc quay về từ R/F. Khóa gửi khi thiếu một trường. Nếu mất mạng cho về T, không kiểm mật khẩu bằng cache. F05 lỗi cho thử lại trong đúng phiên N, không tự gắn sau đổi tài khoản.

[F05](api-mapping.md#f05) Gắn phiên vừa nhập · [F06](api-mapping.md#f06) Đăng nhập

**AC-L** 1007 giữ định danh, xóa mật khẩu và đọc lỗi chung. Không vào nhầm cây khi role lạ.

## R

**Tạo tài khoản bệnh nhân** · Register · K · P1, H A1

Cuộn nhóm họ tên, điện thoại, tên đăng nhập, hai mật khẩu rồi ngày sinh, giới, tỉnh, xã, địa chỉ. Nút Tạo tài khoản.

Chỉ sau L. Ngày sinh dùng lịch ngày địa phương. Chính tả giá trị gửi là Nam và Nu. Sau tạo tài khoản, bổ sung nghề và bảo hiểm trên A. Không thu trường bắt buộc ngoài A06.

[F08](api-mapping.md#f08) Đăng ký

**AC-R** Mật khẩu lệch chặn gửi. 201 hợp lệ về L, không tạo phiên từ user_id.

## F

**Khôi phục mật khẩu** · Recovery · K · U Lỗi, P1

Hai bước tại chỗ. Điện thoại rồi mã, hai mật khẩu mới, Gửi lại và Đổi số.

Chỉ sau L. Mã là chuỗi giữ số 0 đầu. Đổi số xóa mã và hai mật khẩu, trở lại bước xin mã. Không điền mã từ nhật ký.

[F09](api-mapping.md#f09) Xin mã và đặt lại

**AC-F** Số đã đăng ký và chưa đăng ký cùng lời xác nhận. 1008 cho nhập lại hoặc xin mã, không lặp tự động.

## A

**Hồ sơ của tôi** · Account · N+B · U Hồ sơ, H A1, T5–6

Tên và năm sinh, liên hệ, nhóm bảo hiểm và liên hệ khẩn cho N, mã chi nhánh cho B. Mỗi nhóm sửa bằng sheet riêng. Đổi mật khẩu và Đăng xuất luôn truy cập được.

Tab gốc. Tải A12 cùng A10 hoặc A08 độc lập. occupation dùng Cong nhan, Nong dan, Hoc sinh - Sinh vien, Can bo cong chuc, Khac với nhãn có dấu. Chỉ lưu nhóm đang mở, không báo thành công thay nhóm khác.

[F07](api-mapping.md#f07) Khôi phục hoặc hết hạn · [F10](api-mapping.md#f10) Đổi mật khẩu · [F11](api-mapping.md#f11) Đăng xuất trực tuyến · [F12](api-mapping.md#f12) Thoát khi ngoại tuyến · [F13](api-mapping.md#f13) Đọc bản lưu hồ sơ · [F14](api-mapping.md#f14) Xem và sửa cá nhân · [F15](api-mapping.md#f15) Bổ sung hành chính · [F16](api-mapping.md#f16) Xem đơn vị của tôi

**AC-A** Lỗi tải bảo hiểm vẫn đọc được phần cá nhân. Đổi tài khoản khi mất mạng không hiện dữ liệu cũ.

## J

**Nhật ký bảy ngày** · Diary · N · P phụ lục A, U Nhật ký, M9

Trạng thái đủ điều kiện, dải bảy ngày xuống dòng được, cặp điểm và tổng từng ngày, nút hôm nay. Lịch sử chu kỳ mở rộng tại chỗ.

Tab gốc N. Lỗi A87 vẫn tải A88 nếu đã biết patient_id. Từng chu kỳ mở riêng. Trùng cycle_day_number hoặc thiếu ngày làm vô hiệu sửa đến khi nạp lại. Không hiển thị tổng tuần tự tính. Có active_record_id hợp lệ cho mở G kể cả chưa có ngày ghi.

[F17](api-mapping.md#f17) Kiểm tra hôm nay · [F18](api-mapping.md#f18) Xem chu kỳ cũ

**AC-J** Có ngày 0 và ngày thiếu phải hiện 0 và — khác nhau. Thiếu ID điểm đã ghi thì tải lại, không mở tạo.

## E

**Ghi điểm hôm nay** · DailyEntry · N · P phụ lục A, U Nhật ký

Hai nhóm radio HSS và ISS đúng nhãn phụ lục A, không chọn mặc định khi tạo. Xem lại cặp điểm trước Lưu.

Từ J sau F17. Lúc sửa điền từ logs, tạo mới để trống. HSS theo thứ tự không có, dưới 20, 20–50, trên 50 hoặc mảng lớn. ISS không ngứa, nhẹ, nhiều chưa ảnh hưởng sinh hoạt hoặc ngủ, dữ dội có ảnh hưởng. Dùng nguyên văn P phụ lục A khi triển khai. Đổi ngày theo máy chủ, kiểm lại A87 khi tiếp tục.

[F19](api-mapping.md#f19) Tạo điểm · [F20](api-mapping.md#f20) Sửa hôm nay

**AC-E** Nhập 0 và 0 gửi được. Đổi ngày hoặc chu kỳ lúc quay lại phải kiểm tra lại trước ghi.

## H

**Lịch sử lần khám** · History · N · U Bệnh án, P B9–10

Danh sách ngày, số lần, loại và ngày hẹn, nhóm theo mã hồ sơ. Chạm dòng xem lần khám, liên kết riêng tới đơn và ảnh mạn.

Tab gốc N. Dùng A70 không phân trang, tải lại khi kéo xuống. Chỉ hiện liên kết con khi có đúng mã. Không có ảnh thì G cho N tạo đợt, không có đơn thì Q cho quay lại.

[F21](api-mapping.md#f21) Mở lịch sử

**AC-H** Không có lượt thì về J hoặc A. Hai hồ sơ cùng ngày vẫn mở đúng exam_id.

## D

**Tìm bệnh án** · Records · B · U Không gian bác sĩ, B A0

Lọc mã bệnh nhân, CAP/MAN và trạng thái, nút Áp dụng và Xóa lọc, danh sách tên, mã, loại và ngày đầu.

Tab gốc B. Gửi lại từ trang 1 sau đổi lọc. number phản hồi theo chỉ số trang bắt đầu 0 trong MedicalRecordPageResponse, giữ riêng số trang yêu cầu. Khử trùng theo record_id, lỗi trang sau giữ trang trước.

[F22](api-mapping.md#f22) Lọc và phân trang

**AC-D** Đổi lọc khi tải trang 2 phải bỏ phản hồi cũ. Không có ô tìm theo tên từ API quản trị.

## W

**Bệnh án bác sĩ** · Workspace · B · B A/B/D/C, V A0–2, U Bác sĩ

Ghim mã và loại hồ sơ. A hiện tên, chuyển tuyến, ngày điều trị. B nhóm bệnh sử, lần khám, điều trị, tạo lượt. D ảnh MAN. C lượt mới trước, ngày hẹn và tóm tắt khi mở.

Chỉ từ dòng D còn hiệu lực. Nếu mất dòng, về D tải lại. A và B dùng nhóm thu gọn, C đọc A70, phần MAN có lịch sử chu kỳ tại B. Tiền sử Co cần mô tả, Khong và Khong ro không kèm mô tả. Nếu đã có mô tả không cho chuyển sang giá trị cần xóa vì A75 giữ giá trị cũ khi null. Không giả định trạng thái cho phép mở lại hồ sơ kết thúc.

[F18](api-mapping.md#f18) Xem chu kỳ cũ · [F21](api-mapping.md#f21) Mở lịch sử · [F23](api-mapping.md#f23) Xem và cập nhật chuyển tuyến · [F39](api-mapping.md#f39) Cập nhật tiền sử gia đình

**AC-W** Đổi thẻ rồi quay lại giữ cuộn. CAP ẩn D. Lịch sử có lượt khác record_id không được xuất hiện.

## V

**Chi tiết lần khám** · Visit · N+B · B B4/8/9 và C, U Bệnh án

Ngày, số lần, ngày hẹn và lời dặn. B mở rộng tóm tắt, kế hoạch, sốt, huyết thanh, sinh hiệu và nghiệm pháp MAN. N chỉ đọc phần theo dõi.

Chỉ từ H/W hoặc sau tạo. Khi đổi lượt hủy mọi tải con. Đóng phần test nếu không phải MAN. Chỉ mở O khi xác định bác sĩ phụ trách. Hàng đo hiển thị theo quy tắc Y. Chưa có kết quả là trạng thái riêng với lỗi quyền.

[F24](api-mapping.md#f24) Đọc lần khám · [F27](api-mapping.md#f27) Đọc và thêm lần đo · [F28](api-mapping.md#f28) Xem nghiệm pháp

**AC-V** Sai record_id dừng hiển thị. Lỗi một nhóm không xóa ngày hẹn. N không có nút sửa.

## X

**Ghi lần khám** · VisitForm · B · B B4/8/9 và C

Biểu mẫu cuộn, ngày khám khi tạo, lấy mẫu, sốt và nhiệt độ °C có điều kiện, ngày hẹn, tóm tắt, kế hoạch, lời dặn. Xác nhận lưu thật.

Từ W khi tạo, từ V khi sửa. Ngày hẹn không trước ngày khám. Có sốt cần nhiệt độ dương. Khi bỏ sốt không gửi nhiệt độ ẩn, nếu đã có nhiệt độ phải chặn thay đổi cần xóa cho đến khi API hỗ trợ. Không truyền bác sĩ tự nhập. Người phụ trách xác nhận trước khi ghi.

[F25](api-mapping.md#f25) Tạo lượt · [F26](api-mapping.md#f26) Sửa lượt và hẹn

**AC-X** Hẹn trước ngày khám bị chặn. Sau tạo hiển thị đúng mã mới, quay lại không gửi lại.

## Y

**Ghi sinh hiệu** · Vitals · B · B B4, V 4

Giờ đo, mạch, hai trị số huyết áp mmHg, nhịp thở, SpO₂ %, nhiệt độ °C, ý thức. Lưu lần đo.

Từ V. Gửi thoi_diem_do có offset → measured_at, mach_lan_phut → heart_rate, huyet_ap_tam_thu và huyet_ap_tam_truong → systolic_blood_pressure và diastolic_blood_pressure, nhip_tho_lan_phut → respiratory_rate, spo2_phan_tram → oxygen_saturation. Mạch, nhịp thở và HA nguyên dương, tâm trương nhỏ hơn tâm thu. consciousness_level và temperature giữ tên. Ẩn hai trường bất thường cơ quan theo G27.

[F27](api-mapping.md#f27) Đọc và thêm lần đo

**AC-Y** SpO₂ ngoài 0–100 hoặc tâm trương bằng tâm thu phải mở đúng nhóm lỗi. 201 tải lại lịch đo.

## Q

**Đơn theo hồ sơ** · Prescriptions · N+B · U Bệnh án, B B7/C

Mỗi đơn mở rộng ngày, trạng thái, thuốc, liều, thời gian và ghi chú. Tách chỉ dẫn ngừng thuốc nếu có.

Từ H/W. N chỉ đọc. B mở Z cho đơn mới hoặc bản đầy đủ. Kéo xuống đặt lại trang. Khi không có đơn, giữ lối về hồ sơ. Không suy ra hướng dẫn dùng thuốc từ danh mục.

[F29](api-mapping.md#f29) Đọc đơn · [F34](api-mapping.md#f34) Xem chỉ dẫn ngừng thuốc

**AC-Q** Hai đơn cùng ngày giữ riêng theo ID. Không gắn đơn vào một lượt chỉ vì trùng ngày.

## G

**Theo dõi ảnh** · Gallery · N+B · U Ảnh, P B3–4, B D, I IV

Đợt → vị trí → lưới theo ngày. Chạm xem lớn, so sánh hai ảnh cùng vị trí. N tạo đợt và vị trí bằng sheet. B chỉ xem.

Từ H/J/W với MAN đã xác thực. Phân biệt chưa có đợt, chưa có vị trí, chưa có ảnh. B quay về W khi rỗng. Tải ảnh theo vùng nhìn thấy. Nếu URL hết hạn xin mới một lần, lỗi giữ nhãn và giờ. Không lưu URL vào lịch sử điều hướng.

[F30](api-mapping.md#f30) Mở album · [F31](api-mapping.md#f31) Tạo đợt và vị trí · [F33](api-mapping.md#f33) Lọc và so sánh

**AC-G** URL hết hạn lấy lại theo attachment_id. Không ghép hai vị trí khác nhau. Ảnh thiếu giờ không dùng để xếp trước/sau.

## C

**Thêm ảnh** · Capture · N · U Hình ảnh, P B3–4, I IV

Giải thích mục đích, chụp hoặc chọn, xem lại, chụp lại, xác nhận thời điểm và tải. Tách tiến độ tải và liên kết.

Từ vị trí đã tạo trong G. Chỉ tải khi xác nhận ảnh đúng vị trí và thời điểm. Xử lý hủy bộ chọn như quay lại xem trước. Sau lỗi A99 chưa rõ kết quả, kiểm A101 trước khi cho gửi lại. Không tự chọn tệp theo tên trùng.

[F32](api-mapping.md#f32) Tải và gắn ảnh

[Minh họa góc chụp](../assets/svg/README.md) chỉ mang tính hướng dẫn. Chỉ yêu cầu đủ ba góc khi quy trình nghiên cứu đã duyệt quy định như vậy.

| Toàn cảnh | Trung cảnh | Cận cảnh |
|:---:|:---:|:---:|
| ![Toàn bộ cẳng tay và bàn tay](../assets/svg/photo-guide/wide.svg) | ![Vùng tổn thương và da xung quanh](../assets/svg/photo-guide/medium.svg) | ![Chi tiết tổn thương](../assets/svg/photo-guide/close-up.svg) |

**AC-C** Từ chối camera vẫn chọn được ảnh. 105 lỗi sau 99 thành công thì chỉ gửi liên kết khi đã kiểm tra trùng.

## Z

**Soạn đơn theo hồ sơ** · PrescriptionForm · B · B B7 V 7

Ghim mã và tên, ngày kê khi tạo, danh sách dòng thuốc thêm/bỏ, liều và thời gian, ghi chú, trạng thái, phần ngừng thuốc. Đọc lại toàn bộ trước xác nhận.

Từ Q, ngày kê chỉ khi tạo. Ít nhất một dòng, mỗi dòng đúng một medicine_id ≤50 hoặc custom_medicine_name ≤255, dosage và duration bắt buộc ≤100. Giữ treatment_plan_id nếu đã có. Khi stop_medication_next_time=true cần medications_to_stop_before_follow_up, false không gửi mô tả. Bảng A98 mỗi dòng cần medication_to_stop ≤255, stop_from_date ISO nếu có, duration_off_days nguyên không âm. purpose là Test huyet thanh tu than, Test kich thich hoặc Khac. Chỉ Khac bắt buộc other_purpose_details ≤255. Xác nhận riêng trước thay bảng, hiển thị lại trạng thái server.

[F35](api-mapping.md#f35) Lập đơn · [F36](api-mapping.md#f36) Sửa đơn · [F37](api-mapping.md#f37) Thay bảng ngừng thuốc

**AC-Z** Gửi cả danh sách khi sửa dòng. Không làm mất dòng ngoài màn hình. Lưu chỉ dẫn thất bại không tạo lại đơn.

## O

**Phiên và kết quả nghiệm pháp CIndU** · TestSession · B · B B2.4 V

Hai nhóm ngừng thuốc với ô số ngày có điều kiện (`A125`), kèm danh sách kết quả nghiệm pháp theo danh mục `A119` cho phép thêm (`A121`), sửa (`A123`) và xóa (`A122`).

Từ V sau khi so doctor.doctor_id với user.person_id. Không xác định được phiên do lỗi mạng hoặc 403 thì khóa ghi. Hai nhóm ứng với kháng histamine và corticosteroid. Chỉ mở thêm/sửa/xóa dòng kết quả sau khi đã có phiên test; kiểm ngưỡng XOR (`numeric_threshold`/`text_threshold`) và NRS 0–10. Lưu xong tải lại `A124`.

[F38](api-mapping.md#f38) Ghi thông tin phiên test · [F54](api-mapping.md#f54) Thêm, sửa, xóa dòng kết quả test CIndU

**AC-O** Khi đổi Có thành Không, không gửi số ngày cũ. Sai bác sĩ ẩn lưu. Không gửi đồng thời hai loại ngưỡng.

## I

**Tự khai Bước 2–3 & `CAP_TU_KHAI`** · Intake · N · P2–3, P A, M5–8

Thu 4 câu Bước 2 rẽ nhánh `< 6 tuần` / `≥ 6 tuần`, 7 câu Bước 3 kèm cảnh báo sơ bộ và tìm CSYT gần nhất, rồi nạp mẫu `FB01` (`CAP_TU_KHAI`). Khi mở lại hồ sơ đã tạo, đọc đáp án cũ qua `FB03`; tự lưu từng phần qua `FB04`, đính/xóa ảnh câu trả lời qua `AI01–03`.

[F40](api-mapping.md#f40) · [F41](api-mapping.md#f41) · [F42](api-mapping.md#f42) · [F43](api-mapping.md#f43)

**AC-I** Tạo mới gọi `FB02` một lần; mở lại hồ sơ phải nạp `FB03` trước khi ghi `FB04`. Không mở nộp server cho nhánh MAN khi chưa có template.

## U

**Ghi/sửa nhật ký phù mạch AAS7** · Aas7Entry · N · P phụ lục B, M16

Công tắc có/không đợt phù mạch, giờ khởi phát và 4 thang điểm 0–3 (tổng 0–12). Tạo mới qua `A135`, sửa qua `A137`, đọc lịch sử qua `A136`.

[F47](api-mapping.md#f47) Nhật ký phù mạch AAS7

**AC-U** Chọn không phù mạch ghi điểm 0 hợp lệ; sau lưu tải lại `A136`.

## P

**Báo cáo trước tái khám B.9** · PreVisitReport · N+B · P B9, M15

Đọc qua `B01` theo `exam_id`. N nộp/sửa 6 trường tuân thủ, tác dụng phụ, đáp ứng và câu hỏi cho bác sĩ qua `B02` khi `locked = false`. B chỉ đọc.

[F46](api-mapping.md#f46) Báo cáo B.9 trước tái khám

**AC-P** Khi `locked = true` hoặc vai trò B phải khóa toàn bộ trường nhập và ẩn nút lưu.

## N

**Hộp thư thông báo & nhắc lịch** · Notifications · N+B · T7, U, M9

Danh sách thông báo phân trang (`N01`), đánh dấu đã đọc (`N02`), xóa sau xác nhận (`N03`), đăng ký device token (`N04`) khi khả dụng và cấu hình lịch nhắc cục bộ.

[F49](api-mapping.md#f49) Hộp thư thông báo & nhắc lịch cục bộ

**AC-N** Đánh dấu đã đọc hoặc xóa không làm mất vị trí trang đang xem; lỗi mạng giữ danh sách hiện có.

## S

**Danh bạ & chi tiết hành chính bệnh nhân** · PatientSearch · B · B A1, V

Tìm kiếm phân trang theo tên/SĐT/CCCD/mã (`DP01`), mở chi tiết hành chính + BHYT + `current_record` (`DP02`) và tạo hồ sơ đầu tiên qua `A61` (hoặc `FB02`).

[F50](api-mapping.md#f50) · [F51](api-mapping.md#f51)

**AC-S** Không cho nhập `patient_id` tự do để tạo hồ sơ; phải chọn từ kết quả `DP01` và đối chiếu qua `DP02`.

## K

**Dữ liệu lâm sàng theo lượt** · ClinicalData · N+B · B B3–5, H, V

Gồm 4 khối theo `exam_id`: kết quả CLS (`A92` đọc / `A93` ghi), khám lâm sàng theo thể CAP/MAN (`A65` đọc / `A77` hoặc `A80` ghi), bảng hoạt động bệnh (`CL01` đọc / `CL02` ghi) và PROMs (`CL03` đọc / `CL04` ghi). N chỉ đọc `A92`, `CL01`, `CL03`.

[F48](api-mapping.md#f48) · [F55](api-mapping.md#f55) · [F57](api-mapping.md#f57)

**AC-K** Lỗi từng khối không ẩn khối khác; N không thấy nút ghi trên `A93`, `CL02`, `CL04`, `A77`, `A80`.

## M

**Bảng tổn thương lặp CAP/MAN** · LesionDetails · B · B B3, V

Danh mục đặc điểm sẩn (`A133`), danh sách tổn thương (`A67`), thêm (`A58`), sửa theo `record_type` (`A74`) và xóa sau xác nhận (`A63`).

[F56](api-mapping.md#f56) Bảng tổn thương lặp

**AC-M** Phân nhánh đúng trường CAP và MAN; xóa yêu cầu `ConfirmDialog` rồi tải lại `A67`.

## B

**Chi tiết bệnh án, tự khai, bối cảnh & chẩn đoán** · RecordContext · B · B B2–3, B6, V

Nạp `A69` cùng câu trả lời tự khai của BN (`FB03`, `AI02` nếu có `template_id`). Cho phép B lưu độc lập bối cảnh dị ứng (`A78`), nhiễm trùng CAP (`A81`), đợt cũ MAN (`A82`), tiền sử bản thân (`A83`) và chẩn đoán xác định CAP/MAN (`A76`/`A79`).

[F53](api-mapping.md#f53) · [F58](api-mapping.md#f58)

**AC-B** Lưu từng khối riêng biệt, không ghi đè khối khác; sau khi ghi chẩn đoán tải lại `A69` và làm mới `A71`.
