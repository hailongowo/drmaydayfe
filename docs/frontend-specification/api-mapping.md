# Ánh xạ hành động và dữ liệu

[Nguồn và ký hiệu](frontend-specification.md) · [Quyền](permission-matrix.md) · [Biểu mẫu và nghiệm thu](screen-inventory.md)

Đọc theo thứ tự điều kiện, gọi API, kiểm tra phản hồi, đổi giao diện. Chuỗi A biểu thị phụ thuộc, tái dùng dữ liệu còn hợp lệ trong cùng phiên. Chỉ gọi thao tác ghi khi người dùng xác nhận. Ở mục hoãn, A là đối chiếu gần nhất, tuyệt đối không gọi để thay nghiệp vụ thiếu. Quy tắc lỗi và retry của [đặc tả chung](frontend-specification.md) áp dụng từng mục.

## F01

**Mở sàng lọc** · K · T · P0 U · SUPPORTED

[A54](api-capability-matrix.md#a54)

Không token. Kiểm đủ 4 field_key duy nhất khớp 56 và phiên bản. Dùng label, description, emergency_warning_message, default_emergency_phone. Lỗi dùng gói đã duyệt, không trộn phiên bản.

## F02

**Chọn dấu hiệu hoặc không có** · K · T · P0 U M3 · CLIENT_ONLY

—

Bắt đầu trống. Chạm cả hàng. “Không có” loại trừ toàn bộ. Có dấu hiệu mở cảnh báo ngay, không đẩy sang đăng nhập. Không có thì gửi bốn false.

## F03

**Gửi phiên mới** · K · T · P0 U · PARTIALLY_SUPPORTED

[A56](api-capability-matrix.md#a56)

UUID application_session_id, questionnaire_version, bốn boolean theo khóa 54, started_at ≤ completed_at có offset. Có nguy cơ phải hỏi confirmed_emergency_call trước, không nguy cơ bỏ trường này. 201 đọc has_anaphylaxis_risk và routing_result. Khi có phản hồi, chỉ false + CHUYEN_BUOC_1 mới sang L hoặc khôi phục phiên. Mâu thuẫn giữ cảnh báo. [Giới hạn G03](gap-analysis.md#g03)

## F04

**Xác nhận và mở trình gọi** · K · T · U P0 · PARTIALLY_SUPPORTED

[A57](api-capability-matrix.md#a57)

Chỉ phiên nguy cơ. Dùng recommended_emergency_phone hoặc cấu hình duyệt. Cho mở trình gọi ngay. Ghi riêng confirmed_emergency_call và emergency_call_button_pressed. Chỉ cho nhấn sau xác nhận đồng ý. Theo RedFlagScreeningServiceImpl, số dài 3–20 ký tự gồm chữ số, dấu cộng, gạch nối hoặc khoảng trắng. Gửi đủ hai cờ, chỉ kèm emergency_phone_number và emergency_call_pressed_at khi nhấn. Nếu chưa gửi 56 thì gộp vào 56, nếu đã nhận phiên dùng session_id cho 57. Giữ số khi máy không gọi được. Không suy ra đã kết nối. Lỗi ghi không cản gọi. [Giới hạn G04](gap-analysis.md#g04)

## F05

**Gắn phiên vừa nhập** · N · L · U P0 · SUPPORTED

[A53](api-capability-matrix.md#a53)

Sau 3 hoặc khôi phục đúng chủ, phiên 56 chưa gắn, path session_id là UUID, không dùng screening_id. Kiểm tra patient_id trả về. Xung đột dừng gắn, không ghi đè hoặc mang phiên qua đổi tài khoản.

## F06

**Đăng nhập** · K · L · U P1 T3–4 · SUPPORTED

[A03](api-capability-matrix.md#a03)

login_identifier tên hoặc điện thoại, password không rỗng. Không sửa mật khẩu. Lưu access_token, refresh_token với expires_in và refresh_expires_in, kiểm token_type và user.is_active. Dùng user.user_id cho khóa phiên, user.person_id cho hồ sơ. Chọn cây theo role_name. 1007 ở L.

## F07

**Khôi phục hoặc hết hạn** · N+B · A · U Lỗi T3 · SUPPORTED

[A05](api-capability-matrix.md#a05)

Gửi refresh_token duy nhất một lần cho các yêu cầu đồng thời. Thay nguyên tử cả cặp và user. Thất bại xác thực xóa phiên. Mất mạng giữ chế độ đọc hợp lệ.

## F08

**Đăng ký** · K · R · P1 H A1 · SUPPORTED

[A06](api-capability-matrix.md#a06)

full_name 1–150, phone_number 10 số, username 1–100, password 8–72 khớp confirm_password. Tùy chọn date_of_birth ISO, gender Nam/Nu, province_city và ward_commune ≤100, street_address ≤255. Kiểm tra role_name bệnh nhân, về L. Trùng dữ liệu cho sửa, không đăng ký nhân viên.

## F09

**Xin mã và đặt lại** · K · F · U Lỗi · SUPPORTED

[A02](api-capability-matrix.md#a02) → [A07](api-capability-matrix.md#a07)

phone_number bắt đầu 0 đủ 10 số, tối đa 5 yêu cầu/15 phút. Bước sau gửi cùng số, reset_token một lần, new_password và confirm_password trùng, không trống. 2 thành công mới mở bước mã. 7 thành công xóa mã về L. 1006 dừng gửi. Kiểm thử SMS thật trước phát hành.

## F10

**Đổi mật khẩu** · N+B · A · U Đăng nhập · SUPPORTED

[A01](api-capability-matrix.md#a01)

Sheet yêu cầu current_password, new_password, confirm_password khớp mật khẩu mới. 1000 xóa bí mật, yêu cầu đăng nhập lại. 1007 chỉ báo sai mật khẩu hiện tại.

## F11

**Đăng xuất trực tuyến** · N+B · A · T5 U · SUPPORTED

[A04](api-capability-matrix.md#a04)

Bearer hiện tại và refresh_token của thiết bị. Không chờ phản hồi mới khóa dữ liệu. Xóa phiên ngay. Chỉ ghi nhận thu hồi phía máy chủ khi 1000.

## F12

**Thoát khi ngoại tuyến** · N+B · A · T5 U · CLIENT_ONLY

—

Hủy tác vụ và xóa khóa, bản lưu, token, lịch sử điều hướng. Về T, không hứa đã thu hồi từ xa, không lưu token để gửi sau.

## F13

**Đọc bản lưu hồ sơ** · N+B · A · T6 U · CLIENT_ONLY

—

Đúng tài khoản, đúng vai trò, phiên còn hiệu lực, đã có GET thành công. Chỉ đọc, ghi thời điểm đồng bộ và cho tải lại. Hết phiên ẩn ngay.

## F14

**Xem và sửa cá nhân** · N+B · A · P1 H A1 U · SUPPORTED

[A12](api-capability-matrix.md#a12) → [A13](api-capability-matrix.md#a13)

GET bản thân. PUT chỉ trường thay đổi như R, không username hay mật khẩu. date_of_birth đọc năm, chỉ gửi khi người dùng nhập lại ngày đủ. Hiện full_name, năm, gender, phone_number và địa chỉ. Không tạo ngày 01/01. PUT thành công thay bản lưu.

## F15

**Bổ sung hành chính** · N · A · P1 H A1 · SUPPORTED

[A10](api-capability-matrix.md#a10) → [A11](api-capability-matrix.md#a11)

GET tự thân. PUT person_id từ 10 và phần đổi. occupation theo danh sách, ethnicity ≤50, health_insurance_number ≤30, health_insurance_valid_until ISO, emergency_contact_name_and_address và emergency_contact_phone_number 10 số. Hiện nghề, dân tộc, bảo hiểm và liên hệ theo đúng khóa. Sai chủ khóa sửa và tải lại.

## F16

**Xem đơn vị của tôi** · B · A · U Hồ sơ · SUPPORTED

[A08](api-capability-matrix.md#a08)

Không truyền mã người khác. Hiện branch_id khi person_id đúng phiên. Thiếu thì báo chưa có thông tin, không đổi chi nhánh.

## F17

**Kiểm tra hôm nay** · N · J · U P phụ lục A M16 · SUPPORTED

[A87](api-capability-matrix.md#a87) → [A86](api-capability-matrix.md#a86)

Đọc is_eligible, active_record_id, active_cycle_id, current_day_in_cycle, scored_today và today_score_id. Lấy 86 theo ID chu kỳ khi có. Chỉ bật E khi đủ điều kiện và nhật ký khớp. false giải thích chưa có chu kỳ. Lỗi không tự đổi thành false.

## F18

**Xem chu kỳ cũ** · N+B · J W · P phụ lục A B C · SUPPORTED

[A88](api-capability-matrix.md#a88) → [A86](api-capability-matrix.md#a86)

patient_id từ bản thân hoặc hồ sơ MAN được phép. Chọn cycle_id → 86. start_date đến end_date, cycle_status, eligible_day_count và logs theo cycle_day_number. Hiện hss_score, iss_score, total_score và daily_status. B không sửa.

## F19

**Tạo điểm** · N · E · U P phụ lục A M16 · SUPPORTED

[A87](api-capability-matrix.md#a87) → [A85](api-capability-matrix.md#a85)

87 đủ điều kiện, scored_today=false. record_id số từ active_record_id, hss_score và iss_score nguyên 0–3. Bỏ date để máy chủ xác định hôm nay. 201 nhận uas7_id và total_score. Về J đọc 87 và 86. Trùng ngày tải lại, không POST lần hai.

## F20

**Sửa hôm nay** · N · E · U P phụ lục A M16 · SUPPORTED

[A87](api-capability-matrix.md#a87) → [A86](api-capability-matrix.md#a86) → [A91](api-capability-matrix.md#a91)

scored_today=true. Khớp today_score_id với logs.uas7_id đúng ngày và hồ sơ. Path uas7_score_id dạng số. Chỉ gửi hai điểm đã kiểm tra. Đọc uas7_score_id và daily_uas_score. Tải lại J. Không đổi ngày hoặc daily_status.

## F21

**Mở lịch sử** · N+B · H W · U B C · SUPPORTED

[A70](api-capability-matrix.md#a70)

N dùng user.person_id của bệnh nhân, B dùng patient_id từ 71. Không nhận ID tự do từ liên kết. ExamHistoryResponse theo exam_date giảm dần, visit_number, record_type và follow_up_date. B lọc record_id trước hiển thị. Chọn exam_id → V.

## F22

**Lọc và phân trang** · B · D · B A0 U · PARTIALLY_SUPPORTED

[A71](api-capability-matrix.md#a71)

page từ 1. patient_id số, record_type CAP/MAN, status theo miền hợp lệ, bỏ lọc trống. Giữ kích thước mặc định. content → full_name, record_id, first_examination_at, record_type, status. Dừng theo totalPages hoặc trang trống. [Giới hạn G22](gap-analysis.md#g22)

## F23

**Xem và cập nhật chuyển tuyến** · B · W · B A0–2 V · PARTIALLY_SUPPORTED

[A71](api-capability-matrix.md#a71) → [A75](api-capability-matrix.md#a75)

Mở từ dòng 71 đúng record_id. Sheet gửi id và chan_doan_tuyen_truoc hoặc chan_doan_ban_dau_phong_kham không rỗng khi đổi. Đọc referral_diagnosis, initial_clinic_diagnosis, outpatient_treatment_start_date và outpatient_treatment_end_date. Làm mới D. [Giới hạn G23](gap-analysis.md#g23)

## F24

**Đọc lần khám** · N+B · V · B C B8–9 U · SUPPORTED

[A65](api-capability-matrix.md#a65)

exam_id từ 70 hoặc 60, đối chiếu record_id. exam_date, visit_number, follow_up_date, instructions. B thêm visit_summary, next_visit_plan, has_fever, fever_temperature_c, serum_sample_collected. Không render Object thô.

## F25

**Tạo lượt** · B · X · B C B4/8/9 · SUPPORTED

[A60](api-capability-matrix.md#a60)

Có hồ sơ và nhân viên. record_id, exam_date ISO và dữ liệu biểu mẫu X. Để service cấp visit_number. 201 kiểm exam_id và record_id, thay X bằng V, làm mới 70. Nếu timeout đối chiếu lịch sử trước khi tạo tiếp.

## F26

**Sửa lượt và hẹn** · B · X · B B4/8/9 · SUPPORTED

[A65](api-capability-matrix.md#a65) → [A72](api-capability-matrix.md#a72)

Nạp 65, path exam_id, gửi phần đổi của has_fever, fever_temperature_c, serum_sample_collected, follow_up_date, visit_summary, next_visit_plan, instructions. 200 trở về V tải lại 65 và 70. Không gửi null để xóa. Hẹn chỉ là ngày trên lượt.

## F27

**Đọc và thêm lần đo** · B · V Y · B B4 V 4 · PARTIALLY_SUPPORTED

[A68](api-capability-matrix.md#a68) → [A59](api-capability-matrix.md#a59)

68 theo exam_id. 59 gửi exam_id chuỗi và trường đã nhập theo mục Y. Ít nhất một giá trị thực. 201 nhận vital_sign_id. V đọc lại theo measured_at. Timeout đối chiếu lịch đo. [Giới hạn G27](gap-analysis.md#g27)

## F28

**Xem nghiệm pháp** · B · V · B B2.4 V · SUPPORTED

[A124](api-capability-matrix.md#a124)

Chỉ MAN, record_id và exam_id cùng hồ sơ. Hiện hai cờ ngưng thuốc và số ngày, results theo test_type_name, result, numeric_threshold hoặc text_threshold, unit và ba điểm NRS. 404 báo chưa tìm thấy, không suy ra âm tính.

## F29

**Đọc đơn** · N+B · Q · B B7/C U · PARTIALLY_SUPPORTED

[A95](api-capability-matrix.md#a95)

record_id đã xác thực, page từ 1, page_size 20, dừng khi ít hơn 20. Giữ thứ tự server. prescription_id, prescribed_date, prescription_status, items theo medicine_name hoặc custom_medicine_name, dosage, duration. Hiện treatment_notes và medications_to_stop_before_follow_up nếu có. [Giới hạn G29](gap-analysis.md#g29)

## F30

**Mở album** · N+B · G · U B D P B3 · SUPPORTED

[A115](api-capability-matrix.md#a115) → [A113](api-capability-matrix.md#a113) → [A114](api-capability-matrix.md#a114) → [A101](api-capability-matrix.md#a101) → [A102](api-capability-matrix.md#a102)

MAN từ H, J có active_record_id hợp lệ hoặc W. chronic_record_id → episode_id → location_id. Đọc 114 theo vị trí. Đối chiếu attachment_id với 101 theo record_id. Hiện lesion_episode_name, body_location, captured_at, progression_stage. Mở file_url được ký, 102 chỉ khi lưu cục bộ. Không thấy liên kết thì ẩn ảnh và tải lại.

## F31

**Tạo đợt và vị trí** · N · G · U Ảnh · SUPPORTED

[A103](api-capability-matrix.md#a103) → [A104](api-capability-matrix.md#a104)

chronic_record_id và lesion_episode_name, sau đó episode_id và body_location. Hai nhãn trim 1–255. Cho dùng đợt hiện có. Giữ episode_id nếu bước hai lỗi. Có location_id mới mở C.

## F32

**Tải và gắn ảnh** · N · C · U Ảnh I IV · SUPPORTED

[A99](api-capability-matrix.md#a99) → [A105](api-capability-matrix.md#a105)

Ảnh không rỗng ≤5 MiB, multipart file và record_id. Gửi attachment_id, episode_id, location_id dạng chuỗi và captured_at có offset cho 105. photo_id hợp lệ về G. Sau 99 lỗi liên kết báo “Ảnh đã tải lên, chưa gắn vào đợt”. Đọc 114 trước khi thử riêng 105.

## F33

**Lọc và so sánh** · N+B · G · U B D · CLIENT_ONLY

—

Chọn ngày hoặc hai ảnh đã tải cùng location_id, có captured_at. Giữ tỷ lệ, phóng to, ghi giờ và giai đoạn, thoát về vị trí cũ.

## F34

**Xem chỉ dẫn ngừng thuốc** · N+B · Q · B B7 · SUPPORTED

[A95](api-capability-matrix.md#a95) → [A96](api-capability-matrix.md#a96)

Chọn prescription_id thuộc đơn đang xem. Hiện instructions theo medication_to_stop, stop_from_date, duration_off_days, purpose, other_purpose_details. Thiếu không suy diễn từ ghi chú.

## F35

**Lập đơn** · B · Z · B B7 V · SUPPORTED

[A129](api-capability-matrix.md#a129) → [A94](api-capability-matrix.md#a94)

record_id, prescribed_date, prescription_status, treatment_notes, items theo Z. Danh mục 129 lấy medicine_id và medicine_name theo treatment_group nếu lọc. 201 giữ prescription_id, tải lại Q. Phần chỉ dẫn chi tiết lưu riêng sau khi có mã.

## F36

**Sửa đơn** · B · Z · B B7 · SUPPORTED

[A95](api-capability-matrix.md#a95) → [A97](api-capability-matrix.md#a97)

Tải lại 95 đúng ID, path prescription_id số. Chỉ gửi trường đổi. Nếu sửa items phải gửi nguyên mảng hợp lệ. So khớp ID, cập nhật Q theo response. Xung đột nạp lại trước khi sửa.

## F37

**Thay bảng ngừng thuốc** · B · Z · B B7 V · SUPPORTED

[A96](api-capability-matrix.md#a96) → [A98](api-capability-matrix.md#a98)

Đọc 96 trước. prescription_id số và toàn bộ instructions sau khi xác nhận thay thế. Không gộp lưu với 94/97. Đọc lại 96 và 95. Lỗi giữ bảng đang nhập, không báo cả đơn thất bại.

## F38

**Ghi thông tin phiên test** · B · O · B B2.4 · SUPPORTED

[A65](api-capability-matrix.md#a65) → [A124](api-capability-matrix.md#a124) → [A125](api-capability-matrix.md#a125)

MAN, doctor.doctor_id khớp person_id bác sĩ. Nạp 124, chỉ mở mới khi xác nhận chưa có phiên. Hai cờ antihistamine_discontinued, corticosteroid_discontinued, true cần *_discontinuation_days nguyên ≥0, false bỏ số ngày. Lưu theo cặp record_id và exam_id. Kiểm stimulation_test_session_id rồi tải lại 124. Không tự tạo kết quả.

## F39

**Cập nhật tiền sử gia đình** · B · W · B B3 V · PARTIALLY_SUPPORTED

[A71](api-capability-matrix.md#a71) → [A75](api-capability-matrix.md#a75)

Hiện family_history, family_history_details và treated_before_first_visit. Gửi tien_su_gia_dinh, tien_su_gia_dinh_ghi_ro, da_dieu_tri_truoc_kham khi đổi. Nạp lại dòng 71. Không diễn giải null là Không. [Giới hạn G39](gap-analysis.md#g39)

## F40

**Phân nhóm dự kiến** · N · Bước 2–3 · P2 M5 U · BLOCKED

[A61](api-capability-matrix.md#a61)

Loại biểu hiện và thời gian dưới, bằng hoặc trên 6 tuần. Không mở bước độc lập vì không có đích khai tiếp. [Giới hạn G40](gap-analysis.md#g40)

## F41

**Đánh giá nguy cơ và dị nguyên** · N · Bước 3 · P3 I§V M6 · BLOCKED

[A78](api-capability-matrix.md#a78) → [A99](api-capability-matrix.md#a99)

Ảnh, yếu tố, tiền sử phản vệ và thay đổi triệu chứng. Hoãn cả bước và hai nhánh phụ thuộc. [Giới hạn G41](gap-analysis.md#g41)

## F42

**Tư vấn và khai diễn biến cấp** · N · A0–5 · P A M7–8 · UNSUPPORTED

[A77](api-capability-matrix.md#a77)

Thời gian, da, hô hấp, tuần hoàn, tiêu hóa. Ẩn bản đồ và phần tổng kết. [Giới hạn G42](gap-analysis.md#g42)

## F43

**Nhiễm trùng, điều trị, tiền sử bản thân và gia đình** · N · A6–9 · P A M8 · UNSUPPORTED

[A81](api-capability-matrix.md#a81) → [A83](api-capability-matrix.md#a83)

Câu trả lời theo thời điểm và điều kiện. Không ghi vào phiếu khám. [Giới hạn G43](gap-analysis.md#g43)

## F44

**Khai chẩn đoán cũ, biểu hiện, sẩn và phù** · N · B1–4 · P B H M10–12 · UNSUPPORTED

[A58](api-capability-matrix.md#a58) → [A80](api-capability-matrix.md#a80)

B2 quyết định hiện B3, B4 hay cả hai. Hoãn toàn bộ biểu mẫu 56 câu. Ảnh độc lập tại G. [Giới hạn G44](gap-analysis.md#g44)

## F45

**Đợt trước, thuốc, tiền sử** · N · B5–8 · P B H · UNSUPPORTED

[A82](api-capability-matrix.md#a82) → [A83](api-capability-matrix.md#a83) → [A75](api-capability-matrix.md#a75)

Bảng lặp và dữ liệu dùng chung bước 3. Ẩn gửi và sửa bản khai. [Giới hạn G45](gap-analysis.md#g45)

## F46

**Tuân thủ, đáp ứng và ảnh trước tái khám** · N · B9–10 · P B U M15 · BLOCKED

[A85](api-capability-matrix.md#a85) → [A105](api-capability-matrix.md#a105)

Cần lịch và liên kết từng lần. Không dùng điểm ngày làm phiếu tái khám. [Giới hạn G46](gap-analysis.md#g46)

## F47

**AAS7** · N+B · Nhật ký phù · P phụ lục B U M16 · UNSUPPORTED

—

Bảng theo dõi bảy ngày. Ẩn toàn bộ. [Giới hạn G47](gap-analysis.md#g47)

## F48

**UCT, AECT, DLQI, CU-Q2oL tự điền** · N+B · Thang đo · P phụ lục H B · UNSUPPORTED

[A80](api-capability-matrix.md#a80)

Câu hỏi chuẩn hóa và tổng. Không tính từ HSS hay nhập thay bệnh nhân. [Giới hạn G48](gap-analysis.md#g48)

## F49

**Thông báo đẩy** · N+B · Nhắc lịch · T7 U M9 · UNSUPPORTED

—

Đăng ký thiết bị, nhận và mở thông báo. Không xin quyền, tiêu chí 7 chưa đạt. [Giới hạn G49](gap-analysis.md#g49)

## F50

**Tra cứu và tạo hồ sơ đầu tiên** · B · Tiếp nhận · B A1 V · BLOCKED

[A20](api-capability-matrix.md#a20) → [A24](api-capability-matrix.md#a24) → [A61](api-capability-matrix.md#a61)

Chọn bệnh nhân đã đối chiếu. Không cho nhập mã tùy ý để tạo. [Giới hạn G50](gap-analysis.md#g50)

## F51

**Đồng bộ HIS và BM-10** · B · Hành chính · B A1 V I · UNSUPPORTED

[A20](api-capability-matrix.md#a20)

CCCD, hành chính, bảo hiểm, nguồn trường. Không lấy profile B thay bệnh nhân. [Giới hạn G51](gap-analysis.md#g51)

## F52

**Lưu nháp đa bước và hoàn tất bệnh án** · B · B1–9 · B U · UNSUPPORTED

[A75](api-capability-matrix.md#a75)

Tiến độ từng mục, kiểm tra thiếu, ký hoàn tất. Chỉ lưu giao dịch riêng có thật. [Giới hạn G52](gap-analysis.md#g52)

## F53

**Sửa dị nguyên, nhiễm trùng CAP, đợt cũ MAN và tiền sử** · B · B2–3 · B V · UNVERIFIED

[A69](api-capability-matrix.md#a69) → [A78](api-capability-matrix.md#a78) → [A81](api-capability-matrix.md#a81) → [A82](api-capability-matrix.md#a82) → [A83](api-capability-matrix.md#a83)

Cần đọc lại giá trị trước upsert. Chưa mở form thay thế. [Giới hạn G53](gap-analysis.md#g53)

## F54

**Thêm, sửa, xóa dòng test** · B · B2.4 · B V · UNVERIFIED

[A119](api-capability-matrix.md#a119) → [A121](api-capability-matrix.md#a121) → [A123](api-capability-matrix.md#a123) → [A122](api-capability-matrix.md#a122)

Cần phiên và danh mục cho bác sĩ phụ trách. Chỉ dùng O và đọc 124. [Giới hạn G54](gap-analysis.md#g54)

## F55

**Khám theo thể và tổng thang đo** · B · B3–4 · B V · UNVERIFIED

[A65](api-capability-matrix.md#a65) → [A77](api-capability-matrix.md#a77) → [A80](api-capability-matrix.md#a80)

Cần đọc lại clinical_findings theo loại. Giữ sinh hiệu riêng. [Giới hạn G55](gap-analysis.md#g55)

## F56

**Bảng tổn thương lặp** · B · B3 · B V · UNVERIFIED

[A58](api-capability-matrix.md#a58) → [A67](api-capability-matrix.md#a67) → [A73](api-capability-matrix.md#a73) → [A74](api-capability-matrix.md#a74) → [A62](api-capability-matrix.md#a62) → [A63](api-capability-matrix.md#a63) → [A133](api-capability-matrix.md#a133)

Cần định danh từng dòng và từ điển. Không sửa hàng khi chưa xác minh. [Giới hạn G56](gap-analysis.md#g56)

## F57

**Xem và ghi xét nghiệm** · N+B · B5 · B U · UNVERIFIED

[A92](api-capability-matrix.md#a92) → [A93](api-capability-matrix.md#a93)

Cần exam_id, kết quả theo thể. Ẩn cả đọc và ghi. [Giới hạn G57](gap-analysis.md#g57)

## F58

**Chẩn đoán và cập nhật đầu bệnh án** · B · B6 A0 · B V U · UNVERIFIED

[A69](api-capability-matrix.md#a69) → [A76](api-capability-matrix.md#a76) → [A79](api-capability-matrix.md#a79)

Đọc lại loại và phân nhóm đã kết luận. Chỉ hiện loại hồ sơ, không gọi là kết luận. [Giới hạn G58](gap-analysis.md#g58)

## F59

**Quản lý lịch hẹn và trạng thái đến khám** · B · C · B C · UNSUPPORTED

[A60](api-capability-matrix.md#a60) → [A72](api-capability-matrix.md#a72)

Ngày hẹn, đặt chỗ, đổi hủy. Chỉ ghi ngày hẹn trên X. [Giới hạn G59](gap-analysis.md#g59)

## F60

**Chụp, gắn và xóa ảnh trong đợt thay bệnh nhân** · B · D · B D U · BLOCKED

[A99](api-capability-matrix.md#a99) → [A100](api-capability-matrix.md#a100) → [A105](api-capability-matrix.md#a105) → [A108](api-capability-matrix.md#a108)

Cần quyền sửa liên kết ảnh. B chỉ xem. Không xóa tệp thay cho liên kết. [Giới hạn G60](gap-analysis.md#g60)

## F61

**Phân loại ảnh tự động và tách sẩn/phù** · N+B · G · B D U I IV · UNSUPPORTED

[A114](api-capability-matrix.md#a114)

Cần nhãn tin cậy. Không suy từ tên đợt. [Giới hạn G61](gap-analysis.md#g61)

## F62

**Tải trực tiếp danh sách lượt theo hồ sơ** · B · C · B C · UNVERIFIED

[A66](api-capability-matrix.md#a66)

Muốn đọc theo record_id. Dùng 70 rồi lọc đúng hồ sơ. [Giới hạn G62](gap-analysis.md#g62)

## F63

**Đọc lại các phiên đỏ** · N+B · Lịch sử đỏ · U P0 · UNVERIFIED

[A55](api-capability-matrix.md#a55)

Cần xác thực quyền. Không mở lịch sử đỏ. [Giới hạn G63](gap-analysis.md#g63)
