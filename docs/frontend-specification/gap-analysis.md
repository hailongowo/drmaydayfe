# Chênh lệch và điều kiện mở lại

[Nguồn và ký hiệu](frontend-specification.md) · G dùng cùng số F. Mức độ đề xuất theo ảnh hưởng. Nghiêm trọng chặn nghiệm thu yêu cầu bắt buộc hoặc an toàn. Cao ảnh hưởng luồng hoặc quyền. Vừa giới hạn một phần độc lập. Câu cuối mỗi mục là điều kiện tương lai, không phải API đã có. Đối chiếu Java qua liên kết Nguồn của từng A.

## G03

**Gửi phiên mới** · [F03](api-mapping.md#f03) · P0 U · K · T · Nghiêm trọng · PARTIALLY_SUPPORTED

[A56](api-capability-matrix.md#a56)

Java QA xác nhận tạo 201/1000, cập nhật 200/1000. [G03 phía mobile](../frontend-architecture/api-integration-architecture.md) chỉ nhận tạo mới đã kiểm. POST trùng UUID có thể sửa lượt ẩn danh trước khi nhận phản hồi. Chưa có cách chứng minh chủ và đối soát an toàn trong F03. Giữ khóa cập nhật và phát lại đến khi chủ hợp đồng xác nhận quy trình an toàn.

## G04

**Xác nhận và mở trình gọi** · [F04](api-mapping.md#f04) · U P0 · K · T · Nghiêm trọng · PARTIALLY_SUPPORTED

[A57](api-capability-matrix.md#a57)

Người dùng xác nhận ngày 14/12/2026 dùng Bước 0 của [thiết kế luồng bệnh nhân](../Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx) và số 115. [Gói cục bộ](../../mobile/src/features/triage/step-zero.vi.json) giữ nguyên câu hỏi và cảnh báo. Theo cập nhật của người dùng, ưu tiên trọn gói A54 APP_GD1_V1 với đúng bốn khóa và số đã duyệt. Khi A54 lỗi, dùng Bước 0 cục bộ và khóa gửi. Đã kiểm hộp thoại A54 và đường âm tính tới đăng nhập trên Android Emulator. G04 và M01 đã nghiệm thu cho P43 trên Expo Go với xác nhận của người dùng cho hai ca trình gọi. Kiểm lại M01 ở P71 và P72 trước phát hành. Chỉ thử trình gọi khi có đích QA an toàn được duyệt.

## G22

**Lọc và phân trang** · [F22](api-mapping.md#f22) · B A0 U · B · D · Vừa · PARTIALLY_SUPPORTED

[A71](api-capability-matrix.md#a71)

Spec ghi page_size, controller nhận size. Không cho đổi kích thước. Chỉ giữ phần độc lập. Đồng bộ tên tham số, test trang kế tiếp.

## G23

**Xem và cập nhật chuyển tuyến** · [F23](api-mapping.md#f23) · B A0–2 V · B · W · Vừa · PARTIALLY_SUPPORTED

[A71](api-capability-matrix.md#a71) → [A75](api-capability-matrix.md#a75)

Thiếu toàn bộ hành chính BM-10, không gán nhãn HIS. Không sửa trạng thái. Chỉ giữ phần độc lập. Chốt trường bảo hiểm, nguồn và quyền cập nhật.

## G27

**Sinh hiệu và bất thường cơ quan** · [F27](api-mapping.md#f27) · B B4, V 4 · B · V Y · Cao · PARTIALLY_SUPPORTED

[A59](api-capability-matrix.md#a59) và [A68](api-capability-matrix.md#a68) dùng VitalSignsResponse. Hai trường co_bat_thuong_co_quan và bat_thuong_co_quan_ghi_ro trong đặc tả bị @JsonIgnore tại DTO. Chỉ ghi và đọc các chỉ số còn lại. Phần bất thường cơ quan UNVERIFIED đến khi kiểm tra được dữ liệu lưu và trả lại.

## G29

**Đọc đơn** · [F29](api-mapping.md#f29) · B B7/C U · N+B · Q · Vừa · PARTIALLY_SUPPORTED

[A95](api-capability-matrix.md#a95)

Không có khóa lượt khám trên đơn. Chỉ giữ phần độc lập. Bổ sung quan hệ đơn và lượt trước khi ghép theo C.

## G39

**Cập nhật tiền sử gia đình** · [F39](api-mapping.md#f39) · B B3 V · B · W · Vừa · PARTIALLY_SUPPORTED

[A71](api-capability-matrix.md#a71) → [A75](api-capability-matrix.md#a75)

Chưa có bảng quan hệ thân nhân chi tiết. MedicalRecordServiceImpl giữ mô tả nếu gửi null nên chưa hỗ trợ xóa mô tả khi đổi từ Co. Chỉ giữ phần độc lập. Xác nhận mã và cấu trúc từng thân nhân.

## G40

**Phân nhóm dự kiến** · [F40](api-mapping.md#f40) · P2 M5 U · N · Bước 2–3 · Cao · BLOCKED

[A61](api-capability-matrix.md#a61)

61 chỉ B/admin, thiếu lưu phân nhóm của N và bước 3. Không mở bước độc lập vì không có đích khai tiếp. Cần lưu tiếp nhận có chủ và chuyển bước theo kết quả đã duyệt.

## G41

**Đánh giá nguy cơ và dị nguyên** · [F41](api-mapping.md#f41) · P3 I§V M6 · N · Bước 3 · Nghiêm trọng · BLOCKED

[A78](api-capability-matrix.md#a78) → [A99](api-capability-matrix.md#a99)

Thiếu tiêu chí duyệt, không có kết quả phân luồng và quyền ghi phù hợp. Hoãn cả bước và hai nhánh phụ thuộc. Duyệt quy tắc, kết quả có phiên bản và tái dùng B3/B4/B7.

## G42

**Tư vấn và khai diễn biến cấp** · [F42](api-mapping.md#f42) · P A M7–8 · N · A0–5 · Cao · UNSUPPORTED

[A77](api-capability-matrix.md#a77)

Không có thao tác N gửi bộ câu hoặc trả tư vấn trong `API_SPECIFICATION.md`. 77 là khám bác sĩ. Bản backend `7455608` đã seed mẫu biểu mẫu động `CAP_TU_KHAI` (10 phần A.0–A.9 qua `V7__seed_acute_self_report_template.sql`), nhưng các API biểu mẫu động (`/api/v1/templates`, `/api/v1/medical_records`) chưa được cập nhật vào `API_SPECIFICATION.md` và nằm ngoài phạm vi F01–39. Ẩn bản đồ và phần tổng kết. Cần đồng bộ spec và phê duyệt phạm vi trước khi mở.

## G43

**Nhiễm trùng, điều trị, tiền sử bản thân và gia đình** · [F43](api-mapping.md#f43) · P A M8 · N · A6–9 · Cao · UNSUPPORTED

[A81](api-capability-matrix.md#a81) → [A83](api-capability-matrix.md#a83)

Không có hợp đồng khai cấp của N trong `API_SPECIFICATION.md` (mẫu seed `CAP_TU_KHAI` trong `V7__seed_acute_self_report_template.sql` dùng hệ biểu mẫu động chưa đồng bộ vào spec, xem [KT11](#đối-chiếu-kỹ-thuật-bổ-sung)). Không ghi vào phiếu khám. Tách nguồn bệnh nhân và bác sĩ, đồng bộ spec và hỗ trợ rà soát.

## G44

**Khai chẩn đoán cũ, biểu hiện, sẩn và phù** · [F44](api-mapping.md#f44) · P B H M10–12 · N · B1–4 · Cao · UNSUPPORTED

[A58](api-capability-matrix.md#a58) → [A80](api-capability-matrix.md#a80)

Không có ghi bệnh sử mạn của N. Câu suy luận chưa chốt. Hoãn toàn bộ biểu mẫu 56 câu. Ảnh độc lập tại G. Chốt câu, trường ẩn và lưu tiến độ theo phiên.

## G45

**Đợt trước, thuốc, tiền sử** · [F45](api-mapping.md#f45) · P B H · N · B5–8 · Cao · UNSUPPORTED

[A82](api-capability-matrix.md#a82) → [A83](api-capability-matrix.md#a83) → [A75](api-capability-matrix.md#a75)

Thiếu thao tác tự khai của bệnh nhân. Ẩn gửi và sửa bản khai. Hợp đồng bảng lặp, nguồn câu trả lời và quyền sửa.

## G46

**Tuân thủ, đáp ứng và ảnh trước tái khám** · [F46](api-mapping.md#f46) · P B U M15 · N · B9–10 · Cao · BLOCKED

[A85](api-capability-matrix.md#a85) → [A105](api-capability-matrix.md#a105)

Bản backend `7455608` đã bổ sung `PUT/GET /api/v1/exams/{exam_id}/pre-visit-report` (`V6__pre_visit_report.sql`, hỗ trợ trạng thái `locked` khi bác sĩ mở phiên tái khám tiếp theo) cho phần tuân thủ, tác dụng phụ và đáp ứng B.9, nhưng chưa cập nhật vào `API_SPECIFICATION.md` và vẫn thiếu gắn ảnh theo lượt khám (B.10). Không dùng điểm ngày làm phiếu tái khám. Cần đồng bộ spec, chốt B.10 và liên kết lịch với từng bản ghi.

## G47

**AAS7** · [F47](api-mapping.md#f47) · P phụ lục B U M16 · N+B · Nhật ký phù · Cao · UNSUPPORTED

[A135](api-capability-matrix.md#a135) → [A136](api-capability-matrix.md#a136) → [A137](api-capability-matrix.md#a137)

Bản backend `7455608` đã đưa 3 API nhật ký phù mạch AAS7 (A135–137, phân hệ 15) vào `API_SPECIFICATION.md`. Tuy nhiên F47 vẫn nằm ngoài phạm vi F01–39 được duyệt; cần duyệt bộ câu hỏi tiếng Việt và mở phạm vi chính thức trước khi triển khai trên mobile. Ẩn toàn bộ trong phạm vi hiện tại.

## G48

**UCT, AECT, DLQI, CU-Q2oL tự điền** · [F48](api-mapping.md#f48) · P phụ lục H B · N+B · Thang đo · Cao · UNSUPPORTED

[A80](api-capability-matrix.md#a80)

Chưa có bộ câu và giao dịch nộp câu trả lời từ phía bệnh nhân. Bản backend `a469950` đã bổ sung `PUT/GET /api/v1/proms` (`uct_score`, `aect_score`, `act_legacy_score`, `dlqi_score`, `cu_q2ol_score`) và `PUT/GET /api/v1/activity-assessments`, nhưng chỉ cấp quyền ghi cho `DOCTOR`/`ADMIN` và chưa cập nhật `API_SPECIFICATION.md`. Không tính từ HSS hay nhập thay bệnh nhân. Chốt bản dịch, công thức theo phiên bản và hợp đồng chính thức.

## G49

**Thông báo đẩy** · [F49](api-mapping.md#f49) · T7 U M9 · N+B · Nhắc lịch · Nghiêm trọng · UNSUPPORTED

—

Bản backend `a469950` đã bổ sung hộp thư thông báo và đăng ký FCM token (`POST /api/v1/notifications/token`, `GET /api/v1/notifications`, `PUT /api/v1/notifications/{id}/read`, `DELETE /api/v1/notifications/{id}` qua migration `V4__notifications.sql`), nhưng chưa đồng bộ vào `API_SPECIFICATION.md`. Vẫn thiếu API gỡ token thiết bị khi đăng xuất, thiếu nguồn sự kiện tạo thông báo và Expo Go trên Android không hỗ trợ remote push. Không xin quyền, tiêu chí 7 chưa đạt. Cần vòng đời gỡ thiết bị theo tài khoản, đồng bộ spec và đích mở kín đáo.

## G50

**Tra cứu và tạo hồ sơ đầu tiên** · [F50](api-mapping.md#f50) · B A1 V · B · Tiếp nhận · Cao · BLOCKED

[A20](api-capability-matrix.md#a20) → [A24](api-capability-matrix.md#a24) → [A61](api-capability-matrix.md#a61)

Danh bạ quản trị chỉ ADMIN. Bản backend `a469950` đã bổ sung danh bạ cho bác sĩ/điều dưỡng (`GET /api/v1/doctor/patients/search` và `GET /api/v1/doctor/patients/{patient_id}` với quyền `DOCTOR`/`NURSE`), nhưng chưa đồng bộ vào `API_SPECIFICATION.md`. A61 vẫn nhận `loai_benh_an` thủ công (chưa tự phân loại 6 tuần). Không cho nhập mã tùy ý để tạo. Cần đồng bộ spec danh bạ bác sĩ và chốt tác giả phân loại 6 tuần.

## G51

**Đồng bộ HIS và BM-10** · [F51](api-mapping.md#f51) · B A1 V I · B · Hành chính · Cao · UNSUPPORTED

[A20](api-capability-matrix.md#a20)

Bản backend `a469950` bổ sung `GET /api/v1/doctor/patients/{patient_id}` trả đủ ngày sinh, `his_code`, `avatar_url`, địa chỉ, nghề nghiệp, dân tộc, BHYT, liên hệ khẩn cấp và `current_record` (chưa có trong `API_SPECIFICATION.md`), nhưng vẫn thiếu liên kết đồng bộ HIS và quyền ghi cập nhật hành chính BM-10 cho bác sĩ. Không lấy profile B thay bệnh nhân. Xác nhận trường cần thu, nguồn, quyền cập nhật và đồng bộ spec.

## G52

**Lưu nháp đa bước và hoàn tất bệnh án** · [F52](api-mapping.md#f52) · B U · B · B1–9 · Cao · UNSUPPORTED

[A75](api-capability-matrix.md#a75)

Bản backend `a469950` đã bổ sung cột `trang_thai` (`draft` | `completed`, mặc định `draft`) trên phiên khám `phienkham` (`V5__add_exam_status.sql`) cho A60/A65/A66/A70/A72 (chưa có trong `API_SPECIFICATION.md`), nhưng ở mức bệnh án (A75) vẫn chưa định nghĩa nháp đa bước toàn bộ hay đồ thị chuyển trạng thái. Chỉ lưu giao dịch riêng có thật. Cần đồng bộ spec, quy tắc chuyển, so phiên bản và kiểm tra hoàn tất.

## G53

**Sửa dị nguyên, nhiễm trùng CAP, đợt cũ MAN và tiền sử** · [F53](api-mapping.md#f53) · B V · B · B2–3 · Cao · UNVERIFIED

[A69](api-capability-matrix.md#a69) → [A78](api-capability-matrix.md#a78) → [A81](api-capability-matrix.md#a81) → [A82](api-capability-matrix.md#a82) → [A83](api-capability-matrix.md#a83)

69 trả Object. A83 chỉ nêu record_id trong request dù DTO có nhiều trường tiền sử. 78/81/82 thiếu giới hạn cấp lớp trong spec. Chưa mở form thay thế. Chốt DTO từng loại, quyền DOCTOR/ADMIN và quy tắc null.

## G54

**Thêm, sửa, xóa dòng test** · [F54](api-mapping.md#f54) · B V · B · B2.4 · Cao · UNVERIFIED

[A119](api-capability-matrix.md#a119) → [A121](api-capability-matrix.md#a121) → [A123](api-capability-matrix.md#a123) → [A122](api-capability-matrix.md#a122)

Service cần otherCause để ràng buộc other_trigger_name, danh mục không công bố cờ. Chỉ dùng O và đọc 124. Công bố cờ, quy tắc ngưỡng và test phân quyền.

## G55

**Khám theo thể và tổng thang đo** · [F55](api-mapping.md#f55) · B V · B · B3–4 · Cao · UNVERIFIED

[A65](api-capability-matrix.md#a65) → [A77](api-capability-matrix.md#a77) → [A80](api-capability-matrix.md#a80)

AcuteExamFindingsResponse và ChronicExamFindingsResponse bỏ một số trường cũ bằng @JsonIgnore. 65 trả Object, chưa rõ ánh xạ đọc sửa và trường thiếu khi thay thế. Bản backend `a469950` bổ sung `PUT/GET /api/v1/activity-assessments` và `PUT/GET /api/v1/proms` cho thang đo khám mạn, đồng thời A60 đã tự tạo dòng khám CAP/MAN kèm phiên khám, nhưng các endpoint mới chưa có trong `API_SPECIFICATION.md`. Giữ sinh hiệu riêng. Chốt schema CAP/MAN, đồng bộ spec và kiểm thử khứ hồi.

## G56

**Bảng tổn thương lặp** · [F56](api-mapping.md#f56) · B V · B · B3 · Cao · UNVERIFIED

[A58](api-capability-matrix.md#a58) → [A67](api-capability-matrix.md#a67) → [A73](api-capability-matrix.md#a73) → [A74](api-capability-matrix.md#a74) → [A62](api-capability-matrix.md#a62) → [A63](api-capability-matrix.md#a63) → [A133](api-capability-matrix.md#a133)

LesionDetailResponse bỏ các trường cũ ghi_chu, vi_tri_ghi_nhan và gia_tri_ghi_nhan. Chưa xác minh ánh xạ bảng theo thể và khóa xóa giữa hai đường dẫn. Không sửa hàng khi chưa xác minh. Kiểm chứng khóa, danh mục và dữ liệu đọc lại.

## G57

**Xem và ghi xét nghiệm** · [F57](api-mapping.md#f57) · B U · N+B · B5 · Nghiêm trọng · UNVERIFIED

[A92](api-capability-matrix.md#a92) → [A93](api-capability-matrix.md#a93)

Spec response chỉ created, DTO bỏ created. U nói theo hồ sơ nhưng 92 nhận exam_id. Ẩn cả đọc và ghi. Công bố trường, đơn vị và HTTP tạo/cập nhật.

## G58

**Chẩn đoán và cập nhật đầu bệnh án** · [F58](api-mapping.md#f58) · B V U · B · B6 A0 · Cao · UNVERIFIED

[A69](api-capability-matrix.md#a69) → [A76](api-capability-matrix.md#a76) → [A79](api-capability-matrix.md#a79)

diagnosis là Object. A76 và A79 không liệt kê đủ các trường request như DTO. Thiếu đồng bộ đã xác minh với A0. Chỉ hiện loại hồ sơ, không gọi là kết luận. Xác nhận schema đọc sau upsert và mã phân nhóm.

## G59

**Quản lý lịch hẹn và trạng thái đến khám** · [F59](api-mapping.md#f59) · B C · B · C · Vừa · UNSUPPORTED

[A60](api-capability-matrix.md#a60) → [A72](api-capability-matrix.md#a72)

Không có tài nguyên lịch đặt hoặc tình trạng đến. Chỉ ghi ngày hẹn trên X. Cần hợp đồng lịch nếu nghiệp vụ yêu cầu.

## G60

**Chụp, gắn và xóa ảnh trong đợt thay bệnh nhân** · [F60](api-mapping.md#f60) · B D U · B · D · Cao · BLOCKED

[A99](api-capability-matrix.md#a99) → [A100](api-capability-matrix.md#a100) → [A105](api-capability-matrix.md#a105) → [A108](api-capability-matrix.md#a108)

105/108 giới hạn PATIENT, 100 có thể bị chặn khi tệp đang dùng. B chỉ xem. Không xóa tệp thay cho liên kết. Chốt quyền theo người tạo và vòng đời liên kết.

## G61

**Phân loại ảnh tự động và tách sẩn/phù** · [F61](api-mapping.md#f61) · B D U I IV · N+B · G · Vừa · UNSUPPORTED

[A114](api-capability-matrix.md#a114)

Thiếu nhãn cấu trúc, chất lượng ảnh nghiên cứu và suy luận AI. Không suy từ tên đợt. Chốt chuẩn ảnh, nhãn và thẩm định riêng.

## G62

**Tải trực tiếp danh sách lượt theo hồ sơ** · [F62](api-mapping.md#f62) · B C · B · C · Vừa · UNVERIFIED

[A66](api-capability-matrix.md#a66)

66 trả wildcard. Dùng 70 rồi lọc đúng hồ sơ. Cụ thể hóa cả hai dạng phân trang.

## G63

**Đọc lại các phiên đỏ** · [F63](api-mapping.md#f63) · U P0 · N+B · Lịch sử đỏ · Cao · UNVERIFIED

[A55](api-capability-matrix.md#a55)

Mô tả public mâu thuẫn filter GET và guard phương thức. Không mở lịch sử đỏ. Cập nhật mô tả và kiểm thử chủ sở hữu.

## Đối chiếu kỹ thuật bổ sung

- KT1 · B · F53 · Vừa. MedicalRecordController khai báo thêm alias cho A83 và trả 200 khi cập nhật ngoài 201. SelfHistoryResponse cũng bỏ created. DevAuthController đã comment @RestController. Không tính alias và mã thử nghiệm là API client. Chờ hợp nhất hợp đồng.
- KT2 · N+B · F30–32 · Cao. A99/101 mô tả record_id tùy chọn nhưng AttachmentServiceImpl bắt buộc mã dương. A99 cần tệp thật. A113 cần episode_id và A114 cần ít nhất một khóa cha. Chỉ dùng yêu cầu đủ khóa. Biến thể thiếu khóa chưa xác minh, cần cập nhật ràng buộc trong tài liệu.
- KT3 · N+B · F06/21 · Cao. A03/05 chỉ ghi UserInfo, A70 chỉ ghi danh sách ExamHistoryResponse. Đã kiểm A03/A05 với N và B trên Java QA. A70 còn chờ kiểm JSON thật. Nếu thiếu định danh hoặc vai trò, khóa phần phụ thuộc. Bổ sung schema lồng và kiểm thử serialization.
- KT4 · N · F17 · Cao. Uas7ServiceImpl có thể ném lỗi khi không có hồ sơ MAN thay vì trả false như trường hợp thiếu chu kỳ. Không dựa vào tên lỗi nội bộ, không tự tạo hồ sơ. Chốt mã công khai theo môi trường.
- KT5 · B · F23/39/58 · Cao. MedicalRecordDetailResponse có @JsonUnwrapped cho record, A69 không liệt kê các trường này. Không phụ thuộc phần mở rộng, dùng dòng A71 và kết quả A75. Chốt hợp đồng chi tiết trước khi mở chỉnh sửa chuyên sâu.
- KT6 · N+B · F09/30 · Cao. Xác nhận gửi SMS thật, cấu hình lưu trữ và hạn URL ở môi trường đích. Không dùng mã thử nghiệm hay ảnh giả khi dịch vụ lỗi.

- KT7 · B · F39 và G45 · Cao. B 3.2 và V cần bảng điều trị trước khám và lựa chọn Không rõ. A75 chỉ nhận da_dieu_tri_truoc_kham boolean. Không tự đổi Không rõ thành false, không dùng đơn đang kê thay thuốc đã dùng. Hoãn bảng và giá trị thứ ba tới khi có mô hình bệnh sử phù hợp.
- KT8 · B · F35–37 · Cao. B 7 và V muốn phân tầng điều trị, giữ dữ liệu hai ô thuốc cũ. A129 có `treatment_group` (bản `a469950` bổ sung 5 giá trị enum Swagger: `Khang histamine H1 TH2`, `Sinh hoc/dich`, `Uc che mien dich`, `Corticosteroid toan than`, `Khac`), A94 có `treatment_plan_id` nhưng chưa xác nhận bảng quy đổi hay cách đọc dữ liệu cũ. Chỉ kê theo danh mục hoặc tên tùy chỉnh trong hợp đồng. Hoãn tự phân bậc và chuyển đổi dữ liệu cũ đến khi xác minh.
- KT9 · B · F52/58 · Cao. B 1, A0 và V còn trường lưu trữ, biến cũ cần xem lại và bảng chẩn đoán tái khám nhiều dòng. Không tự suy ra từ visit_summary. Cần chốt trường nào bắt buộc, quan hệ với exam_id và schema đọc/ghi trước khi nghiệm thu toàn bộ biểu mẫu.
- KT10 · N+B · F26 · Vừa. ExamServiceImpl chỉ cập nhật trường khác null. Hoãn thao tác xóa ngày hẹn, nhiệt độ và lời dặn đã có. Không dùng chuỗi rỗng hay giá trị 0 thay xóa. Cần quy tắc xóa rõ ràng và kiểm thử đọc lại.
- KT11 · N+B · F08/14/21/24–26/40–52/55 · Cao. Đồng bộ mã nguồn backend `anhhoangtrung05/DrMayDayBackend` nhánh `main` (`7455608`, ngày 20/12/2026): `backend/API_SPECIFICATION.md` đã tăng từ 134 lên **137 mục** (bổ sung 3 API AAS7 A135–137 cho G47), nhưng mã nguồn Java vẫn còn **32 endpoint mới** chưa cập nhật vào `API_SPECIFICATION.md` (hệ biểu mẫu động `/api/v1/templates`, `/api/v1/medical_records`, `/api/v1/answer-images`; danh bạ bác sĩ `/api/v1/doctor/patients/*`; thông báo & FCM `/api/v1/notifications*`; đánh giá hoạt động `/api/v1/activity-assessments`; PROMS `/api/v1/proms`; ảnh đại diện `/api/v1/profile/avatar` và `/api/v1/files/avatars/{file_name}`; báo cáo trước tái khám B.9 `/api/v1/exams/{exam_id}/pre-visit-report`), thêm trường trên DTO hiện có (`RegisterPatientRequest.his_code` placeholder chưa lưu DB, `PersonProfileResponse.avatar_url`, `MedicalRecordResponse.template_id`, `Exam*.status` = `draft` | `completed`, query `status` trên A66/A70), thêm 22 hằng `ErrorCode` mới (vẫn ánh xạ về bộ mã công khai 1001/1003/1004/1005), bật Flyway `V1`–`V7` (`V6__pre_visit_report.sql`, `V7__seed_acute_self_report_template.sql`, `ddl-auto: validate`) và CORS. Giữ nguyên phạm vi F01–39; chỉ mở hoặc tiêu thụ endpoint/trường mới sau khi `API_SPECIFICATION.md` được đồng bộ và phạm vi được phê duyệt.
