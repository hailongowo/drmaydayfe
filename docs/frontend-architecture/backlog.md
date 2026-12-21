# Backlog tính năng chưa thể hoàn thành · DrMayDay Mobile

Cập nhật ngày 21/12/2026 (sau khi đồng bộ `backend/` lên `anhhoangtrung05/DrMayDayBackend` `main` @ `69d5562` và triển khai các lát cắt đã sẵn sàng trong `mobile/`).

## 1. Đã triển khai trong đợt này (không còn trong backlog)

- **A94 / A95 (`exam_id`)**: Cập nhật `POST /api/v1/prescriptions` bắt buộc chọn `exam_id` (lấy danh sách lượt của hồ sơ qua `A70`) và giải mã `exam_id` trên `PrescriptionItem` (gỡ chặn P623 / G29).
- **F46 (phần B.9)**: Tự đánh giá tuân thủ & đáp ứng trước tái khám (`PreVisitReportScreen` qua `GET/PUT /api/v1/exams/{exam_id}/pre-visit-report`, tôn trọng cờ `locked`, hỗ trợ bệnh nhân gửi/sửa và bác sĩ xem).
- **F49 (phần hộp thư & nhắc cục bộ)**: Hộp thư thông báo in-app (`NotificationsScreen` qua `GET/PUT/DELETE /api/v1/notifications`) kết hợp nhắc cục bộ trên thiết bị (`expo-notifications` cho UAS7/AAS7 và lịch hẹn tái khám).
- **F40–F43 (luồng tự khai bệnh nhân)**: `IntakeFlowScreen` — Bước 2 phân nhánh `< 6 tuần` / `≥ 6 tuần`, Bước 3 sàng lọc 4 nhóm dị nguyên + cảnh báo nguy cơ sơ bộ + nút tìm cơ sở y tế gần nhất (`expo-location` + bản đồ), Nhánh A tải động mẫu `CAP_TU_KHAI` (`GET /api/v1/templates/CAP_TU_KHAI`) và tự lưu từng phần (`POST /api/v1/medical_records`, `PUT /api/v1/medical_records/{id}/answers`), Nhánh B hiển thị hướng dẫn phân nhóm và khởi tạo hồ sơ `MAN` không cần template.
- **F50–F51 (danh bạ bác sĩ)**: `DoctorPatientSearchScreen` (`GET /api/v1/doctor/patients/search`, `GET /api/v1/doctor/patients/{patient_id}` hiển thị hành chính, BHYT, `his_code`, `current_record`).
- **F48 / F55 / F57 (CLS & thang đo trên lần khám)**: `ClinicalDataScreen` đọc kết quả cận lâm sàng (`A92`), tổng hợp hoạt động bệnh (`GET /api/v1/activity-assessments`), và đọc/ghi điểm PROMs (`GET/PUT /api/v1/proms`).
- **F47 (AAS7)**: Đã có sẵn `mobile/src/features/aas7/*` (`A135–137`).

---

## 2. Backlog chặn bởi Backend (cần phát triển thêm API / DB)

| ID | Hạng mục | Liên quan | Lý do chưa làm được | Điều kiện mở lại |
| --- | --- | --- | --- | --- |
| BL-01 | Nộp bộ 56 câu tự khai mày đay mạn tính (B.1–B.8) | F44, F45 | Backend mới seed mẫu `CAP_TU_KHAI` (`V7`), chưa seed template cho `MAN` | Backend thêm migration seed template `MAN` và xác nhận danh sách câu `BAMAN_SL` |
| BL-02 | Bảng lặp thuốc đã dùng trước khám (`dieu_tri_truoc_do`) & chụp vỏ thuốc | F45, F53, KT7 | Bảng `chitietthuocdieutritruocdo` chưa có FK về `hosobenhan`; chưa có API chụp/OCR vỏ thuốc | Backend bổ sung FK + API CRUD thuốc đã dùng trước khám |
| BL-03 | Ảnh theo dõi theo từng lần tái khám (B.10) | F46 | Bảng ảnh hiện chỉ gắn `record_id`/`episode_id`/`location_id`, chưa có `exam_id` | Backend bổ sung liên kết ảnh với `exam_id` / lịch tái khám |
| BL-04 | Chiều cao & cân nặng trong Bước 1 định danh | Bước 1 DOCX, F14/F15 | Chưa có cột chiều cao/cân nặng trong bảng `nguoi`/`benhnhan` và DTO `A06/A11/A13` | Backend bổ sung cột + DTO |
| BL-05 | Đồng bộ HIS thực tế & quyền bác sĩ sửa hành chính BM-10 | F51, F08 | `his_code` ở `A06` mới là placeholder chưa lưu DB; bác sĩ chỉ đọc được ở `DP02` | Backend kết nối HIS và mở API cập nhật hành chính BM-10 cho bác sĩ |
| BL-06 | Remote Push FCM thực tế & gỡ `fcm_token` khi đăng xuất | F49, T7 | Backend mới ghi hộp thư `thongbao`, chưa gửi FCM push và chưa có API xóa token khi logout; Android Expo Go không hỗ trợ remote push | Backend bật gửi FCM + API gỡ token khi logout; chuyển sang Development/Production Build |
| BL-07 | Lọc danh sách bệnh nhân "Khám mới" vs "Tái khám" & tự phân loại 6 tuần ở server | F50 | `GET /api/v1/doctor/patients/search` chưa có filter `visit_type`; `A61` nhận `loai_benh_an` thủ công | Backend bổ sung filter & logic phân loại |
| BL-08 | Lưu nháp đa bước & đồ thị hoàn tất toàn bệnh án | F52 | Mới có `draft/completed` trên phiên khám (`V5`), chưa có kiểm tra hoàn tất toàn bệnh án | Backend chuẩn hóa state machine cho `hosobenhan` |
| BL-09 | Điều trị theo bậc & bảng chẩn đoán tái khám nhiều dòng | KT8, KT9, F58 | Chưa có mô hình phân tầng điều trị và bảng chẩn đoán tái khám nhiều dòng | Backend bổ sung schema & API |
| BL-10 | Quản lý lịch hẹn, trạng thái đến khám & phân loại ảnh AI | F59, F60, F61 | Chưa có tài nguyên lịch đặt/check-in, BS chưa có quyền sửa/xóa ảnh BN (`A105/108`), chưa có dịch vụ AI | Backend & AI service bổ sung API |
| BL-11 | Đồng bộ `backend/API_SPECIFICATION.md` cho đủ 170 API & cụ thể hóa `A66` | KT11, F62 | `API_SPECIFICATION.md` mới có 137/170 API; `A66` trả wildcard `BaseResponse<?>` | Backend cập nhật `API_SPECIFICATION.md` và kiểu trả về `A66` |

---

## 3. Backlog chờ phê duyệt Chuyên môn (Bác sĩ / BA)

| ID | Hạng mục | Liên quan | Nội dung cần chốt |
| --- | --- | --- | --- |
| BA-01 | Bộ câu hỏi từng mục tiếng Việt cho UCT, AECT, DLQI, CU-Q2oL | F48 | Cung cấp nguyên văn từng câu hỏi & công thức tính để BN tự điền trên app (hiện mới có điểm tổng BS nhập) |
| BA-02 | Xác nhận các câu `BAMAN_SL` (B.4–B.8) trong BA mạn | F44, F45 | Bác sĩ xác nhận nguồn nhập liệu của bệnh nhân trước khi khóa template `MAN` |
| BA-03 | Ngưỡng cảnh báo "nên nhập viện" (Bước 3) & lời khuyên "theo dõi tại nhà" (Nhánh A) | F41, F42 | Duyệt tiêu chí lâm sàng chính xác và câu chữ hiển thị cho bệnh nhân |
| BA-04 | Bản dịch tiếng Việt chính thức của AAS7 (Phụ lục B) | F47 | Đối chiếu câu chữ 6 câu hỏi AAS7 trước khi phát hành chính thức |

---

## 4. Backlog mở rộng UI Bác sĩ & Kiểm thử thực tế (sẵn API, ưu tiên đợt sau)

| ID | Hạng mục | API đã có | Ghi chú |
| --- | --- | --- | --- |
| UI-01 | Form bác sĩ nhập chi tiết khám CAP/MAN, bảng tổn thương lặp, CIndU results, chẩn đoán xác định, tiền sử/dị nguyên/nhiễm trùng/đợt cũ, và ghi CLS (`A93`) | `A58/63/74`, `A76–83`, `A93`, `A121–123`, `CL02` | Schema DTO đã xác minh trong `API Design Excel`; triển khai sau khi chốt UX nhiều tab cho bác sĩ |
| UI-02 | Giao diện ảnh đại diện người dùng | `PUT/DELETE /api/v1/profile/avatar` | Bổ sung vào `PersonScreen` |
| UI-03 | Màn hình xem lại lịch sử báo động đỏ | `A55` (`GET /api/v1/triage/red-alert`) | Đã xác minh phân quyền chủ sở hữu |
| UI-04 | Điền bù UAS7 ngày hôm trước trong `DailyEntryScreen` | `A85` (`date` tùy chọn) | Mở chọn hôm nay / hôm qua trong chu kỳ hiện tại |
| QA-01 | Kiểm thử tích hợp Java QA thật cho P616, P623 (sau fix `69d5562`) và các tính năng mới + QA P72 trên Android thật & iPhone thật | Toàn bộ | Chạy với Docker Compose `69d5562` và kiểm SMS/camera/LAN trên 2 máy thật |
