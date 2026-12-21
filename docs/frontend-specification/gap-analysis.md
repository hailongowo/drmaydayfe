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

Bản backend `69d5562` (`4a211f6`, `2a7111e`) đã khôi phục `exam_id` bắt buộc trên A94 (`POST /api/v1/prescriptions`), trả `exam_id` trong `PrescriptionResponse` và khôi phục bộ lọc `exam_id` tùy chọn trên A95 (`GET /api/v1/prescriptions`), đồng thời sửa lỗi `NOT NULL` cột `donthuoc.ma_phien_kham`. Tuy nhiên `backend/API_SPECIFICATION.md` chưa được đồng bộ. Cần đồng bộ hợp đồng A94/A95 và cập nhật client gửi `exam_id` khi lập đơn (F35) trước khi ghép theo lượt C.

## G39

**Cập nhật tiền sử gia đình** · [F39](api-mapping.md#f39) · B B3 V · B · W · Vừa · PARTIALLY_SUPPORTED

[A71](api-capability-matrix.md#a71) → [A75](api-capability-matrix.md#a75)

Chưa có bảng quan hệ thân nhân chi tiết. MedicalRecordServiceImpl giữ mô tả nếu gửi null nên chưa hỗ trợ xóa mô tả khi đổi từ Co. Chỉ giữ phần độc lập. Xác nhận mã và cấu trúc từng thân nhân.

## G40

**Phân nhóm dự kiến** · [F40](api-mapping.md#f40) · P2 M5 U · N · Bước 2–3 · Cao · PARTIALLY_SUPPORTED

[A61](api-capability-matrix.md#a61) · `POST /api/v1/medical_records`

FE có thể dựng ngay 4 câu hỏi Bước 2 theo nguyên văn [luồng bệnh nhân](../Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx) (loại tổn thương, ảnh, ngưỡng 6 tuần, thời gian tồn tại nốt) để rẽ nhánh `< 6 tuần → Nhánh A (CAP)` / `≥ 6 tuần → Nhánh B (MAN)`, và gọi `POST /api/v1/medical_records` (`3a940fb`) tạo hồ sơ `CAP` (kèm `CAP_TU_KHAI`) hoặc `MAN` (không cần template). Phần còn thiếu: backend chưa có endpoint lưu riêng 4 câu Bước 2 độc lập khỏi hồ sơ và chưa tự phân loại ngưỡng 6 tuần ở server.

## G41

**Đánh giá nguy cơ và dị nguyên** · [F41](api-mapping.md#f41) · P3 I§V M6 · N · Bước 3 · Nghiêm trọng · PARTIALLY_SUPPORTED

[A78](api-capability-matrix.md#a78) → [A99](api-capability-matrix.md#a99) · `F30–33`

FE có thể làm ngay 7 câu hỏi Bước 3 từ DOCX (đối chiếu ảnh qua `F30–33`, 4 nhóm dị nguyên, tiền sử phản ứng/phản vệ, bệnh nền nguy cơ), hiển thị cảnh báo sơ bộ "nên đến viện / nhập viện" nêu rõ căn cứ, mở tìm cơ sở y tế gần nhất bằng GPS (`expo-location`) + deep link bản đồ, và điền sẵn (prefill) cục bộ sang B.3, B.4, B.7. Phần còn thiếu: ngưỡng cảnh báo chính thức cần BS duyệt; `A78` chỉ cấp quyền `DOCTOR`/`ADMIN` nên BN chưa lưu trực tiếp sang `hoancanhkhoiphatdiung` (chỉ lưu được qua câu hỏi trong template Form Builder).

## G42

**Tư vấn và khai diễn biến cấp** · [F42](api-mapping.md#f42) · P A M7–8 · N · A0–5 · Cao · PARTIALLY_SUPPORTED

[A77](api-capability-matrix.md#a77) · `GET /api/v1/templates/CAP_TU_KHAI` · `POST/PUT/GET /api/v1/medical_records`

Backend `69d5562` đã có đủ Form Builder API (`/templates`, `/medical_records`, `/answers`, `/answer-images`), mở `A71` cho `PATIENT` (`4cd2c9c`) và seed sẵn mẫu `CAP_TU_KHAI` (`V7`, 10 phần A.0–A.9). FE có thể dựng ngay màn tư vấn mức độ, thanh tiến độ và tự lưu từng phần lên server. Phần còn thiếu: câu chữ "theo dõi tại nhà" ở màn tư vấn cần BS duyệt chính thức trước phát hành, và cần đồng bộ các endpoint Form Builder vào `API_SPECIFICATION.md`.

## G43

**Nhiễm trùng, điều trị, tiền sử bản thân và gia đình** · [F43](api-mapping.md#f43) · P A M8 · N · A6–9 · Cao · SUPPORTED

`GET /api/v1/templates/CAP_TU_KHAI` · `PUT/GET /api/v1/medical_records/{id}/answers`

Đã có đầy đủ trong template `CAP_TU_KHAI` (`V7__seed_acute_self_report_template.sql`) và API lưu/đọc câu trả lời của Form Builder cho bệnh nhân (`BENH_NHAN`). Chỉ cần đồng bộ hợp đồng Form Builder vào `API_SPECIFICATION.md`.

## G44

**Khai chẩn đoán cũ, biểu hiện, sẩn và phù** · [F44](api-mapping.md#f44) · P B H M10–12 · N · B1–4 · Cao · BLOCKED

[A58](api-capability-matrix.md#a58) → [A80](api-capability-matrix.md#a80)

FE có thể dựng trước giao diện cảnh báo 4 phân nhóm (CSU / CIndU / CSU+CIndU / Phù mạch đơn thuần), thẻ dọc tách ma trận và ẩn/hiện động B.3/B.4 theo B.2 từ bộ 56 câu trong DOCX (lưu nháp cục bộ). Tuy nhiên phần **nộp và lưu lên server bị chặn** vì backend chưa seed template form mạn tính (`MAN`), và toàn bộ mục B.4 vẫn mang nhãn `BAMAN_SL` chờ BS xác nhận trước khi khóa.

## G45

**Đợt trước, thuốc, tiền sử** · [F45](api-mapping.md#f45) · P B H · N · B5–8 · Cao · BLOCKED

[A82](api-capability-matrix.md#a82) → [A83](api-capability-matrix.md#a83) → [A75](api-capability-matrix.md#a75)

FE có thể dựng UI bảng lặp thuốc "+ Thêm dòng" và lưu nháp cục bộ theo DOCX. Tuy nhiên phần **nộp lên server bị chặn** vì backend chưa seed template form mạn tính (`MAN`), bảng `chitietthuocdieutritruocdo` chưa có FK về hồ sơ (`KT7`), chưa có cơ chế chụp vỏ thuốc/OCR tên thuốc, và các mục B.5–B.8 còn mang nhãn `BAMAN_SL` chờ BS xác nhận.

## G46

**Tuân thủ, đáp ứng và ảnh trước tái khám** · [F46](api-mapping.md#f46) · P B U M15 · N · B9–10 · Cao · PARTIALLY_SUPPORTED

`PUT/GET /api/v1/exams/{exam_id}/pre-visit-report` · [A99](api-capability-matrix.md#a99) → [A105](api-capability-matrix.md#a105)

Phần **B.9** (6 câu hỏi tuân thủ, lý do không đều, tác dụng phụ, đáp ứng, câu hỏi cho BS) đã có đủ API thật ở backend (`V6__pre_visit_report.sql`, hỗ trợ `locked` khi BS mở phiên tái khám tiếp theo). Phần **B.10** (ảnh theo dõi theo từng lần tái khám) vẫn chưa có cột `exam_id` trực tiếp trên ảnh (tạm dùng album `F30–32` theo hồ sơ MAN). Cần đồng bộ B.9 vào `API_SPECIFICATION.md` và chốt B.10.

## G47

**AAS7** · [F47](api-mapping.md#f47) · P phụ lục B U M16 · N+B · Nhật ký phù · Cao · SUPPORTED

[A135](api-capability-matrix.md#a135) → [A136](api-capability-matrix.md#a136) → [A137](api-capability-matrix.md#a137)

Backend đã có đủ 3 API `A135–137` trong `API_SPECIFICATION.md` và DOCX Phụ lục B đã có đủ 6 câu hỏi tiếng Việt. Có thể triển khai đầy đủ trên mobile; chỉ cần bác sĩ đối chiếu lại bản dịch tiếng Việt chuẩn của AAS7 trước khi phát hành chính thức.

## G48

**UCT, AECT, DLQI, CU-Q2oL & bảng hoạt động bệnh** · [F48](api-mapping.md#f48) · P phụ lục H B · N+B · Thang đo · Cao · PARTIALLY_SUPPORTED

`PUT/GET /api/v1/proms` · `PUT/GET /api/v1/activity-assessments`

Backend `69d5562` đã có đủ API cho **bác sĩ** nhập/xem điểm tổng PROMs (`uct_score`, `aect_score`, `act_legacy_score`, `dlqi_score`, `cu_q2ol_score`) và bảng mức độ hoạt động bệnh (9 điểm HSS7/ISS7/UAS7 theo 3 trạng thái dùng thuốc), và **bệnh nhân** đọc lại. Phần còn thiếu: **bộ câu hỏi từng mục tiếng Việt** để bệnh nhân tự điền UCT/AECT/DLQI/CU-Q2oL (cả 2 DOCX đều xác nhận chưa có nội dung từng câu) và đồng bộ vào `API_SPECIFICATION.md`.

## G49

**Thông báo & nhắc lịch** · [F49](api-mapping.md#f49) · T7 U M9 · N+B · Nhắc lịch · Nghiêm trọng · PARTIALLY_SUPPORTED

`GET/PUT/DELETE /api/v1/notifications` · `POST /api/v1/notifications/token`

Backend `69d5562` đã có đủ hộp thư thông báo (`V4`) kèm nguồn sự kiện lâm sàng tự động (`50007e6`: hẹn tái khám `appointment`, kết quả CLS `lab_result`, đơn thuốc mới `general`, lịch nhắc 07:00 hằng ngày). FE có thể làm ngay **hộp thư in-app** và **nhắc nhở cục bộ (local notification)** mỗi tối cho UAS7/AAS7 & nhắc ngày hẹn tái khám bằng `expo-notifications`. Phần còn thiếu: remote push FCM thực tế từ backend, API gỡ `fcm_token` khi đăng xuất, đồng bộ `API_SPECIFICATION.md`, và giới hạn Expo Go Android không hỗ trợ remote push (tiêu chí 7 chưa đạt đủ).

## G50

**Tra cứu và tạo hồ sơ đầu tiên** · [F50](api-mapping.md#f50) · B A1 V · B · Tiếp nhận · Cao · PARTIALLY_SUPPORTED

`GET /api/v1/doctor/patients/search` · `GET /api/v1/doctor/patients/{patient_id}` · [A61](api-capability-matrix.md#a61)

Backend `69d5562` đã có danh bạ tìm kiếm/xem bệnh nhân cho `DOCTOR`/`NURSE` và `A61` tạo hồ sơ. Phần còn thiếu: bộ lọc tách riêng **"Khám mới" vs "Tái khám"** (STT 18–19 Excel), tự phân loại 6 tuần ở server, và đồng bộ `doctor/patients/*` vào `API_SPECIFICATION.md`.

## G51

**Đồng bộ HIS và hành chính BM-10** · [F51](api-mapping.md#f51) · B A1 V I · B · Hành chính · Cao · PARTIALLY_SUPPORTED

`GET /api/v1/doctor/patients/{patient_id}`

Bác sĩ đã đọc được đầy đủ hành chính, `his_code`, `avatar_url`, nghề nghiệp, dân tộc, BHYT, liên hệ khẩn cấp và `current_record` (`latest_exam`, `latest_uas7`, `latest_uct`). Phần còn thiếu: đồng bộ dữ liệu HIS thực tế, quyền bác sĩ sửa hành chính BM-10, và đồng bộ `API_SPECIFICATION.md`.

## G52

**Lưu nháp và hoàn tất bệnh án** · [F52](api-mapping.md#f52) · B U · B · B1–9 · Cao · PARTIALLY_SUPPORTED

[A60](api-capability-matrix.md#a60) · [A72](api-capability-matrix.md#a72) · [A75](api-capability-matrix.md#a75)

Backend đã có `status: draft | completed` trên **phiên khám** (`V5`) và `trang_thai` trên hồ sơ (`A75`). Phần còn thiếu: lưu nháp đa bước toàn bệnh án kèm đồ thị chuyển trạng thái và kiểm tra điều kiện hoàn tất.

## G53

**Sửa dị nguyên, nhiễm trùng CAP, đợt cũ MAN và tiền sử** · [F53](api-mapping.md#f53) · B V · B · B2–3 · Cao · PARTIALLY_SUPPORTED

[A69](api-capability-matrix.md#a69) → [A78](api-capability-matrix.md#a78) → [A81](api-capability-matrix.md#a81) → [A82](api-capability-matrix.md#a82) → [A83](api-capability-matrix.md#a83)

Schema DTO request/response của `A78/81/82/83` và phân quyền `DOCTOR`/`ADMIN` đã được xác minh đầy đủ trong `backend/` và [API Design Excel](../API%20Design%20-%20IT4788%20-%20IT1%20CT3.xlsx) (STT 63–66). Phần còn thiếu: bảng thuốc đã dùng trước khám `dieu_tri_truoc_do` chưa có FK về hồ sơ (`KT7`), cần kiểm thử khứ hồi trên Java QA.

## G54

**Thêm, sửa, xóa dòng test CIndU** · [F54](api-mapping.md#f54) · B V · B · B2.4 · Cao · SUPPORTED

[A119](api-capability-matrix.md#a119) → [A121](api-capability-matrix.md#a121) → [A123](api-capability-matrix.md#a123) → [A122](api-capability-matrix.md#a122)

Schema DTO và ràng buộc ngưỡng XOR / NRS 0–10 đã xác minh trong `backend/` và Excel (STT 128, 134–136). Chỉ cần kiểm thử khứ hồi trên Java QA khi triển khai UI.

## G55

**Khám theo thể và tổng thang đo** · [F55](api-mapping.md#f55) · B V · B · B3–4 · Cao · SUPPORTED

[A65](api-capability-matrix.md#a65) → [A77](api-capability-matrix.md#a77) → [A80](api-capability-matrix.md#a80) · `PUT/GET /api/v1/activity-assessments` · `PUT/GET /api/v1/proms`

Schema DTO của `A77` (CAP), `A80` (MAN), `/activity-assessments` và `/proms` đã xác minh trong `backend/` và Excel (STT 71–72, 95–98); `A60` đã tự tạo dòng khám CAP/MAN kèm phiên khám. Cần đồng bộ `/activity-assessments` và `/proms` vào `API_SPECIFICATION.md` và kiểm thử khứ hồi.

## G56

**Bảng tổn thương lặp** · [F56](api-mapping.md#f56) · B V · B · B3 · Cao · SUPPORTED

[A58](api-capability-matrix.md#a58) → [A67](api-capability-matrix.md#a67) → [A74](api-capability-matrix.md#a74) → [A63](api-capability-matrix.md#a63) → [A133](api-capability-matrix.md#a133)

Schema DTO cho bảng CAP (`chitiettonthuongcaptinh`) và MAN (`chitiettonthuongsanphu`) cùng đường dẫn định tuyến theo `record_type` (`A74`/`A63`) đã xác minh trong `backend/` và Excel (STT 75–78, 143). Cần kiểm thử khứ hồi trên Java QA.

## G57

**Xem và ghi xét nghiệm CLS** · [F57](api-mapping.md#f57) · B U · N+B · B5 · Nghiêm trọng · SUPPORTED

[A92](api-capability-matrix.md#a92) → [A93](api-capability-matrix.md#a93)

Schema DTO CAP/MAN (tự tính `nlr`/`plr`, kiểm tra `asst_wheal_diameter_mm`) đã xác minh trong `backend/` và Excel (STT 104–105); commit `bf14389` đã sửa kiểm tra quyền sở hữu `A92` của bệnh nhân theo `person_id` và `50007e6` tự ghi thông báo `lab_result`. Chỉ cần kiểm thử khứ hồi trên Java QA.

## G58

**Chẩn đoán xác định và cập nhật đầu bệnh án** · [F58](api-mapping.md#f58) · B V U · B · B6 A0 · Cao · PARTIALLY_SUPPORTED

[A69](api-capability-matrix.md#a69) → [A76](api-capability-matrix.md#a76) → [A79](api-capability-matrix.md#a79)

Schema DTO `A76` (CAP) và `A79` (MAN: `CSU`, `CIndU`, phân nhóm, thể cảm ứng) đã xác minh trong `backend/` và Excel (STT 61–62). Phần còn thiếu: bảng chẩn đoán tái khám nhiều dòng (`KT9`).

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

**Đọc lại các phiên đỏ** · [F63](api-mapping.md#f63) · U P0 · N+B · Lịch sử đỏ · Cao · SUPPORTED

[A55](api-capability-matrix.md#a55)

Đã xác minh trên `RedFlagScreeningController` và Excel STT 150: `@PreAuthorize("hasAnyRole('PATIENT','DOCTOR','ADMIN')")`, bệnh nhân tự lọc theo `patient_id` của mình và trả 403 nếu yêu cầu `patient_id` người khác. Chỉ cần sửa mô tả mâu thuẫn trong `API_SPECIFICATION.md`.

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
- KT11 · N+B · F08/14/21/24–26/29/35/40–52/55/57 · Cao. Đồng bộ mã nguồn backend `anhhoangtrung05/DrMayDayBackend` nhánh `main` (`69d5562`, ngày 21/12/2026) và đối chiếu [API Design - IT4788 - IT1 CT3.xlsx](../API%20Design%20-%20IT4788%20-%20IT1%20CT3.xlsx): `backend/API_SPECIFICATION.md` có **137 mục** (A01–137, gồm 3 API AAS7 A135–137), nhưng mã nguồn Java vẫn còn **32 endpoint mới** chưa cập nhật vào `API_SPECIFICATION.md` (tổng 169 endpoint + 1 alias = 170 dòng trong workbook: biểu mẫu động `/api/v1/templates`, `/api/v1/medical_records` với `template_id` tùy chọn từ `3a940fb`, `/api/v1/answer-images`; danh bạ bác sĩ `/api/v1/doctor/patients/*`; thông báo & FCM `/api/v1/notifications*` kèm sự kiện lâm sàng & lịch nhắc 07:00 từ `50007e6`; đánh giá hoạt động `/api/v1/activity-assessments`; PROMS `/api/v1/proms`; ảnh đại diện `/api/v1/profile/avatar` và `/api/v1/files/avatars/{file_name}`; báo cáo trước tái khám B.9 `/api/v1/exams/{exam_id}/pre-visit-report`). Ngoài ra có các thay đổi chưa vào `API_SPECIFICATION.md` trên A01–137: `A71` mở thêm quyền `PATIENT` tự xem hồ sơ (`4cd2c9c`), `A92` sửa kiểm tra chủ sở hữu theo `person_id` (`bf14389`), `A94` bắt buộc `exam_id` (`4a211f6`) và `A95` khôi phục lọc `exam_id` (`2a7111e`), cùng các trường `his_code` (placeholder), `avatar_url`, `template_id`, `exam.status` và Flyway `V1`–`V7`. Giữ nguyên phạm vi F01–39; lưu ý client F35 (`A94`) cần gửi `exam_id` để khớp ràng buộc backend mới.
