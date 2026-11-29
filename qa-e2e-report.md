# Báo cáo QA E2E DrMayDay

Ngày 28/11/2026 · Pixel_8 · Android API 36 · `emulator-5554` · `com.drmayday.mobile`.

| Tính năng | Pass | Fail | Blocked | Có yêu cầu thiếu | Chờ chạy |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 24 | 24 | 0 | 0 | 23 | 0 |

Cột thiếu tính năng gồm khoảng trống UI, API, tích hợp hoặc luồng phụ thuộc đã xác định qua đối chiếu. Có 24 flow đã được gọi thực tế bằng Maestro 2.13.0 trên Pixel_8. Kết quả tính theo lượt chạy cuối của từng flow. PASS chỉ xác nhận ca cụ thể được liệt kê. Các tổ hợp vai trò, kịch bản mạng và edge case còn lại trong §7 của spec chưa được chạy đầy đủ. Nghiệm thu thiết bị thật, API remote, SMS, HIS, push và media thật còn thiếu môi trường tương ứng.

| ID | Tính năng | Maestro | Có yêu cầu thiếu |
| --- | --- | --- | --- |
| F01 | [auth-login](#f01--auth-login) | PASS | — |
| F02 | [account-recovery](#f02--account-recovery) | PASS | Có |
| F03 | [profile](#f03--profile) | PASS | Có |
| F04 | [patient-triage](#f04--patient-triage) | PASS | Có |
| F05 | [patient-intake](#f05--patient-intake) | PASS | Có |
| F06 | [patient-directory](#f06--patient-directory) | PASS | Có |
| F07 | [medical-records](#f07--medical-records) | PASS | Có |
| F08 | [encounters-follow-up](#f08--encounters-follow-up) | PASS | Có |
| F09 | [clinical-history](#f09--clinical-history) | PASS | Có |
| F10 | [vital-signs](#f10--vital-signs) | PASS | Có |
| F11 | [exam-findings](#f11--exam-findings) | PASS | Có |
| F12 | [diagnoses](#f12--diagnoses) | PASS | Có |
| F13 | [lesion-details](#f13--lesion-details) | PASS | Có |
| F14 | [provocation-tests](#f14--provocation-tests) | PASS | Có |
| F15 | [daily-scores](#f15--daily-scores) | PASS | Có |
| F16 | [activity-proms](#f16--activity-proms) | PASS | Có |
| F17 | [labs](#f17--labs) | PASS | Có |
| F18 | [prescriptions](#f18--prescriptions) | PASS | Có |
| F19 | [attachments](#f19--attachments) | PASS | Có |
| F20 | [lesion-tracking](#f20--lesion-tracking) | PASS | Có |
| F21 | [push-notifications](#f21--push-notifications) | PASS | Có |
| F22 | [dynamic-forms](#f22--dynamic-forms) | PASS | Có |
| F23 | [topology](#f23--topology) | PASS | Có |
| F24 | [admin-users-rbac](#f24--admin-users-rbac) | PASS | Có |

Typecheck và 311 test tự động hiện có của mobile đều đạt. Trạng thái FAIL là kết quả flow QA; lỗi selector hoặc bước điều khiển chưa xác minh lỗi sản phẩm. APK dùng fixture mock, nên các luồng remote và tích hợp thật vẫn chưa nghiệm thu.

Nguồn chung gồm [overview](spec/00-overview.md), [hợp đồng API](spec/01-api-gap-and-mock-strategy.md), [yêu cầu dùng chung](spec/02-cross-cutting-concerns.md), [tiêu chí](docs/tieuchi.txt), sheet ĐẶC TẢ API trong [workbook](<docs/API Design - IT4788.xlsx>) và các tài liệu nghiệp vụ nêu theo từng mục. Các lỗi từ code có điều kiện tái hiện để kiểm tra remote.

## F01 · auth-login

[Spec](spec/features/auth-login.spec.md) §2–7 · TC3–5, XLSX 6–7, 2.pdf · [mobile/src/auth](mobile/src/auth) · [Flow](.maestro/auth-login.yaml).

### Pass

<!-- F01:PASS --> Từ cold start, form chặn số điện thoại/mật khẩu rỗng và số sai định dạng. Đăng nhập fixture bệnh nhân, bật chế độ máy bay, đăng xuất, dừng và mở lại. App về đăng nhập và không hiện Đăng xuất.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F01:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F01.log). Running on Pixel_8 /  > Flow F01 � Auth login and offline logout / Launch app "com.drmayday.mobile" with clear state... COMPLETED / Launch app "com.drmayday.mobile" with clear state... COMPLETED / Launch app "com.drmayday.mobile"... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- Email login là đề xuất ở §4. Tài liệu 2.pdf tr. 8–15 và XLSX 6–7 yêu cầu điện thoại và logout, đều có trong `AuthController`. §3 ghi thông báo gộp, UI dùng phản hồi riêng tại từng trường.
- Các mục §4 tương ứng gồm POST `/api/v1/auth/email-login`.

## F02 · account-recovery

[Spec](spec/features/account-recovery.spec.md) §2–7 · 2.pdf tr. 5–7, 16–21, XLSX 8–10 · [mobile/src/recovery](mobile/src/recovery) · [Flow](.maestro/account-recovery.yaml).

### Pass

<!-- F02:PASS --> Yêu cầu SMS QA và đặt lại mật khẩu bằng OTP có số 0 đầu.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F02:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F02.log). Running on Pixel_8 /  > Flow F02 � account-recovery / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Đăng ký tự phục vụ từ 2.pdf tr. 5–7 chỉ xuất hiện với `RECOVERY_QA=1` và Auth mock. `AuthController` chỉ khai báo login/logout/forgot/reset/change, thiếu signup. SMS thật cần kiểm tra cấu hình nhà cung cấp.
- Các mục §4 tương ứng gồm POST `/api/v1/auth/signup`.

## F03 · profile

[Spec](spec/features/profile.spec.md) §2–7 · A0–A1, XLSX 12–17 · [mobile/src/profile](mobile/src/profile) · [Flow](.maestro/profile.yaml).

### Pass

<!-- F03:PASS --> Mở hồ sơ QA liên kết HIS, ngắt mạng rồi mở lại APK và xác minh phiên bệnh nhân.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F03:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F03.log). Running on Pixel_8 /  > Flow F03 � profile / Launch app "com.drmayday.mobile" with clear state... COMPLETED / Launch app "com.drmayday.mobile"... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] `ProfileController` có sáu route person/patient/employee. `fields.ts` có mã HIS, BHYT, dân tộc và liên hệ người nhà, nhưng chỉ đọc BHYT remote và HIS link chỉ chạy mock. Bảng biến bác sĩ A1 STT 12 và 17–19 có Nơi làm việc, ngày/giờ khám đầu, thời gian điều trị ngoại trú. Chúng chưa xuất hiện trong danh mục trường F03 và cần đối chiếu trong A. Hành chính của F08.
- Các mục §4 tương ứng gồm GET `/api/v1/patients/{id}/his-profile`.

## F04 · patient-triage

[Spec](spec/features/patient-triage.spec.md) §2–7 · Luồng bước 0–3, mockup tr. 3–6 · [mobile/src/triage](mobile/src/triage) · [Flow](.maestro/patient-triage.yaml).

### Pass

<!-- F04:PASS --> Chọn cờ đỏ khó thở, vào cảnh báo, mở và hủy hộp thoại gọi mô phỏng.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F04:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F04.log). Running on Pixel_8 /  > Flow F04 � patient-triage / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- Backend QA đã có POST `/api/v1/screenings/red-flags` công khai, 23 kiểm tra HTTP/PostgreSQL đạt. [Log](.maestro/evidence/F04-api.json).
- Pixel_8 remote đã hiện cảnh báo khi cold start offline, giữ màn cảnh báo khi hủy hộp thoại gọi, lưu cờ đỏ online và đi tới nhánh B khi thời gian bằng sáu tuần. Nút quay số remote dùng cấu hình. Còn duyệt số chính thức và tiêu chí cảnh báo tự động bước 3. [Lượt đầu](.maestro/evidence/F04-remote.log) · [Lượt tiếp tục](.maestro/evidence/F04-remote-resume.log).

## F05 · patient-intake

[Spec](spec/features/patient-intake.spec.md) §2–7 · Luồng nhánh A/B, BA bệnh nhân A2, §2–3 · [mobile/src/patient-intake](mobile/src/patient-intake) · [Flow](.maestro/patient-intake.yaml).

### Pass

<!-- F05:PASS --> Mở nhánh B từ hồ sơ bệnh nhân và chuyển phần biểu mẫu.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F05:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F05.log). Running on Pixel_8 /  > Flow F05 � patient-intake / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Cả A.1–A.9/B.1–B.8 và thao tác tạo/chuyển câu trả lời chỉ chạy qua `PatientIntakeRepository` với `MockPatientIntakeSource`. Thiếu API tạo hồ sơ tự khai và đọc/lưu answers. Ảnh thực tế còn phụ thuộc F19.
- Các mục §4 tương ứng gồm POST `/api/v1/me/medical-records`, GET `/api/v1/medical-records/{id}/answers`, PUT `/api/v1/medical-records/{id}/answers`.

## F06 · patient-directory

[Spec](spec/features/patient-directory.spec.md) §2–7 · 5.pdf tr. 5–11 · [mobile/src/patient-directory](mobile/src/patient-directory) · [Flow](.maestro/patient-directory.yaml).

### Pass

<!-- F06:PASS --> Tìm theo số điện thoại fixture trùng người, mở form tạo và kiểm dữ liệu bắt buộc.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F06:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F06.log). Running on Pixel_8 /  > Flow F06 � patient-directory / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- Đã nối GET/POST `/api/v1/doctor/patients` với 26 ca trên backend QA. Pixel_8 remote đã tìm, xác nhận mã người, đọc trang offline và tạo bệnh nhân sau khi kiểm trường bắt buộc. Bàn giao vào màn bệnh án tiếp tục nghiệm thu ở F07. [HTTP](.maestro/evidence/F06-api.json) · [Pixel_8](.maestro/evidence/F06-remote.log).

## F07 · medical-records

[Spec](spec/features/medical-records.spec.md) §2–7 · 5.pdf medrec01–14, XLSX 50–55 · [mobile/src/medical-records](mobile/src/medical-records) · [Flow](.maestro/medical-records.yaml).

### Pass

<!-- F07:PASS --> Mở danh sách, chi tiết và lịch sử hồ sơ với vai trò bác sĩ.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F07:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F07.log). Running on Pixel_8 /  > Flow F07 � medical-records / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] `MedicalRecordController` có CRUD và lịch sử theo bệnh nhân. Bảng hỏi phân loại, phân loại mẫu, summary, nhận ca và chốt riêng còn thiếu. Các nút tương ứng có nhãn QA hoặc chỉ hiện trên mock.
- Các mục §4 tương ứng gồm GET `/api/v1/medical-records/classify-questions`, POST `/api/v1/medical-records/classify`, GET `/api/v1/medical-records/{id}/summary`, POST `/api/v1/medical-records/{id}/accept`, PUT `/api/v1/medical-records/{id}/completion`.

## F08 · encounters-follow-up

[Spec](spec/features/encounters-follow-up.spec.md) §2–7 · BA bác sĩ A2, B1, §8–9, Luồng B.9–10, XLSX 62–65 · [mobile/src/encounters](mobile/src/encounters) · [Flow](.maestro/encounters-follow-up.yaml).

### Pass

<!-- F08:PASS --> Mở danh sách phiên, vào màn bốn tab, chuyển C. Tái khám và thấy trường dặn dò.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F08:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F08.log). Running on Pixel_8 /  > Flow F08 � encounters-follow-up / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Các thao tác list/create/detail/update `exams` và đọc/ghi B.9–B.10 dùng `MockEncountersSource` với `ENCOUNTERS_QA`. Thiếu lộ trình remote cả hai vai trò. Các trường MOI/BAMAN_SL cần chốt nội dung từ tài liệu nghiệp vụ.
- Các mục §4 tương ứng gồm `MEDICAL_RECORDS_CREATE_EXAM`, `MEDICAL_RECORDS_GET_LIST_EXAMS`, `MEDICAL_RECORDS_GET_EXAM_DETAILS`, `MEDICAL_RECORDS_UPDATE_EXAM`, GET `/api/v1/exams/{id}/patient-follow-up`, PUT `/api/v1/exams/{id}/patient-follow-up`.

## F09 · clinical-history

[Spec](spec/features/clinical-history.spec.md) §2–7 · BA bác sĩ §3.1–3.4, XLSX 58–61 · [mobile/src/clinical-history](mobile/src/clinical-history) · [Flow](.maestro/clinical-history.yaml).

### Pass

<!-- F09:PASS --> Tải bệnh sử của hồ sơ và mở phần đợt trước.

### Bug phát hiện được

**Ứng viên lỗi từ code.** BA bác sĩ §3, spec §3/§7. Bác sĩ đổi tiền sử gia đình `Có` (có ghi rõ) sang `Không`, rồi tải lại hồ sơ. Mong đợi trường ghi rõ cũ mất. Adapter và `MedicalRecordServiceImpl` cần đồng nhất xử lý xóa giá trị cũ. Chưa xác minh remote.

<!-- F09:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F09.log). Running on Pixel_8 /  > Flow F09 � clinical-history / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] `MedicalRecordController` có đọc và ghi bệnh sử chung/self-history. Dị ứng, các đợt trước (gồm STT 113 điều trị trước), nhiễm trùng và dữ liệu liên quan chưa có ba route upsert theo XLSX 59–61. Kiểm xem ghi chú tiền sử gia đình cũ có được xóa khi chuyển Có sang Không.
- Các mục §4 tương ứng gồm `MEDICAL_RECORDS_UPSERT_ALLERGY_CONTEXT`, `MEDICAL_RECORDS_UPSERT_PREVIOUS_EPISODES`, `MEDICAL_RECORDS_UPSERT_INFECTION_STATUS`.

## F10 · vital-signs

[Spec](spec/features/vital-signs.spec.md) §2–7 · BA bác sĩ §4, XLSX 68–69 · [mobile/src/vital-signs](mobile/src/vital-signs) · [Flow](.maestro/vital-signs.yaml).

### Pass

<!-- F10:PASS --> Mở sinh hiệu, nhập SpO₂ 101%, bấm Lưu và thấy lỗi ngoài khoảng 0–100%.

### Bug phát hiện được

**Lỗi hợp đồng vai trò từ code.** Spec §2/§7 và XLSX 68–69. Bác sĩ đọc và ghi sinh hiệu, bệnh nhân đọc phiên của mình. `VitalSignsController.java:25,34` yêu cầu `DOCTOR/PATIENT`; `UserPrincipal.java` tạo authority từ role lưu trong tài khoản (`BAC_SI/BENH_NHAN`). Dự kiến 403 cho phiên role seed. Chưa thu log HTTP remote.

<!-- F10:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F10.log). Running on Pixel_8 /  > Flow F10 � vital-signs / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Có `GET/POST /vital-signs`. Quan hệ phiên khám và nhiệt độ/sốt theo F08 vẫn phụ thuộc API exams. Kiểm quyền backend theo ghi chú bên dưới.

## F11 · exam-findings

[Spec](spec/features/exam-findings.spec.md) §2–7 · BA bác sĩ §2.1–2.3, XLSX 66–67 · [mobile/src/exam-findings](mobile/src/exam-findings) · [Flow](.maestro/exam-findings.yaml).

### Pass

<!-- F11:PASS --> Mở phiên MAN, bật phù mạch và kiểm trường bắt buộc cho vị trí khác.

### Bug phát hiện được

**Lỗi hợp đồng vai trò từ code.** BA bác sĩ §2 và spec §7. Bác sĩ mở phiên CAP/MAN được phân công và lưu. `ExamFindingsController.java:26,34` yêu cầu `DOCTOR`, trong khi role seed là `BAC_SI` qua `UserPrincipal.java`. Dự kiến 403. Chưa thu log HTTP remote.

<!-- F11:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F11.log). Running on Pixel_8 /  > Flow F11 � exam-findings / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Có PUT khám cấp/mạn. API `GET /exams/{id}` dùng để khôi phục dữ liệu/loại phiên còn thiếu; ảnh thật theo F19. Kiểm quyền backend theo ghi chú bên dưới.

## F12 · diagnoses

[Spec](spec/features/diagnoses.spec.md) §2–7 · BA bác sĩ A0, §6, XLSX 56–57 · [mobile/src/diagnoses](mobile/src/diagnoses) · [Flow](.maestro/diagnoses.yaml).

### Pass

<!-- F12:PASS --> Mở chẩn đoán MAN, chọn CIndU và bật nhóm cảm ứng khác để thấy trường mô tả bắt buộc.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F12:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F12.log). Running on Pixel_8 /  > Flow F12 � diagnoses / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Có upsert chẩn đoán cấp/mạn và đọc bệnh án. Thiếu CDSS theo phiên; STT 160 "Mày đay do nóng" vào ô "cảm ứng khác" ở UI, thiếu trường boolean riêng trong DTO thực.
- Các mục §4 tương ứng gồm GET `/api/v1/exams/{id}/decision-support`.

## F13 · lesion-details

[Spec](spec/features/lesion-details.spec.md) §2–7 · BA bác sĩ §2, XLSX 70–73, 138–141 · [mobile/src/lesion-details](mobile/src/lesion-details) · [Flow](.maestro/lesion-details.yaml).

### Pass

<!-- F13:PASS --> Mở phiên CAP #83, thêm dòng và thấy trường vị trí tổn thương bắt buộc.

### Bug phát hiện được

**Lỗi hợp đồng vai trò từ code.** BA bác sĩ §2, XLSX 70–73. Bác sĩ đọc/ghi dòng CAP/MAN và bệnh nhân đọc dữ liệu của mình. `LesionDetailsController.java:26,35,43,53` yêu cầu `DOCTOR/PATIENT` thay cho role seed `BAC_SI/BENH_NHAN`. Dự kiến 403. Chưa thu log HTTP remote.

<!-- F13:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F13.log). Running on Pixel_8 /  > Flow F13 � lesion-details / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Có CRUD chi tiết CAP/MAN. Thiếu CRUD danh mục đặc điểm sẩn phù và ghi chú MAN trong lưu trữ `WhealLesionDetail`. Kiểm quyền backend theo ghi chú bên dưới.
- Các mục §4 tương ứng gồm `WHEAL_CREATE`, `WHEAL_LIST`, `WHEAL_UPDATE`, `WHEAL_DELETE`.

## F14 · provocation-tests

[Spec](spec/features/provocation-tests.spec.md) §2–7 · BA bác sĩ §2.4, XLSX tiêu đề 119/125 · [mobile/src/provocation-tests](mobile/src/provocation-tests) · [Flow](.maestro/provocation-tests.yaml).

### Pass

<!-- F14:PASS --> Mở danh mục và kiểm lỗi tạo loại nghiệm pháp trống.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F14:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F14.log). Running on Pixel_8 /  > Flow F14 � provocation-tests / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Danh mục, chuẩn bị, phiên, chỉ số và kết quả nghiệm pháp chỉ có mock với `PROVOCATION_TESTS_QA`. Cần nối API thật và ngữ cảnh phiên MAN, cùng hợp đồng đơn vị/ngưỡng XLSX.
- Các mục §4 tương ứng gồm POST `/api/v1/provocation-test-types`, GET `/api/v1/provocation-test-types`, GET `/api/v1/provocation-test-types/{id}`, PUT `/api/v1/provocation-test-types/{id}`, DELETE `/api/v1/provocation-test-types/{id}`, POST `/api/v1/provocation-tests`, GET `/api/v1/provocation-tests`, GET `/api/v1/provocation-tests/{id}`, PUT `/api/v1/provocation-tests/{id}`, DELETE `/api/v1/provocation-tests/{id}`.

## F15 · daily-scores

[Spec](spec/features/daily-scores.spec.md) §2–7 · Luồng phụ lục A/B, 6.pdf, XLSX 75–83 · [mobile/src/daily-scores](mobile/src/daily-scores) · [Flow](.maestro/daily-scores.yaml).

### Pass

<!-- F15:PASS --> Tạo chu kỳ QA và mở biểu mẫu ghi UAS hôm nay.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F15:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F15.log). Running on Pixel_8 /  > Flow F15 � daily-scores / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Điều kiện/chu kỳ, lịch sử UAS và ghi/đọc AAS dùng `MockDailyScoresSource` và cờ QA. Thiếu các route XLSX 75–83; màn lịch sử AAS còn ghi dữ liệu mẫu QA.
- Các mục §4 tương ứng gồm `USA7_SCORE_GET_USA7SCORES_ELIGIBILITY`, `USA7_SCORE_CREATE_USA7SCORES`, `USA7_SCORE_GET_USA7SCORES_PATIENT`, `USA7_SCORE_CREATE_USA7_CYCLE`, `USA7_SCORE_GET_LIST_USA7_CYCLES`, `USA7_SCORE_GET_USA7_CYCLE_DETAIL`, `USA7_SCORE_UPDATE_USA7_CYCLE_STATUS`, `USA7_SCORE_CREATE_AAS_SCORE`, `USA7_SCORE_UPDATE_AAS_SCORE`.

## F16 · activity-proms

[Spec](spec/features/activity-proms.spec.md) §2–7 · BA bác sĩ §2.2–2.5, XLSX 84–87 · [mobile/src/activity-proms](mobile/src/activity-proms) · [Flow](.maestro/activity-proms.yaml).

### Pass

<!-- F16:PASS --> Mở PROMs theo phiên fixture, xem nhật ký và điểm đã xác nhận.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

**Sai lệch UI tái hiện trên mock.** Spec F16 §2 và §6 giới hạn truy cập theo phiên MAN có chứng thực. Bác sĩ mở hồ sơ #61, phiên #82, Tab B và bấm Hoạt động bệnh và PROMs. UI vẫn hiển thị nút dẫn vào màn bị từ chối quyền. Cây UI ghi Hồ sơ #61 · Phiên #82 và Bạn không có quyền truy cập phiên khám này. Luồng fixture hợp lệ dùng hồ sơ #63 và phiên #901.

<!-- F16:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F16.log). Running on Pixel_8 /  > Flow F16 � activity-proms / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Tổng hợp đủ/thiếu ngày, UCT/AECT, DLQI/CU-Q2oL và lưu theo phiên chỉ có `MockActivitySource`. Thiếu endpoint hoạt động/PROMs XLSX 84–87 và F08/F15 thật.
- Các mục §4 tương ứng gồm `USA7_SCORE_UPSERT_ACTIVITY_ASSESSMENT`, `USA7_SCORE_GET_ACTIVITY_ASSESSMENT`, `USA7_SCORE_UPSERT_PROMS`, `USA7_SCORE_GET_PROMS`.

## F17 · labs

[Spec](spec/features/labs.spec.md) §2–7 · 7.pdf lab01–02, BA bác sĩ §5, XLSX 94–95 · [mobile/src/labs](mobile/src/labs) · [Flow](.maestro/labs.yaml).

### Pass

<!-- F17:PASS --> Bác sĩ mở xét nghiệm từ Tab B và hiện được thao tác thêm dòng chỉ định và gửi QA.

### Bug phát hiện được

**Lỗi tra cứu chủ hồ sơ từ code.** BA bác sĩ §5, `7.pdf` lab02 và spec §6. Với fixture có ID tài khoản và ID người khác nhau, bệnh nhân mở kết quả đúng hồ sơ của mình. Mong đợi hiển thị dữ liệu đã công bố. `LabResultServiceImpl.java:253` so ID chủ hồ sơ với ID tài khoản hiện tại. Chưa thu log HTTP remote.

<!-- F17:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F17.log). Running on Pixel_8 /  > Flow F17 � labs / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] `LabResultController` có PUT/GET kết quả. Thiếu `POST /lab-requests` từ 7.pdf lab01 và ngữ cảnh phiên từ F08; "Gửi chỉ định · QA" dùng mock. Cần nguồn HIS xác thực cho các giá trị chỉ đọc.
- Các mục §4 tương ứng gồm POST `/api/v1/lab-requests`.

## F18 · prescriptions

[Spec](spec/features/prescriptions.spec.md) §2–7 · BA bác sĩ §7, 7.pdf rx01, XLSX 89–93, 132–136 · [mobile/src/prescriptions](mobile/src/prescriptions) · [Flow](.maestro/prescriptions.yaml).

### Pass

<!-- F18:PASS --> Bác sĩ mở màn đơn thuốc từ Tab B, vào Kê đơn mới và thực hiện thao tác gửi form.

### Bug phát hiện được

**Lỗi tra cứu chủ hồ sơ từ code.** `7.pdf` rx01, spec §6. Với fixture ID tài khoản và ID người khác nhau, bệnh nhân mở đơn của mình. Mong đợi hiển thị đơn. `PrescriptionServiceImpl.java:258` dùng ID tài khoản để so với `patientId` của hồ sơ. Chưa thu log HTTP remote.

<!-- F18:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F18.log). Running on Pixel_8 /  > Flow F18 � prescriptions / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] `PrescriptionController` có 5 thao tác đơn thuốc/ngừng thuốc. Thiếu nhóm API danh mục `/medicines` nên không có danh mục thực để chọn và quản lý thuốc theo XLSX 132–136.
- Các mục §4 tương ứng gồm `MED_CREATE`, `MED_LIST`, `MED_GET`, `MED_UPDATE`, `MED_DELETE`.

## F19 · attachments

[Spec](spec/features/attachments.spec.md) §2–7 · 8.pdf img01–05, ansimg01/03/04, XLSX 97–99 · [mobile/src/attachments](mobile/src/attachments) · [Flow](.maestro/attachments.yaml).

### Pass

<!-- F19:PASS --> Kiểm giới hạn lô 11 ảnh, chọn fixture ba ảnh và tải lên kho QA.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F19:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F19.log). Running on Pixel_8 /  > Flow F19 � attachments / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- **Lệch giữa tài liệu gốc.** 8.pdf tr. 6 mô tả tải một tệp qua `POST /api/v1/image-attachments/upload`. Workbook dòng 97 và spec F19 §4 dùng `POST /api/v1/attachments` cho kho ảnh, với quy trình tải lô ở UI. Cần xác nhận hợp đồng khi nối MinIO.
- [MISSING] Chỉ có `MockAttachmentsSource`; thiếu các API kho ảnh/gắn ảnh từ 8.pdf. `package.json` không khai báo `expo-image-picker`, `app.json` thiếu cấu hình quyền ảnh, screen đưa ra ảnh fixture và tùy chọn "Thử 11 ảnh". Không thể nghiệm thu camera/thư viện/MinIO thật.
- Các mục §4 tương ứng gồm `MEDIA_CREATE_ATTACHMENT`, `MEDIA_GET_ATTACHMENTS`, `MEDIA_DELETE_ATTACHMENT`, POST `/api/v1/answer-images`, GET `/api/v1/answer-images/{answer_id}`, DELETE `/api/v1/answer-images/{id}`.

## F20 · lesion-tracking

[Spec](spec/features/lesion-tracking.spec.md) §2–7 · 9.pdf, 1.pdf tr. 12, 16, XLSX 101–113 · [mobile/src/lesion-tracking](mobile/src/lesion-tracking) · [Flow](.maestro/lesion-tracking.yaml).

### Pass

<!-- F20:PASS --> Vào nhật ký đợt tổn thương và thực hiện thao tác Tạo đợt tổn thương trong fixture.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F20:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F20.log). Running on Pixel_8 /  > Flow F20 � lesion-tracking / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Đợt/vị trí/ảnh ba mốc và trạng thái phân tích AI dùng mock; không thấy controller cho 14 thao tác ở §4. Thiếu luồng hồ sơ remote, lưu và tra cứu kết quả AI thật.
- Các mục §4 tương ứng gồm `LESION_CREATE_LESION_EPISODE`, `LESION_GET_MY_LESION_EPISODES`, `LESION_GET_LESION_EPISODE`, `LESION_EDIT_LESION_EPISODE`, `LESION_DELETE_LESION_EPISODE`, `LESION_CREATE_LESION_LOCATION`, `LESION_GET_LESION_LOCATIONS`, `LESION_EDIT_LESION_LOCATION`, `LESION_DELETE_LESION_LOCATION`, `LESION_CREATE_LESION_PHOTO`, `LESION_GET_LESION_PHOTOS`, `LESION_EDIT_LESION_PHOTO`, `LESION_DELETE_LESION_PHOTO`, GET `/api/v1/lesion-photos/{id}/analysis`.

## F21 · push-notifications

[Spec](spec/features/push-notifications.spec.md) §2–7 · TC7, 10.pdf, XLSX 115–118 · [mobile/src/notifications](mobile/src/notifications) · [Flow](.maestro/push-notifications.yaml).

### Pass

<!-- F21:PASS --> Mở hộp thư QA và bấm mở một tin.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F21:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F21.log). Running on Pixel_8 /  > Flow F21 � push-notifications / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] `MockNotificationSource` và quyền/token giả lập. Thiếu token thiết bị, nhận FCM/APNs foreground/background/cold start, thông báo từ máy chủ, đọc/xóa và gỡ binding thật; TC7 vẫn BLOCKED.
- Các mục §4 tương ứng gồm `NOTIFICATIONS_SET_DEVTOKEN`, `NOTIFICATIONS_GET_NOTIFICATION`, `NOTIFICATION_SET_READ_NOTIFICATION`, `NOTIFICATION_DELETE_NOTIFICATION`, GET `/api/v1/notifications/preferences`, PUT `/api/v1/notifications/preferences`, DELETE `/api/v1/notifications/installations/{id}`.

## F22 · dynamic-forms

[Spec](spec/features/dynamic-forms.spec.md) §2–7 · 11.pdf, 5.pdf medrec08/10 · [mobile/src/dynamic-forms](mobile/src/dynamic-forms) · [Flow](.maestro/dynamic-forms.yaml).

### Pass

<!-- F22:PASS --> Mở mẫu QA, vào phần điền và thực hiện thao tác lưu câu trả lời.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F22:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F22.log). Running on Pixel_8 /  > Flow F22 � dynamic-forms / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] `MockDynamicFormsSource` cung cấp mẫu/nháp/lịch sử QA; thiếu 13 API template/section/question/answer. Tác vụ thiết kế sản xuất thuộc Web Admin theo 1.pdf tr. 14–15. Mobile cần tiêu thụ template đã phát hành.
- Các mục §4 tương ứng gồm GET `/api/v1/medical-records/{id}/answers`, PUT `/api/v1/medical-records/{id}/answers`, POST `/api/v1/templates`, GET `/api/v1/templates/all`, GET `/api/v1/templates/{id}`, PUT `/api/v1/templates/{id}`, DELETE `/api/v1/templates/{id}`, POST `/api/v1/templates/{template_id}/sections`, PUT `/api/v1/templates/sections/{id}`, DELETE `/api/v1/templates/sections/{id}`, POST `/api/v1/templates/sections/{section_id}/questions`, PUT `/api/v1/templates/questions/{id}`, DELETE `/api/v1/templates/questions/{id}`.

## F23 · topology

[Spec](spec/features/topology.spec.md) §2–7 · 4.pdf, XLSX 39–48 · [mobile/src/topology](mobile/src/topology) · [Flow](.maestro/topology.yaml).

### Pass

<!-- F23:PASS --> Chọn chi nhánh, tới danh mục khoa và kiểm trạng thái ngoài tuyến.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F23:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F23.log). Running on Pixel_8 /  > Flow F23 � topology / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- [MISSING] Có `BranchController` và `RoomController`. Không có controller khoa `/departments` theo 4.pdf và XLSX. Chọn đủ chuỗi chi nhánh → khoa → phòng ở remote chưa tương đương mock.
- Các mục §4 tương ứng gồm POST `/api/v1/departments`, GET `/api/v1/departments`, GET `/api/v1/departments/{id}`, PUT `/api/v1/departments/{id}`, DELETE `/api/v1/departments/{id}`.

## F24 · admin-users-rbac

[Spec](spec/features/admin-users-rbac.spec.md) §2–7 · 3.pdf, XLSX 19–37 · [mobile/src/admin-rbac](mobile/src/admin-rbac) · [Flow](.maestro/admin-users-rbac.yaml).

### Pass

<!-- F24:PASS --> Mở danh sách người dùng, xem chi tiết tài khoản và vào tab phân quyền.

### Bug phát hiện được

Chưa có lỗi tái hiện trên thiết bị.

<!-- F24:RUN --> **PASS** · exit 0 · [log](.maestro/evidence/F24.log). Running on Pixel_8 /  > Flow F24 � admin-users-rbac / Launch app "com.drmayday.mobile" with clear state... COMPLETED

### Tính năng còn thiếu / lệch so với docs & spec

- Sáu API thiếu trong lượt mock đã có trên backend QA. 37 ca HTTP bao phủ xóa tài khoản, phân công, tạo và đọc vai trò/quyền, thay tập quyền và từ chối thao tác quản trị của bệnh nhân. [Kết quả HTTP](.maestro/evidence/F24-api.json).
- Pixel_8 với APK remote đã tạo người, tài khoản và hồ sơ nhân viên. Lượt chạy cuối xác nhận phân công theo khoa/phòng và tạo vai trò. Các tổ hợp mạng, quyền và thiết bị thật còn chờ nghiệm thu. [Bảng tiến độ](drmayday-feature-progress.md) · [Log Pixel_8](.maestro/evidence/F24-remote-assignment.log).
