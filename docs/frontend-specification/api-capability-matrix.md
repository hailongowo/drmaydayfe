# Ma trận khả năng API

[Nguồn và ký hiệu](frontend-specification.md) · [Hợp đồng](../../backend/API_SPECIFICATION.md) · [Swagger UI](http://160.191.46.107:8090/swagger-ui/index.html#/) · [Hành động và phụ thuộc](api-mapping.md) · [Sai khác](gap-analysis.md)

137 mục theo thứ tự nguồn `backend/API_SPECIFICATION.md`. A là số tra cứu nội bộ. Tên thao tác liên kết tới mục nguồn có DTO, service và tình huống kiểm thử. Cột quyền là giới hạn đầu vào của hợp đồng, còn phải kiểm tra tài nguyên. F trong ngoặc là đối chiếu đã hoãn. Dấu — là API không có hành động mobile tương ứng. Đối chiếu bổ sung từ mã nguồn backend `69d5562` (32 endpoint mới, thay đổi trên A71/A92/A94/A95 và đối chiếu với `docs/API Design - IT4788 - IT1 CT3.xlsx` chưa có trong `API_SPECIFICATION.md`) nằm ở [cuối tài liệu](#bổ-sung-từ-mã-nguồn-backend-chưa-có-trong-api_specificationmd-commit-69d5562).

| API | Phương thức và đường dẫn | Quyền theo spec | Chức năng |
| --- | --- | --- | --- |
| [A01](#a01) | `PUT /api/v1/auth/change-password` | isAuthenticated() | F10 |
| [A02](#a02) | `POST /api/v1/auth/forgot-password` | Công khai | F09 |
| [A03](#a03) | `POST /api/v1/auth/login` | Công khai | F06 |
| [A04](#a04) | `POST /api/v1/auth/logout` | Bearer tại service | F11 |
| [A05](#a05) | `POST /api/v1/auth/refresh-token` | Công khai | F07 |
| [A06](#a06) | `POST /api/v1/auth/register` | Công khai | F08 |
| [A07](#a07) | `POST /api/v1/auth/reset-password` | Công khai | F09 |
| [A08](#a08) | `GET /api/v1/profile/employee` | Bearer | F16 |
| [A09](#a09) | `PUT /api/v1/profile/employee` | Bearer | — |
| [A10](#a10) | `GET /api/v1/profile/patient` | Bearer | F15 |
| [A11](#a11) | `PUT /api/v1/profile/patient` | Bearer | F15 |
| [A12](#a12) | `GET /api/v1/profile/person` | Bearer | F14 |
| [A13](#a13) | `PUT /api/v1/profile/person` | Bearer | F14 |
| [A14](#a14) | `PUT /api/v1/admin/users/{user_id}/role` | ADMIN | — |
| [A15](#a15) | `POST /api/v1/admin/patients` | ADMIN | — |
| [A16](#a16) | `POST /api/v1/admin/persons` | ADMIN | — |
| [A17](#a17) | `POST /api/v1/admin/staff` | ADMIN | — |
| [A18](#a18) | `POST /api/v1/admin/users` | ADMIN | — |
| [A19](#a19) | `DELETE /api/v1/admin/users/{user_id}` | ADMIN | — |
| [A20](#a20) | `GET /api/v1/admin/patients/{person_id}` | ADMIN | (F50), (F51) |
| [A21](#a21) | `GET /api/v1/admin/persons/{person_id}` | ADMIN | — |
| [A22](#a22) | `GET /api/v1/admin/staff/{person_id}` | ADMIN | — |
| [A23](#a23) | `GET /api/v1/admin/users/{user_id}` | ADMIN | — |
| [A24](#a24) | `GET /api/v1/admin/patients` | ADMIN | (F50) |
| [A25](#a25) | `GET /api/v1/admin/persons` | ADMIN | — |
| [A26](#a26) | `GET /api/v1/admin/staff` | ADMIN | — |
| [A27](#a27) | `GET /api/v1/admin/users` | ADMIN | — |
| [A28](#a28) | `PUT /api/v1/admin/patients/{person_id}` | ADMIN | — |
| [A29](#a29) | `PUT /api/v1/admin/persons/{person_id}` | ADMIN | — |
| [A30](#a30) | `PUT /api/v1/admin/staff/{person_id}` | ADMIN | — |
| [A31](#a31) | `PUT /api/v1/admin/users/{user_id}` | ADMIN | — |
| [A32](#a32) | `PUT /api/v1/roles/{role_id}/permissions` | hasRole('ADMIN') | — |
| [A33](#a33) | `POST /api/v1/roles` | hasRole('ADMIN') | — |
| [A34](#a34) | `DELETE /api/v1/roles/{role_id}` | hasRole('ADMIN') | — |
| [A35](#a35) | `GET /api/v1/permissions/{permission_id}` | hasRole('ADMIN') | — |
| [A36](#a36) | `GET /api/v1/roles/{role_id}` | hasRole('ADMIN') | — |
| [A37](#a37) | `GET /api/v1/permissions` | hasRole('ADMIN') | — |
| [A38](#a38) | `GET /api/v1/roles` | hasRole('ADMIN') | — |
| [A39](#a39) | `GET /api/v1/roles/{role_id}/permissions` | Bearer | — |
| [A40](#a40) | `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}` | hasRole('ADMIN') | — |
| [A41](#a41) | `PUT /api/v1/permissions/{permission_id}` | hasRole('ADMIN') | — |
| [A42](#a42) | `PUT /api/v1/roles/{role_id}` | hasRole('ADMIN') | — |
| [A43](#a43) | `POST /api/v1/branches` | hasRole('ADMIN') | — |
| [A44](#a44) | `POST /api/v1/branches/{branch_id}/clinics` | hasRole('ADMIN') | — |
| [A45](#a45) | `DELETE /api/v1/branches/{branch_id}` | hasRole('ADMIN') | — |
| [A46](#a46) | `DELETE /api/v1/clinics/{clinic_id}` | hasRole('ADMIN') | — |
| [A47](#a47) | `GET /api/v1/branches/{branch_id}` | Bearer | — |
| [A48](#a48) | `GET /api/v1/clinics/{clinic_id}` | Bearer | — |
| [A49](#a49) | `GET /api/v1/branches` | Bearer | — |
| [A50](#a50) | `GET /api/v1/branches/{branch_id}/clinics` | Bearer | — |
| [A51](#a51) | `PUT /api/v1/branches/{branch_id}` | hasRole('ADMIN') | — |
| [A52](#a52) | `PUT /api/v1/clinics/{clinic_id}` | hasRole('ADMIN') | — |
| [A53](#a53) | `POST /api/v1/triage/red-alert/{session_id}/attach-patient` | hasRole('PATIENT') | F05 |
| [A54](#a54) | `GET /api/v1/triage/red-alert/config` | Công khai | F01 |
| [A55](#a55) | `GET /api/v1/triage/red-alert` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | (F63) |
| [A56](#a56) | `POST /api/v1/triage/red-alert` | Công khai | F03 |
| [A57](#a57) | `PUT /api/v1/triage/red-alert/{session_id}/emergency-call` | Công khai | F04 |
| [A58](#a58) | `POST /api/v1/lesion-details` | hasAnyRole('DOCTOR','ADMIN') | (F44), (F56) |
| [A59](#a59) | `POST /api/v1/vital-signs` | hasAnyRole('DOCTOR','ADMIN') | F27 |
| [A60](#a60) | `POST /api/v1/exams` | hasAnyRole('DOCTOR','ADMIN') | F25, (F59) |
| [A61](#a61) | `POST /api/v1/patients/{patient_id}/medical-records` | hasAnyRole('DOCTOR','ADMIN') | (F40), (F50) |
| [A62](#a62) | `DELETE /api/v1/lesion-details/{id}` | hasAnyRole('DOCTOR','ADMIN') | (F56) |
| [A63](#a63) | `DELETE /api/v1/lesion-details/{record_type}/{lesion_detail_id}` | hasAnyRole('DOCTOR','ADMIN') | (F56) |
| [A64](#a64) | `DELETE /api/v1/medical-records/{id}` | hasAnyRole('ADMIN','DOCTOR') | — |
| [A65](#a65) | `GET /api/v1/exams/{exam_id}` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F24, F26, F38, (F55) |
| [A66](#a66) | `GET /api/v1/exams` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | (F62) |
| [A67](#a67) | `GET /api/v1/lesion-details` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | (F56) |
| [A68](#a68) | `GET /api/v1/vital-signs` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F27 |
| [A69](#a69) | `GET /api/v1/medical-records/{id}` | hasAnyRole('ADMIN','DOCTOR','PATIENT') | (F53), (F58) |
| [A70](#a70) | `GET /api/v1/patients/{patient_id}/medical-records/history` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F21 |
| [A71](#a71) | `GET /api/v1/medical-records` | hasAnyRole('ADMIN','DOCTOR') | F22, F23, F39 |
| [A72](#a72) | `PUT /api/v1/exams/{exam_id}` | hasAnyRole('DOCTOR','ADMIN') | F26, (F59) |
| [A73](#a73) | `PUT /api/v1/lesion-details/{id}` | hasAnyRole('DOCTOR','ADMIN') | (F56) |
| [A74](#a74) | `PUT /api/v1/lesion-details/{record_type}/{lesion_detail_id}` | hasAnyRole('DOCTOR','ADMIN') | (F56) |
| [A75](#a75) | `PUT /api/v1/medical-records/{id}` | hasAnyRole('ADMIN','DOCTOR') | F23, F39, (F45), (F52) |
| [A76](#a76) | `PUT /api/v1/acute-diagnosis` | hasAnyRole('ADMIN','DOCTOR') | (F58) |
| [A77](#a77) | `PUT /api/v1/acute-exam-findings` | hasAnyRole('DOCTOR','ADMIN') | (F42), (F55) |
| [A78](#a78) | `PUT /api/v1/allergy-context` | Bearer | (F41), (F53) |
| [A79](#a79) | `PUT /api/v1/chronic-diagnosis` | hasAnyRole('ADMIN','DOCTOR') | (F58) |
| [A80](#a80) | `PUT /api/v1/chronic-exam-findings` | hasAnyRole('DOCTOR','ADMIN') | (F44), (F48), (F55) |
| [A81](#a81) | `PUT /api/v1/infection-status` | Bearer | (F43), (F53) |
| [A82](#a82) | `PUT /api/v1/previous-episodes` | Bearer | (F45), (F53) |
| [A83](#a83) | `PUT /api/v1/self-history` | hasAnyRole('ADMIN','DOCTOR') | (F43), (F45), (F53) |
| [A84](#a84) | `POST /api/v1/patients/{patient_id}/uas7-cycles` | hasAnyRole('PATIENT','BENH_NHAN','ADMIN') | — |
| [A85](#a85) | `POST /api/v1/uas7-scores` | hasAnyRole('PATIENT','BENH_NHAN') | F19, (F46) |
| [A86](#a86) | `GET /api/v1/uas7-cycles/{id}` | isAuthenticated() | F17, F18, F20 |
| [A87](#a87) | `GET /api/v1/uas7-scores/eligibility` | hasAnyRole('PATIENT','BENH_NHAN') | F17, F19, F20 |
| [A88](#a88) | `GET /api/v1/patients/{patient_id}/uas7-cycles` | isAuthenticated() | F18 |
| [A89](#a89) | `GET /api/v1/uas7-scores/patient/{patient_id}` | isAuthenticated() | — |
| [A90](#a90) | `PUT /api/v1/uas7-cycles/{id}` | hasAnyRole('PATIENT','BENH_NHAN','ADMIN') | — |
| [A91](#a91) | `PUT /api/v1/uas7-scores/{uas7_score_id}` | hasAnyRole('PATIENT','BENH_NHAN','DOCTOR','BAC_SI','ADMIN') | F20 |
| [A92](#a92) | `GET /api/v1/lab-results` | isAuthenticated() | (F57) |
| [A93](#a93) | `PUT /api/v1/lab-results` | hasAnyRole('ADMIN','BAC_SI') | (F57) |
| [A94](#a94) | `POST /api/v1/prescriptions` | hasAnyRole('ADMIN','BAC_SI') | F35 |
| [A95](#a95) | `GET /api/v1/prescriptions` | isAuthenticated() | F29, F34, F36 |
| [A96](#a96) | `GET /api/v1/stop-instructions` | isAuthenticated() | F34, F37 |
| [A97](#a97) | `PUT /api/v1/prescriptions/{prescription_id}` | hasAnyRole('ADMIN','BAC_SI') | F36 |
| [A98](#a98) | `PUT /api/v1/stop-instructions` | hasAnyRole('ADMIN','BAC_SI') | F37 |
| [A99](#a99) | `POST /api/v1/attachments` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F32, (F41), (F60) |
| [A100](#a100) | `DELETE /api/v1/attachments/{attachment_id}` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | (F60) |
| [A101](#a101) | `GET /api/v1/attachments` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F30 |
| [A102](#a102) | `GET /api/v1/files/attachments/{file_name}` | URL ký | F30 |
| [A103](#a103) | `POST /api/v1/lesion-episodes` | hasAnyRole('PATIENT') | F31 |
| [A104](#a104) | `POST /api/v1/lesion-locations` | hasAnyRole('PATIENT') | F31 |
| [A105](#a105) | `POST /api/v1/lesion-photos` | hasAnyRole('PATIENT') | F32, (F46), (F60) |
| [A106](#a106) | `DELETE /api/v1/lesion-episodes/{lesion_episode_id}` | hasAnyRole('PATIENT') | — |
| [A107](#a107) | `DELETE /api/v1/lesion-locations/{lesion_location_id}` | hasAnyRole('PATIENT') | — |
| [A108](#a108) | `DELETE /api/v1/lesion-photos/{photo_id}` | hasAnyRole('PATIENT') | (F60) |
| [A109](#a109) | `PUT /api/v1/lesion-episodes/{lesion_episode_id}` | hasAnyRole('PATIENT') | — |
| [A110](#a110) | `PUT /api/v1/lesion-locations/{lesion_location_id}` | hasAnyRole('PATIENT') | — |
| [A111](#a111) | `PUT /api/v1/lesion-photos/{photo_id}` | hasAnyRole('PATIENT') | — |
| [A112](#a112) | `GET /api/v1/lesion-episodes/{lesion_episode_id}` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | — |
| [A113](#a113) | `GET /api/v1/lesion-locations` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F30 |
| [A114](#a114) | `GET /api/v1/lesion-photos` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F30, (F61) |
| [A115](#a115) | `GET /api/v1/lesion-episodes` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | F30 |
| [A116](#a116) | `POST /api/v1/test-types` | hasRole('ADMIN') | — |
| [A117](#a117) | `DELETE /api/v1/test-types/{test_type_id}` | hasRole('ADMIN') | — |
| [A118](#a118) | `GET /api/v1/test-types/{test_type_id}` | isAuthenticated() | — |
| [A119](#a119) | `GET /api/v1/test-types` | isAuthenticated() | (F54) |
| [A120](#a120) | `PUT /api/v1/test-types/{test_type_id}` | hasRole('ADMIN') | — |
| [A121](#a121) | `POST /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session/results` | hasAnyRole('ADMIN','BAC_SI','DOCTOR','DIEU_DUONG','NURSE') | (F54) |
| [A122](#a122) | `DELETE /api/v1/stimulation-test-results/{stimulation_test_result_id}` | hasAnyRole('ADMIN','BAC_SI','DOCTOR','DIEU_DUONG','NURSE') | (F54) |
| [A123](#a123) | `PUT /api/v1/stimulation-test-results/{stimulation_test_result_id}` | hasAnyRole('ADMIN','BAC_SI','DOCTOR','DIEU_DUONG','NURSE') | (F54) |
| [A124](#a124) | `GET /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session` | isAuthenticated() | F28, F38 |
| [A125](#a125) | `PUT /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session` | hasAnyRole('ADMIN','BAC_SI','DOCTOR','DIEU_DUONG','NURSE') | F38 |
| [A126](#a126) | `POST /api/v1/medicines` | hasRole('ADMIN') | — |
| [A127](#a127) | `DELETE /api/v1/medicines/{medicine_id}` | hasRole('ADMIN') | — |
| [A128](#a128) | `GET /api/v1/medicines/{medicine_id}` | isAuthenticated() | — |
| [A129](#a129) | `GET /api/v1/medicines` | isAuthenticated() | F35 |
| [A130](#a130) | `PUT /api/v1/medicines/{medicine_id}` | hasRole('ADMIN') | — |
| [A131](#a131) | `POST /api/v1/wheal-characteristics` | hasRole('ADMIN') | — |
| [A132](#a132) | `DELETE /api/v1/wheal-characteristics/{characteristic_id}` | hasRole('ADMIN') | — |
| [A133](#a133) | `GET /api/v1/wheal-characteristics` | isAuthenticated() | (F56) |
| [A134](#a134) | `PUT /api/v1/wheal-characteristics/{characteristic_id}` | hasRole('ADMIN') | — |
| [A135](#a135) | `POST /api/v1/aas7-scores` | hasAnyRole('PATIENT','BENH_NHAN') | (F47) |
| [A136](#a136) | `GET /api/v1/aas7-scores/patient/{patient_id}` | hasAnyRole('PATIENT','DOCTOR','ADMIN') | (F47) |
| [A137](#a137) | `PUT /api/v1/aas7-scores/{aas7_score_id}` | hasAnyRole('PATIENT','BENH_NHAN') | (F47) |

## Quy tắc đọc hợp đồng

Gửi Authorization Bearer cho tuyến bảo vệ. JSON trừ A99 multipart và A102 tải nhị phân. Dấu ! là bắt buộc, ? là tùy chọn tại binding, không có dấu nghĩa là cần xem kiểm tra nghiệp vụ. items[] chỉ trường con của một phần tử. Giữ đúng tên, kiểu và hoa thường. Không tự mở tìm kiếm, phân trang hay sắp xếp từ xa nếu không có tham số. Các truy vấn keyword của quản trị không áp dụng cho D. Mỗi dòng lỗi là mã công khai riêng của thao tác, đồng thời xử lý lỗi chung ở [đặc tả](frontend-specification.md).

- A14–31 quản trị người, hồ sơ và tài khoản. A32–42 liên kết role với permission. A43–52 quản lý chi nhánh và phòng. Vai trò được phép đọc không đồng nghĩa được cấp màn quản trị.
- A53–57 dùng application_session_id, A61/70 dùng patient_id. record_id dẫn tới lần khám, đơn, tệp. exam_id dẫn tới khám, đo, xét nghiệm và test. A71 lọc draft, pending, in_progress, completed, cancelled theo MedicalRecordServiceImpl. Hai trạng thái cuối kết thúc hồ sơ hoạt động. Chưa có đồ thị chuyển đầy đủ.
- A84–91 chu kỳ bảy ngày DANG_THEO_DOI → HOAN_THANH hoặc HUY, không mở lại, tránh chồng lấn. A89 lọc khoảng ngày và chu kỳ. A87 quyết định hiển thị dù A85 có thể tự tạo chu kỳ. A94–98 có DANG_DIEU_TRI, HOAN_THANH, HUY theo PrescriptionServiceImpl, không suy diễn chuyển tự động.
- A99–115 tệp và liên kết có vòng đời khác nhau. Không xóa đợt còn con hoặc tệp đang dùng. A119 cấp loại cho A121 sau A125. A129 cấp thuốc cho A94/97. A133 là danh mục đặc điểm. Các API danh mục không tạo quyền sửa dữ liệu lâm sàng.

## Chi tiết yêu cầu và phản hồi

### A01

[AUTH_CHANGE_PASSWORD](../../backend/API_SPECIFICATION.md#auth_change_password) · `PUT /api/v1/auth/change-password`

Xác minh mật khẩu hiện tại và cập nhật mật khẩu của tài khoản đã xác thực.

- Vào `Thân JSON (ChangePasswordRequest) · current_password: string! · new_password: string! · confirm_password: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1004, 1007, 1012

### A02

[AUTH_FORGOT_PASSWORD](../../backend/API_SPECIFICATION.md#auth_forgot_password) · `POST /api/v1/auth/forgot-password`

Bắt đầu khôi phục bằng số điện thoại 10 chữ số, gửi mã mà không tiết lộ tài khoản có tồn tại hay không và giới hạn năm yêu cầu trong mỗi 15 phút.

- Vào `Thân JSON (ForgotPasswordRequest) · phone_number: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1006, 1012

### A03

[AUTH_LOGIN](../../backend/API_SPECIFICATION.md#auth_login) · `POST /api/v1/auth/login`

Nhận tên đăng nhập hoặc số điện thoại cùng mật khẩu, xác minh tài khoản đang hoạt động và cấp JWT access token.

- Vào `Thân JSON (LoginRequest) · login_identifier: string! · password: string!`
- Ra `HTTP 200 · BaseResponse<LoginResponse> · data: LoginResponse · access_token: string · token_type: string · expires_in: integer · refresh_token: string · refresh_expires_in: integer · user: UserInfo`
- Lỗi 1001, 1007, 1012

### A04

[AUTH_LOGOUT](../../backend/API_SPECIFICATION.md#auth_logout) · `POST /api/v1/auth/logout`

Vô hiệu hóa Bearer token được cung cấp và cả refresh token của thiết bị hiện tại nếu token được gửi kèm.

- Vào `Thân JSON (LogoutRequest) · refresh_token: string`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1002, 1008, 1012

### A05

[AUTH_REFRESH_TOKEN](../../backend/API_SPECIFICATION.md#auth_refresh_token) · `POST /api/v1/auth/refresh-token`

Đổi refresh token chỉ dùng một lần lấy access token mới và refresh token được xoay vòng.

- Vào `Thân JSON (RefreshTokenRequest) · refresh_token: string!`
- Ra `HTTP 200 · BaseResponse<LoginResponse> · data: LoginResponse · access_token: string · token_type: string · expires_in: integer · refresh_token: string · refresh_expires_in: integer · user: UserInfo`
- Lỗi 1001, 1008

### A06

[AUTH_REGISTER_PATIENT](../../backend/API_SPECIFICATION.md#auth_register_patient) · `POST /api/v1/auth/register`

Cho phép tự đăng ký công khai và luôn tạo tài khoản bệnh nhân. chỉ quản trị viên được tạo tài khoản nhân viên.

- Vào `Thân JSON (RegisterPatientRequest) · full_name: string! · phone_number: string! · username: string! · password: string! · confirm_password: string! · date_of_birth: string · gender: string · province_city: string · ward_commune: string · street_address: string`
- Ra `HTTP 201 · BaseResponse<RegisterPatientResponse> · data: RegisterPatientResponse · user_id: integer · person_id: integer · username: string · full_name: string · phone_number: string · role_name: string · is_active: boolean · created_at: string`
- Lỗi 1001, 1005, 1012

### A07

[AUTH_RESET_PASSWORD](../../backend/API_SPECIFICATION.md#auth_reset_password) · `POST /api/v1/auth/reset-password`

Kiểm tra token đặt lại dùng một lần và cập nhật mật khẩu của tài khoản liên kết.

- Vào `Thân JSON (ResetPasswordRequest) · phone_number: string! · reset_token: string! · new_password: string! · confirm_password: string!`
- Ra `HTTP 200 · BaseResponse<Map<String, Object>> · data: object`
- Lỗi 1001, 1008, 1012

### A08

[PROFILE_EMPLOYEE_GET](../../backend/API_SPECIFICATION.md#profile_employee_get) · `GET /api/v1/profile/employee`

Lấy hồ sơ nhân viên liên kết với tài khoản đã xác thực.

- Vào `—`
- Ra `HTTP 200 · BaseResponse<EmployeeProfileResponse> · data: EmployeeProfileResponse · person_id: integer · branch_id: integer`
- Lỗi 1002, 1004

### A09

[PROFILE_EMPLOYEE_PUT](../../backend/API_SPECIFICATION.md#profile_employee_put) · `PUT /api/v1/profile/employee`

Cập nhật chi nhánh được phân công cho hồ sơ nhân viên liên kết với tài khoản đã xác thực. mã cá nhân trong yêu cầu phải thuộc tài khoản đó.

- Vào `Thân JSON (UpdateEmployeeProfileRequest) · person_id: integer! · branch_id: integer!`
- Ra `HTTP 200 · BaseResponse<EmployeeProfileResponse> · data: EmployeeProfileResponse · person_id: integer · branch_id: integer`
- Lỗi 1001, 1003, 1004, 1012

### A10

[PROFILE_PATIENT_GET](../../backend/API_SPECIFICATION.md#profile_patient_get) · `GET /api/v1/profile/patient`

Lấy hồ sơ bệnh nhân liên kết với tài khoản đã xác thực.

- Vào `—`
- Ra `HTTP 200 · BaseResponse<PatientProfileResponse> · data: PatientProfileResponse · person_id: integer · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Lỗi 1002, 1004

### A11

[PROFILE_PATIENT_PUT](../../backend/API_SPECIFICATION.md#profile_patient_put) · `PUT /api/v1/profile/patient`

Cập nhật hồ sơ bệnh nhân liên kết với tài khoản đã xác thực. mã cá nhân trong yêu cầu phải thuộc tài khoản đó.

- Vào `Thân JSON (UpdatePatientProfileRequest) · person_id: integer! · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Ra `HTTP 200 · BaseResponse<PatientProfileResponse> · data: PatientProfileResponse · person_id: integer · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Lỗi 1001, 1003, 1004, 1012

### A12

[PROFILE_PERSON_GET](../../backend/API_SPECIFICATION.md#profile_person_get) · `GET /api/v1/profile/person`

Lấy hồ sơ cá nhân liên kết với tài khoản đã xác thực.

- Vào `—`
- Ra `HTTP 200 · BaseResponse<PersonProfileResponse> · data: PersonProfileResponse · person_id: integer · full_name: string · date_of_birth: integer · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string · created_at: string · updated_at: string`
- Lỗi 1002, 1004

### A13

[PROFILE_PERSON_PUT](../../backend/API_SPECIFICATION.md#profile_person_put) · `PUT /api/v1/profile/person`

Cập nhật thông tin cá nhân của cá nhân liên kết với tài khoản đã xác thực.

- Vào `Thân JSON (UpdatePersonProfileRequest) · full_name: string · date_of_birth: string · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string`
- Ra `HTTP 200 · BaseResponse<PersonProfileResponse> · data: PersonProfileResponse · person_id: integer · full_name: string · date_of_birth: integer · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string · created_at: string · updated_at: string`
- Lỗi 1001, 1004, 1012

### A14

[ADMIN_ASSIGN_USER_ROLE](../../backend/API_SPECIFICATION.md#admin_assign_user_role) · `PUT /api/v1/admin/users/{user_id}/role`

Chỉ thay đổi vai trò tài khoản, không tạo hoặc thay đổi hồ sơ bệnh nhân/nhân viên.

- Vào `path user_id: integer! · Thân JSON (AssignUserRoleRequest) · role_id: integer!`
- Ra `HTTP 200 · BaseResponse<AssignedUserRoleResponse> · data: AssignedUserRoleResponse · user_id: integer · person_id: integer · role_id: integer · role_name: string · updated_at: string`
- Lỗi 1001, 1004

### A15

[ADMIN_CREATE_PATIENT](../../backend/API_SPECIFICATION.md#admin_create_patient) · `POST /api/v1/admin/patients`

Tạo hồ sơ bệnh nhân dùng khóa cá nhân.

- Vào `Thân JSON (CreatePatientRequest) · person_id: integer! · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Ra `HTTP 201 · BaseResponse<PatientProfileResponse> · data: PatientProfileResponse · person_id: integer · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Lỗi 1001, 1004, 1005

### A16

[ADMIN_CREATE_PERSON](../../backend/API_SPECIFICATION.md#admin_create_person) · `POST /api/v1/admin/persons`

Tạo cá nhân riêng.

- Vào `Thân JSON (CreatePersonRequest) · full_name: string! · phone_number: string! · citizen_id: string · date_of_birth: string · gender: string · province_city: string · ward_commune: string · street_address: string`
- Ra `HTTP 201 · BaseResponse<PersonProfileResponse> · data: PersonProfileResponse · person_id: integer · full_name: string · date_of_birth: integer · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string · created_at: string · updated_at: string`
- Lỗi 1001

### A17

[ADMIN_CREATE_STAFF](../../backend/API_SPECIFICATION.md#admin_create_staff) · `POST /api/v1/admin/staff`

Tạo hồ sơ nhân viên cho cá nhân hiện có.

- Vào `Thân JSON (CreateStaffRequest) · person_id: integer! · branch_id: integer!`
- Ra `HTTP 201 · BaseResponse<EmployeeProfileResponse> · data: EmployeeProfileResponse · person_id: integer · branch_id: integer`
- Lỗi 1001, 1004, 1005

### A18

[ADMIN_CREATE_USER](../../backend/API_SPECIFICATION.md#admin_create_user) · `POST /api/v1/admin/users`

Cấp tài khoản cho cá nhân.

- Vào `Thân JSON (CreateUserRequest) · person_id: integer! · role_id: integer! · username: string! · password: string! · is_active: boolean`
- Ra `HTTP 201 · BaseResponse<CreatedUserResponse> · data: CreatedUserResponse · user_id: integer · person_id: integer · role_id: integer · username: string · is_active: boolean · created_at: string · updated_at: string`
- Lỗi 1001, 1004, 1005

### A19

[ADMIN_DELETE_USER](../../backend/API_SPECIFICATION.md#admin_delete_user) · `DELETE /api/v1/admin/users/{user_id}`

Vô hiệu hóa tài khoản, giữ hồ sơ.

- Vào `path user_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1004

### A20

[ADMIN_GET_PATIENT](../../backend/API_SPECIFICATION.md#admin_get_patient) · `GET /api/v1/admin/patients/{person_id}`

Đọc người bệnh và hành chính.

- Vào `path person_id: integer!`
- Ra `HTTP 200 · BaseResponse<AdminPatientResponse> · data: AdminPatientResponse · person_id: integer · full_name: string · date_of_birth: integer · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Lỗi 1004

### A21

[ADMIN_GET_PERSON](../../backend/API_SPECIFICATION.md#admin_get_person) · `GET /api/v1/admin/persons/{person_id}`

Tra cá nhân.

- Vào `path person_id: integer!`
- Ra `HTTP 200 · BaseResponse<PersonProfileResponse> · data: PersonProfileResponse · person_id: integer · full_name: string · date_of_birth: integer · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string · created_at: string · updated_at: string`
- Lỗi 1004

### A22

[ADMIN_GET_STAFF](../../backend/API_SPECIFICATION.md#admin_get_staff) · `GET /api/v1/admin/staff/{person_id}`

Đọc nhân viên và chi nhánh.

- Vào `path person_id: integer!`
- Ra `HTTP 200 · BaseResponse<AdminStaffResponse> · data: AdminStaffResponse · person_id: integer · full_name: string · phone_number: string · branch_id: integer · branch_name: string`
- Lỗi 1004

### A23

[ADMIN_GET_USER](../../backend/API_SPECIFICATION.md#admin_get_user) · `GET /api/v1/admin/users/{user_id}`

Đọc tài khoản và vai trò.

- Vào `path user_id: integer!`
- Ra `HTTP 200 · BaseResponse<AdminUserDetailsResponse> · data: AdminUserDetailsResponse · user_id: integer · person_id: integer · username: string · full_name: string · date_of_birth: integer · gender: string · phone_number: string · role_id: integer · role_name: string · is_active: boolean · created_at: string · updated_at: string`
- Lỗi 1004

### A24

[ADMIN_LIST_PATIENTS](../../backend/API_SPECIFICATION.md#admin_list_patients) · `GET /api/v1/admin/patients`

Lọc danh sách bệnh nhân.

- Vào `query keyword: string? · query occupation: string? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<AdminPageResponse<AdminPatientSummaryResponse>> · data: AdminPageResponse<AdminPatientSummaryResponse> · items: array<T> · page: integer · page_size: integer · total_items: integer · total_pages: integer`
- Lỗi 1001

### A25

[ADMIN_LIST_PERSONS](../../backend/API_SPECIFICATION.md#admin_list_persons) · `GET /api/v1/admin/persons`

Tìm tên hoặc điện thoại từ trang 1.

- Vào `query keyword: string? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<AdminPageResponse<AdminPersonSummaryResponse>> · data: AdminPageResponse<AdminPersonSummaryResponse> · items: array<T> · page: integer · page_size: integer · total_items: integer · total_pages: integer`
- Lỗi 1001

### A26

[ADMIN_LIST_STAFF](../../backend/API_SPECIFICATION.md#admin_list_staff) · `GET /api/v1/admin/staff`

Lọc nhân viên và chi nhánh.

- Vào `query branch_id: integer? · query keyword: string? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<AdminPageResponse<AdminStaffResponse>> · data: AdminPageResponse<AdminStaffResponse> · items: array<T> · page: integer · page_size: integer · total_items: integer · total_pages: integer`
- Lỗi 1001

### A27

[ADMIN_LIST_USERS](../../backend/API_SPECIFICATION.md#admin_list_users) · `GET /api/v1/admin/users`

Lọc tài khoản theo thông tin và vai trò.

- Vào `query keyword: string? · query role_id: integer? · query is_active: boolean? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<AdminPageResponse<AdminUserResponse>> · data: AdminPageResponse<AdminUserResponse> · items: array<T> · page: integer · page_size: integer · total_items: integer · total_pages: integer`
- Lỗi 1001

### A28

[ADMIN_UPDATE_PATIENT](../../backend/API_SPECIFICATION.md#admin_update_patient) · `PUT /api/v1/admin/patients/{person_id}`

Sửa thông tin bệnh nhân.

- Vào `path person_id: integer! · Thân JSON (UpdateAdminPatientRequest) · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Ra `HTTP 200 · BaseResponse<PatientProfileResponse> · data: PatientProfileResponse · person_id: integer · occupation: string · ethnicity: string · health_insurance_number: string · health_insurance_valid_until: string · emergency_contact_name_and_address: string · emergency_contact_phone_number: string`
- Lỗi 1001, 1004

### A29

[ADMIN_UPDATE_PERSON](../../backend/API_SPECIFICATION.md#admin_update_person) · `PUT /api/v1/admin/persons/{person_id}`

Sửa cá nhân, giữ ID.

- Vào `path person_id: integer! · Thân JSON (UpdatePersonProfileRequest) · full_name: string · date_of_birth: string · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string`
- Ra `HTTP 200 · BaseResponse<PersonProfileResponse> · data: PersonProfileResponse · person_id: integer · full_name: string · date_of_birth: integer · gender: string · phone_number: string · province_city: string · ward_commune: string · street_address: string · created_at: string · updated_at: string`
- Lỗi 1001, 1004

### A30

[ADMIN_UPDATE_STAFF](../../backend/API_SPECIFICATION.md#admin_update_staff) · `PUT /api/v1/admin/staff/{person_id}`

Chuyển chi nhánh nhân viên.

- Vào `path person_id: integer! · Thân JSON (UpdateAdminStaffRequest) · branch_id: integer!`
- Ra `HTTP 200 · BaseResponse<UpdatedAdminStaffResponse> · data: UpdatedAdminStaffResponse · person_id: integer · branch_id: integer · branch_name: string`
- Lỗi 1001, 1004

### A31

[ADMIN_UPDATE_USER](../../backend/API_SPECIFICATION.md#admin_update_user) · `PUT /api/v1/admin/users/{user_id}`

Sửa tên đăng nhập hoặc trạng thái, đổi vai trò qua A14.

- Vào `path user_id: integer! · Thân JSON (UpdateAdminUserRequest) · username: string · is_active: boolean`
- Ra `HTTP 200 · BaseResponse<AdminUserUpdateResponse> · data: AdminUserUpdateResponse · user_id: integer · person_id: integer · username: string · role_id: integer · is_active: boolean · updated_at: string`
- Lỗi 1001, 1004

### A32

[RBAC_ASSIGN_ROLE_PERMISSIONS](../../backend/API_SPECIFICATION.md#rbac_assign_role_permissions) · `PUT /api/v1/roles/{role_id}/permissions`

Thay cả tập quyền của vai trò.

- Vào `path role_id: integer! · Thân JSON (SetRolePermissionsRequest) · permission_ids: array<integer>`
- Ra `HTTP 200 · BaseResponse<AssignedRolePermissionsResponse> · data: AssignedRolePermissionsResponse · role_id: integer · permission_ids: array<integer> · assigned_at: string`
- Lỗi 1001, 1004

### A33

[RBAC_CREATE_ROLE](../../backend/API_SPECIFICATION.md#rbac_create_role) · `POST /api/v1/roles`

Thêm vai trò.

- Vào `Thân JSON (CreateRoleRequest) · role_name: string! · display_name: string! · role_description: string`
- Ra `HTTP 201 · BaseResponse<RoleResponse> · data: RoleResponse · role_id: integer · role_name: string · display_name: string · role_description: string · created_at: string · updated_at: string`
- Lỗi 1001, 1005

### A34

[RBAC_DELETE_ROLE](../../backend/API_SPECIFICATION.md#rbac_delete_role) · `DELETE /api/v1/roles/{role_id}`

Xóa vai trò chưa gán.

- Vào `path role_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1004, 1005

### A35

[RBAC_GET_PERMISSION_DETAIL](../../backend/API_SPECIFICATION.md#rbac_get_permission_detail) · `GET /api/v1/permissions/{permission_id}`

Đọc quyền.

- Vào `path permission_id: integer!`
- Ra `HTTP 200 · BaseResponse<PermissionResponse> · data: PermissionResponse · permission_id: integer · permission_name: string · description: string · permission_group: string · created_at: string · updated_at: string`
- Lỗi 1004

### A36

[RBAC_GET_ROLE_DETAIL](../../backend/API_SPECIFICATION.md#rbac_get_role_detail) · `GET /api/v1/roles/{role_id}`

Đọc vai trò và quyền.

- Vào `path role_id: integer!`
- Ra `HTTP 200 · BaseResponse<RoleDetailResponse> · data: RoleDetailResponse · role_id: integer · role_name: string · display_name: string · role_description: string · created_at: string · updated_at: string · permissions: [RolePermissionSummaryResponse] (fields: permission_id: integer. permission_name: string. permission_group: string. description: string)`
- Lỗi 1004

### A37

[RBAC_LIST_PERMISSIONS](../../backend/API_SPECIFICATION.md#rbac_list_permissions) · `GET /api/v1/permissions`

Lọc danh mục quyền.

- Vào `query permission_group: string? · query keyword: string? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<RbacPageResponse<PermissionResponse>> · data: RbacPageResponse<PermissionResponse> · items: array<T> · page: integer · page_size: integer · total_items: integer · total_pages: integer`
- Lỗi 1001

### A38

[RBAC_LIST_ROLES](../../backend/API_SPECIFICATION.md#rbac_list_roles) · `GET /api/v1/roles`

Tìm vai trò.

- Vào `query keyword: string? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<RbacPageResponse<RoleResponse>> · data: RbacPageResponse<RoleResponse> · items: array<T> · page: integer · page_size: integer · total_items: integer · total_pages: integer`
- Lỗi 1001

### A39

[RBAC_LIST_ROLE_PERMISSIONS](../../backend/API_SPECIFICATION.md#rbac_list_role_permissions) · `GET /api/v1/roles/{role_id}/permissions`

Đọc phân công quyền.

- Vào `path role_id: integer!`
- Ra `HTTP 200 · BaseResponse<RolePermissionsResponse> · data: RolePermissionsResponse · role_id: integer · permissions: [RolePermissionItemResponse] (fields: permission_id: integer. permission_name: string. permission_group: string. description: string. assigned_at: string. assigned_by_person_id: integer)`
- Lỗi 1001, 1004

### A40

[RBAC_REMOVE_ROLE_PERMISSION](../../backend/API_SPECIFICATION.md#rbac_remove_role_permission) · `DELETE /api/v1/roles/{role_id}/permissions/{permission_id}`

Gỡ một quyền khỏi vai trò.

- Vào `path role_id: integer! · path permission_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1004

### A41

[RBAC_UPDATE_PERMISSION](../../backend/API_SPECIFICATION.md#rbac_update_permission) · `PUT /api/v1/permissions/{permission_id}`

Sửa mô tả, giữ tên quyền.

- Vào `path permission_id: integer! · Thân JSON (UpdatePermissionMetadataRequest) · permission_group: string · description: string · unsupported_fields: array<string>`
- Ra `HTTP 200 · BaseResponse<PermissionUpdateResponse> · data: PermissionUpdateResponse · permission_id: integer · permission_name: string · permission_group: string · description: string · updated_at: string`
- Lỗi 1001, 1004

### A42

[RBAC_UPDATE_ROLE](../../backend/API_SPECIFICATION.md#rbac_update_role) · `PUT /api/v1/roles/{role_id}`

Sửa một phần vai trò.

- Vào `path role_id: integer! · Thân JSON (UpdateRoleRequest) · role_name: string · display_name: string · role_description: string`
- Ra `HTTP 200 · BaseResponse<RoleUpdateResponse> · data: RoleUpdateResponse · role_id: integer · role_name: string · display_name: string · role_description: string · updated_at: string`
- Lỗi 1001, 1004, 1005

### A43

[TOPOLOGY_CREATE_BRANCH](../../backend/API_SPECIFICATION.md#topology_create_branch) · `POST /api/v1/branches`

Tạo chi nhánh.

- Vào `Thân JSON (CreateBranchRequest) · branch_name: string! · address: string! · phone_number: string · is_active: boolean`
- Ra `HTTP 201 · BaseResponse<BranchResponse> · data: BranchResponse · branch_id: integer · branch_name: string · address: string · phone_number: string · is_active: boolean`
- Lỗi 1001, 1012

### A44

[TOPOLOGY_CREATE_CLINIC](../../backend/API_SPECIFICATION.md#topology_create_clinic) · `POST /api/v1/branches/{branch_id}/clinics`

Tạo phòng thuộc chi nhánh.

- Vào `path branch_id: integer! · Thân JSON (CreateClinicRequest) · clinic_name: string!`
- Ra `HTTP 201 · BaseResponse<ClinicResponse> · data: ClinicResponse · clinic_id: integer · branch_id: integer · clinic_name: string`
- Lỗi 1001, 1004, 1005, 1012

### A45

[TOPOLOGY_DELETE_BRANCH](../../backend/API_SPECIFICATION.md#topology_delete_branch) · `DELETE /api/v1/branches/{branch_id}`

Xóa chi nhánh không còn nhân viên hoặc phòng.

- Vào `path branch_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1004, 1005, 1012

### A46

[TOPOLOGY_DELETE_CLINIC](../../backend/API_SPECIFICATION.md#topology_delete_clinic) · `DELETE /api/v1/clinics/{clinic_id}`

Xóa phòng chưa được tham chiếu.

- Vào `path clinic_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1004, 1005, 1012

### A47

[TOPOLOGY_GET_BRANCH](../../backend/API_SPECIFICATION.md#topology_get_branch) · `GET /api/v1/branches/{branch_id}`

Đọc chi nhánh.

- Vào `path branch_id: integer!`
- Ra `HTTP 200 · BaseResponse<BranchResponse> · data: BranchResponse · branch_id: integer · branch_name: string · address: string · phone_number: string · is_active: boolean`
- Lỗi 1004, 1012

### A48

[TOPOLOGY_GET_CLINIC](../../backend/API_SPECIFICATION.md#topology_get_clinic) · `GET /api/v1/clinics/{clinic_id}`

Đọc phòng.

- Vào `path clinic_id: integer!`
- Ra `HTTP 200 · BaseResponse<ClinicResponse> · data: ClinicResponse · clinic_id: integer · branch_id: integer · clinic_name: string`
- Lỗi 1004, 1012

### A49

[TOPOLOGY_LIST_BRANCHES](../../backend/API_SPECIFICATION.md#topology_list_branches) · `GET /api/v1/branches`

Lọc chi nhánh theo trang.

- Vào `query is_active: boolean? · query keyword: string? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<TopologyPageResponse<BranchResponse>> · data: TopologyPageResponse<BranchResponse> · items: array<T> · page: integer · page_size: integer · total_items: integer · total_pages: integer`
- Lỗi 1001, 1012

### A50

[TOPOLOGY_LIST_CLINICS](../../backend/API_SPECIFICATION.md#topology_list_clinics) · `GET /api/v1/branches/{branch_id}/clinics`

Liệt kê phòng theo chi nhánh và thứ tự ID.

- Vào `path branch_id: integer!`
- Ra `HTTP 200 · BaseResponse<List<ClinicResponse>>`
- Lỗi 1004, 1012

### A51

[TOPOLOGY_UPDATE_BRANCH](../../backend/API_SPECIFICATION.md#topology_update_branch) · `PUT /api/v1/branches/{branch_id}`

Sửa chi nhánh.

- Vào `path branch_id: integer! · Thân JSON (UpdateBranchRequest) · branch_name: string · address: string · phone_number: string · is_active: boolean`
- Ra `HTTP 200 · BaseResponse<BranchResponse> · data: BranchResponse · branch_id: integer · branch_name: string · address: string · phone_number: string · is_active: boolean`
- Lỗi 1001, 1004, 1012

### A52

[TOPOLOGY_UPDATE_CLINIC](../../backend/API_SPECIFICATION.md#topology_update_clinic) · `PUT /api/v1/clinics/{clinic_id}`

Đổi tên phòng.

- Vào `path clinic_id: integer! · Thân JSON (UpdateClinicRequest) · clinic_name: string!`
- Ra `HTTP 200 · BaseResponse<ClinicResponse> · data: ClinicResponse · clinic_id: integer · branch_id: integer · clinic_name: string`
- Lỗi 1001, 1004, 1005, 1012

### A53

[TRIAGE_ATTACH_PATIENT](../../backend/API_SPECIFICATION.md#triage_attach_patient) · `POST /api/v1/triage/red-alert/{session_id}/attach-patient`

Gắn phiên vào bệnh nhân hiện tại.

- Vào `path session_id: string!`
- Ra `HTTP 200 · BaseResponse<RedAlertScreeningResponse> · data: RedAlertScreeningResponse · screening_id: integer · application_session_id: string · patient_id: integer · questionnaire_version: string · has_breathing_difficulty: boolean · has_dizziness_or_chest_tightness: boolean · has_lip_tongue_or_throat_swelling: boolean · has_abdominal_pain_or_persistent_vomiting: boolean · has_anaphylaxis_risk: boolean · routing_result: string · confirmed_emergency_call: boolean · emergency_call_button_pressed: boolean · emergency_phone_number: string · emergency_call_pressed_at: string · started_at: string · completed_at: string · updated_at: string · recommended_emergency_phone: string`
- Lỗi 1001, 1004, 1005

### A54

[TRIAGE_GET_RED_ALERT_CONFIG](../../backend/API_SPECIFICATION.md#triage_get_red_alert_config) · `GET /api/v1/triage/red-alert/config`

Đọc câu hỏi và cấu hình cảnh báo.

- Vào `—`
- Ra `HTTP 200 · BaseResponse<RedAlertConfigResponse> · data: RedAlertConfigResponse · questionnaire_version: string · default_emergency_phone: string · emergency_warning_message: string · questions: [QuestionItem] (fields: field_key: string. label: string. description: string)`
- Lỗi xem hợp đồng

### A55

[TRIAGE_LIST_RED_ALERTS](../../backend/API_SPECIFICATION.md#triage_list_red_alerts) · `GET /api/v1/triage/red-alert`

Lọc lịch sử sàng lọc theo quyền.

- Vào `query patient_id: string? · query has_anaphylaxis_risk: boolean?`
- Ra `HTTP 200 · BaseResponse<List<RedAlertScreeningResponse>>`
- Lỗi 1001, 1003, 1004

### A56

[TRIAGE_SUBMIT_RED_ALERT](../../backend/API_SPECIFICATION.md#triage_submit_red_alert) · `POST /api/v1/triage/red-alert`

Ghi theo UUID phiên.

- Vào `Thân JSON (SubmitRedAlertRequest) · application_session_id: string · questionnaire_version: string · has_breathing_difficulty: boolean · has_dizziness_or_chest_tightness: boolean · has_lip_tongue_or_throat_swelling: boolean · has_abdominal_pain_or_persistent_vomiting: boolean · confirmed_emergency_call: boolean · emergency_call_button_pressed: boolean · emergency_phone_number: string · emergency_call_pressed_at: string · started_at: string · completed_at: string`
- Ra `HTTP 201 · BaseResponse<RedAlertScreeningResponse> · data: RedAlertScreeningResponse · screening_id: integer · application_session_id: string · patient_id: integer · questionnaire_version: string · has_breathing_difficulty: boolean · has_dizziness_or_chest_tightness: boolean · has_lip_tongue_or_throat_swelling: boolean · has_abdominal_pain_or_persistent_vomiting: boolean · has_anaphylaxis_risk: boolean · routing_result: string · confirmed_emergency_call: boolean · emergency_call_button_pressed: boolean · emergency_phone_number: string · emergency_call_pressed_at: string · started_at: string · completed_at: string · updated_at: string · recommended_emergency_phone: string`
- Lỗi 1001, 1003, 1005

### A57

[TRIAGE_UPDATE_EMERGENCY_CALL](../../backend/API_SPECIFICATION.md#triage_update_emergency_call) · `PUT /api/v1/triage/red-alert/{session_id}/emergency-call`

Ghi xác nhận và thao tác bấm gọi.

- Vào `path session_id: string! · Thân JSON (UpdateEmergencyCallRequest) · confirmed_emergency_call: boolean · emergency_call_button_pressed: boolean · emergency_phone_number: string · emergency_call_pressed_at: string`
- Ra `HTTP 200 · BaseResponse<RedAlertScreeningResponse> · data: RedAlertScreeningResponse · screening_id: integer · application_session_id: string · patient_id: integer · questionnaire_version: string · has_breathing_difficulty: boolean · has_dizziness_or_chest_tightness: boolean · has_lip_tongue_or_throat_swelling: boolean · has_abdominal_pain_or_persistent_vomiting: boolean · has_anaphylaxis_risk: boolean · routing_result: string · confirmed_emergency_call: boolean · emergency_call_button_pressed: boolean · emergency_phone_number: string · emergency_call_pressed_at: string · started_at: string · completed_at: string · updated_at: string · recommended_emergency_phone: string`
- Lỗi 1001, 1003, 1004, 1005

### A58

[MEDICAL_RECORDS_ADD_LESION_DETAILS_BULK](../../backend/API_SPECIFICATION.md#medical_records_add_lesion_details_bulk) · `POST /api/v1/lesion-details`

Tạo nhiều dòng tổn thương cho lần khám.

- Vào `Thân JSON (AddLesionDetailsBulkRequest) · exam_id: string! · items: array<LesionDetailItemRequest>! · items[].vi_tri_ton_thuong: string · items[].vi_tri: string · items[].loai_ton_thuong: string · items[].kich_thuoc_mm: number · items[].mau_sac: string · items[].thoi_gian_ton_tai_gio: number · items[].mo_ta_chi_tiet: string · items[].ma_dac_diem_san_phu: string · items[].gia_tri_ghi_nhan: string · items[].vi_tri_ghi_nhan: string · items[].ghi_chu: string`
- Ra `HTTP 201 · BaseResponse<List<LesionDetailResponse>>`
- Lỗi 1001, 1004

### A59

[MEDICAL_RECORDS_ADD_VITAL_SIGNS](../../backend/API_SPECIFICATION.md#medical_records_add_vital_signs) · `POST /api/v1/vital-signs`

Thêm lần đo.

- Vào `Thân JSON (AddVitalSignsRequest) · exam_id: string! · thoi_diem_do: string · mach_lan_phut: integer · huyet_ap_tam_thu: integer · huyet_ap_tam_truong: integer · nhip_tho_lan_phut: integer · spo2_phan_tram: number · consciousness_level: string · temperature: number · co_bat_thuong_co_quan: boolean · bat_thuong_co_quan_ghi_ro: string`
- Ra `HTTP 201 · BaseResponse<VitalSignsResponse> · data: VitalSignsResponse · vital_sign_id: integer · exam_id: integer · measured_at: string · doctor_id: integer · doctor: ExamDoctorResponse · consciousness_level: string · temperature: number · heart_rate: integer · systolic_blood_pressure: integer · diastolic_blood_pressure: integer · respiratory_rate: integer · oxygen_saturation: number · created_at: string · updated_at: string · co_bat_thuong_co_quan: boolean · bat_thuong_co_quan_ghi_ro: string`
- Lỗi 1001, 1004

### A60

[MEDICAL_RECORDS_CREATE_EXAM](../../backend/API_SPECIFICATION.md#medical_records_create_exam) · `POST /api/v1/exams`

Tạo lượt theo thể bệnh án.

- Vào `Thân JSON (CreateExamRequest) · record_id: integer · clinic_id: integer · exam_date: string · visit_number: integer · exam_session_type: string · serum_sample_collected: boolean · has_fever: boolean · fever_temperature_c: number · follow_up_date: string · visit_summary: string · next_visit_plan: string · instructions: string`
- Ra `HTTP 201 · BaseResponse<ExamResponse> · data: ExamResponse · exam_id: integer · record_id: integer · doctor_id: integer · clinic_id: integer · record_type: string · exam_date: string · visit_number: integer · exam_session_type: string · serum_sample_collected: boolean · has_fever: boolean · fever_temperature_c: number · follow_up_date: string · visit_summary: string · next_visit_plan: string · instructions: string · doctor: ExamDoctorResponse · clinic: ExamClinicResponse`
- Lỗi 1001, 1004, 1005

### A61

[MEDICAL_RECORDS_CREATE_MEDICAL_RECORD](../../backend/API_SPECIFICATION.md#medical_records_create_medical_record) · `POST /api/v1/patients/{patient_id}/medical-records`

Mở bệnh án, xem sai khác G50.

- Vào `path patient_id: integer! · Thân JSON (CreateMedicalRecordRequest) · patient_id: integer · loai_benh_an: string! · trang_thai: string · chan_doan_tuyen_truoc: string · chan_doan_ban_dau_phong_kham: string · thoi_gian_khoi_phat_tuan: number · thoi_diem_kham_lan_dau: string · ngay_bat_dau_dieu_tri_ngoai_tru: string · ngay_ket_thuc_dieu_tri_ngoai_tru: string · ket_qua_dieu_tri_bao_hiem: string · tien_su_gia_dinh: string · tien_su_gia_dinh_ghi_ro: string · da_dieu_tri_truoc_kham: boolean`
- Ra `HTTP 201 · BaseResponse<MedicalRecordResponse> · data: MedicalRecordResponse · record_id: integer · patient_id: integer · record_type: string · status: string · referral_diagnosis: string · initial_clinic_diagnosis: string · onset_duration_weeks: number · first_examination_at: string · outpatient_treatment_start_date: string · outpatient_treatment_end_date: string · insurance_treatment_outcome: string · family_history: string · family_history_details: string · treated_before_first_visit: boolean · full_name: string`
- Lỗi 1001, 1004, 1005

### A62

[MEDICAL_RECORDS_DELETE_LESION_DETAIL_BY_ID](../../backend/API_SPECIFICATION.md#medical_records_delete_lesion_detail_by_id) · `DELETE /api/v1/lesion-details/{id}`

Xóa chi tiết theo mã.

- Vào `path id: string! · query loai_benh_an: string?`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1004

### A63

[MEDICAL_RECORDS_DELETE_LESION_DETAIL_BY_RECORD_TYPE](../../backend/API_SPECIFICATION.md#medical_records_delete_lesion_detail_by_record_type) · `DELETE /api/v1/lesion-details/{record_type}/{lesion_detail_id}`

Xóa chi tiết theo thể và mã.

- Vào `path record_type: string! · path lesion_detail_id: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1004

### A64

[MEDICAL_RECORDS_DELETE_MEDICAL_RECORD](../../backend/API_SPECIFICATION.md#medical_records_delete_medical_record) · `DELETE /api/v1/medical-records/{id}`

Xóa hồ sơ không có dữ liệu con.

- Vào `path id: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1004, 1005

### A65

[MEDICAL_RECORDS_GET_EXAM_DETAILS](../../backend/API_SPECIFICATION.md#medical_records_get_exam_details) · `GET /api/v1/exams/{exam_id}`

Đọc từng lượt và phần khám.

- Vào `path exam_id: integer!`
- Ra `HTTP 200 · BaseResponse<ExamDetailResponse> · data: ExamDetailResponse · exam_id: integer · record_id: integer · record_type: string · doctor: ExamDoctorResponse · clinic: ExamClinicResponse · visit_number: integer · exam_date: string · exam_session_type: string · serum_sample_collected: boolean · has_fever: boolean · fever_temperature_c: number · follow_up_date: string · visit_summary: string · next_visit_plan: string · instructions: string · clinical_findings: Object`
- Lỗi 1003, 1004

### A66

[MEDICAL_RECORDS_GET_LIST_EXAMS](../../backend/API_SPECIFICATION.md#medical_records_get_list_exams) · `GET /api/v1/exams`

Liệt kê lượt theo số hoặc ngày khám, có thể phân trang.

- Vào `query record_id: integer · query page: integer? · query page_size: integer?`
- Ra `HTTP 200 · BaseResponse<?> · data: ?`
- Lỗi 1003, 1004

### A67

[MEDICAL_RECORDS_GET_LIST_LESION_DETAILS](../../backend/API_SPECIFICATION.md#medical_records_get_list_lesion_details) · `GET /api/v1/lesion-details`

Đọc chi tiết tổn thương.

- Vào `query exam_id: string?`
- Ra `HTTP 200 · BaseResponse<List<LesionDetailResponse>>`
- Lỗi 1001, 1003, 1004

### A68

[MEDICAL_RECORDS_GET_LIST_VITAL_SIGNS](../../backend/API_SPECIFICATION.md#medical_records_get_list_vital_signs) · `GET /api/v1/vital-signs`

Xem lần đo theo thời điểm.

- Vào `query exam_id: string?`
- Ra `HTTP 200 · BaseResponse<List<VitalSignsResponse>>`
- Lỗi 1001, 1003, 1004

### A69

[MEDICAL_RECORDS_GET_MEDICAL_RECORD](../../backend/API_SPECIFICATION.md#medical_records_get_medical_record) · `GET /api/v1/medical-records/{id}`

Đọc hồ sơ với dữ liệu theo thể.

- Vào `path id: string!`
- Ra `HTTP 200 · BaseResponse<MedicalRecordDetailResponse> · data: MedicalRecordDetailResponse · diagnosis: Object · self_history: Object · allergy_context: Object · previous_episodes: Object · infection_status: Object`
- Lỗi 1003, 1004

### A70

[MEDICAL_RECORDS_GET_PATIENT_RECORD_HISTORY](../../backend/API_SPECIFICATION.md#medical_records_get_patient_record_history) · `GET /api/v1/patients/{patient_id}/medical-records/history`

Lịch sử lần khám của bệnh nhân.

- Vào `path patient_id: string!`
- Ra `HTTP 200 · BaseResponse<List<ExamHistoryResponse>>`
- Lỗi 1003, 1004

### A71

[MEDICAL_RECORDS_LIST_MEDICAL_RECORDS](../../backend/API_SPECIFICATION.md#medical_records_list_medical_records) · `GET /api/v1/medical-records`

Lọc hồ sơ theo trang.

- Vào `query patient_id: string? · query record_type: string? · query status: string? · query page: integer · query page_size: integer`
- Ra `HTTP 200 · BaseResponse<MedicalRecordPageResponse> · data: MedicalRecordPageResponse · content: [MedicalRecordResponse] (fields: record_id: integer. patient_id: integer. record_type: string. status: string. referral_diagnosis: string. initial_clinic_diagnosis: string. onset_duration_weeks: number. first_examination_at: string. outpatient_treatment_start_date: string. outpatient_treatment_end_date: string. insurance_treatment_outcome: string. family_history: string. family_history_details: string. treated_before_first_visit: boolean. full_name: string) · number: integer · size: integer · totalElements: integer · totalPages: integer`
- Lỗi 1001

### A72

[MEDICAL_RECORDS_UPDATE_EXAM](../../backend/API_SPECIFICATION.md#medical_records_update_exam) · `PUT /api/v1/exams/{exam_id}`

Sửa thông tin chung của lượt.

- Vào `path exam_id: integer! · Thân JSON (UpdateExamRequest) · clinic_id: integer · exam_date: string · exam_session_type: string · serum_sample_collected: boolean · has_fever: boolean · fever_temperature_c: number · follow_up_date: string · visit_summary: string · next_visit_plan: string · instructions: string`
- Ra `HTTP 200 · BaseResponse<ExamResponse> · data: ExamResponse · exam_id: integer · record_id: integer · doctor_id: integer · clinic_id: integer · record_type: string · exam_date: string · visit_number: integer · exam_session_type: string · serum_sample_collected: boolean · has_fever: boolean · fever_temperature_c: number · follow_up_date: string · visit_summary: string · next_visit_plan: string · instructions: string · doctor: ExamDoctorResponse · clinic: ExamClinicResponse`
- Lỗi 1001, 1004

### A73

[MEDICAL_RECORDS_UPDATE_LESION_DETAIL_BY_ID](../../backend/API_SPECIFICATION.md#medical_records_update_lesion_detail_by_id) · `PUT /api/v1/lesion-details/{id}`

Sửa tổn thương theo mã.

- Vào `path id: string! · query loai_benh_an: string? · Thân JSON (UpdateLesionDetailRequest) · vi_tri_ton_thuong: string · vi_tri: string · loai_ton_thuong: string · kich_thuoc_mm: number · mau_sac: string · thoi_gian_ton_tai_gio: number · mo_ta_chi_tiet: string · ma_dac_diem_san_phu: string · gia_tri_ghi_nhan: string · vi_tri_ghi_nhan: string · ghi_chu: string`
- Ra `HTTP 200 · BaseResponse<LesionDetailResponse> · data: LesionDetailResponse · lesion_detail_id: integer · exam_id: integer · record_type: string · location: string · lesion_type: string · maximum_size_mm: number · other_lesion_type: string · average_duration: number · special_location_details: string · wheal_characteristic_id: integer · wheal_characteristic_name: string · gia_tri_ghi_nhan: string · vi_tri_ghi_nhan: string · ghi_chu: string`
- Lỗi 1001, 1004

### A74

[MEDICAL_RECORDS_UPDATE_LESION_DETAIL_BY_RECORD_TYPE](../../backend/API_SPECIFICATION.md#medical_records_update_lesion_detail_by_record_type) · `PUT /api/v1/lesion-details/{record_type}/{lesion_detail_id}`

Sửa theo thể và mã.

- Vào `path record_type: string! · path lesion_detail_id: string! · Thân JSON (UpdateLesionDetailRequest) · vi_tri_ton_thuong: string · vi_tri: string · loai_ton_thuong: string · kich_thuoc_mm: number · mau_sac: string · thoi_gian_ton_tai_gio: number · mo_ta_chi_tiet: string · ma_dac_diem_san_phu: string · gia_tri_ghi_nhan: string · vi_tri_ghi_nhan: string · ghi_chu: string`
- Ra `HTTP 200 · BaseResponse<LesionDetailResponse> · data: LesionDetailResponse · lesion_detail_id: integer · exam_id: integer · record_type: string · location: string · lesion_type: string · maximum_size_mm: number · other_lesion_type: string · average_duration: number · special_location_details: string · wheal_characteristic_id: integer · wheal_characteristic_name: string · gia_tri_ghi_nhan: string · vi_tri_ghi_nhan: string · ghi_chu: string`
- Lỗi 1001, 1004

### A75

[MEDICAL_RECORDS_UPDATE_MEDICAL_RECORD](../../backend/API_SPECIFICATION.md#medical_records_update_medical_record) · `PUT /api/v1/medical-records/{id}`

Sửa thông tin chung hồ sơ.

- Vào `path id: string! · Thân JSON (UpdateMedicalRecordRequest) · trang_thai: string · chan_doan_tuyen_truoc: string · chan_doan_ban_dau_phong_kham: string · thoi_gian_khoi_phat_tuan: number · thoi_diem_kham_lan_dau: string · ngay_bat_dau_dieu_tri_ngoai_tru: string · ngay_ket_thuc_dieu_tri_ngoai_tru: string · ket_qua_dieu_tri_bao_hiem: string · tien_su_gia_dinh: string · tien_su_gia_dinh_ghi_ro: string · da_dieu_tri_truoc_kham: boolean`
- Ra `HTTP 200 · BaseResponse<MedicalRecordResponse> · data: MedicalRecordResponse · record_id: integer · patient_id: integer · record_type: string · status: string · referral_diagnosis: string · initial_clinic_diagnosis: string · onset_duration_weeks: number · first_examination_at: string · outpatient_treatment_start_date: string · outpatient_treatment_end_date: string · insurance_treatment_outcome: string · family_history: string · family_history_details: string · treated_before_first_visit: boolean · full_name: string`
- Lỗi 1001, 1004

### A76

[MEDICAL_RECORDS_UPSERT_ACUTE_DIAGNOSIS](../../backend/API_SPECIFICATION.md#medical_records_upsert_acute_diagnosis) · `PUT /api/v1/acute-diagnosis`

Ghi chẩn đoán CAP.

- Vào `Thân JSON (UpsertAcuteDiagnosisRequest) · record_id: integer!`
- Ra `HTTP 200 · BaseResponse<AcuteDiagnosisResponse> · data: AcuteDiagnosisResponse · record_id: integer · record_type: string · hospitalized: boolean · diagnosed_anaphylactic_shock: boolean · diagnosed_anaphylaxis: boolean · diagnosed_severe_acute_urticaria: boolean · diagnosed_common_acute_urticaria: boolean · underlying_skin_disease_history: string · underlying_respiratory_disease_history: string · underlying_circulatory_disease_history: string · cardiovascular_history_details: string · chronic_gastrointestinal_history_details: string · underlying_gastrointestinal_disease_history: string · suspected_trigger_group: string · suspected_trigger_this_episode: boolean · suspected_trigger_name: string · history_type: string · previous_reaction: boolean · exposure_to_onset_duration: string · average_duration: string · time_since_last_episode: string · anaphylaxis_history_details: string · allergy_history_details: string · treated_for_current_episode: boolean · age_at_first_onset: integer · previous_acute_urticaria_episode_count: integer · comorbid_conditions: string`
- Lỗi 1001, 1004

### A77

[MEDICAL_RECORDS_UPSERT_ACUTE_EXAM_FINDINGS](../../backend/API_SPECIFICATION.md#medical_records_upsert_acute_exam_findings) · `PUT /api/v1/acute-exam-findings`

Ghi phần khám CAP.

- Vào `Thân JSON (UpsertAcuteExamFindingsRequest) · exam_id: string! · co_san_phu: boolean · co_anh_san_phu: boolean · trieu_chung_da_niem_mac: boolean · trieu_chung_da_ghi_ro: string · trieu_chung_ho_hap: boolean · trieu_chung_ho_hap_ghi_ro: string · trieu_chung_tuan_hoan: boolean · trieu_chung_tuan_hoan_ghi_ro: string · trieu_chung_tieu_hoa: boolean · trieu_chung_tieu_hoa_ghi_ro: string · so_lan_non: integer · trieu_chung_khac: string · respiratory_symptoms_vs_usual: string · cardiovascular_symptoms_vs_usual: string · gastrointestinal_symptoms_vs_usual: string`
- Ra `HTTP 200 · BaseResponse<AcuteExamFindingsResponse> · data: AcuteExamFindingsResponse · exam_id: integer · record_type: string · has_wheals: boolean · has_wheal_photos: boolean · trieu_chung_da_niem_mac: boolean · skin_symptoms: string · trieu_chung_ho_hap: boolean · respiratory_symptoms: string · trieu_chung_tuan_hoan: boolean · cardiovascular_symptoms: string · trieu_chung_tieu_hoa: boolean · gastrointestinal_symptoms: string · vomiting_count: integer · trieu_chung_khac: string · respiratory_symptoms_vs_usual: string · cardiovascular_symptoms_vs_usual: string · gastrointestinal_symptoms_vs_usual: string`
- Lỗi 1001, 1004

### A78

[MEDICAL_RECORDS_UPSERT_ALLERGY_CONTEXT](../../backend/API_SPECIFICATION.md#medical_records_upsert_allergy_context) · `PUT /api/v1/allergy-context`

Ghi yếu tố dị ứng.

- Vào `Thân JSON (UpsertAllergyContextRequest) · record_id: integer · suspected_food: string · food_exposure_duration: number · previous_food_reaction: boolean · food_history_type: string · food_history_details: string · suspected_medication: string · medication_exposure_duration: number · previous_medication_reaction: boolean · medication_history_type: string · medication_history_details: string · suspected_insect: string · insect_exposure_duration: number · previous_insect_reaction: boolean · insect_history_type: string · insect_history_details: string · other_suspected_trigger: string · other_symptom_duration: number · previous_other_trigger_reaction: boolean · other_trigger_history_type: string · other_trigger_history_details: string`
- Ra `HTTP 200 · BaseResponse<AllergyContextResponse> · data: AllergyContextResponse · record_id: integer · allergy_context_id: integer · suspected_food: string · food_exposure_duration: number · previous_food_reaction: boolean · food_history_type: string · food_history_details: string · suspected_medication: string · medication_exposure_duration: number · previous_medication_reaction: boolean · medication_history_type: string · medication_history_details: string · suspected_insect: string · insect_exposure_duration: number · previous_insect_reaction: boolean · insect_history_type: string · insect_history_details: string · other_suspected_trigger: string · other_symptom_duration: number · previous_other_trigger_reaction: boolean · other_trigger_history_type: string · other_trigger_history_details: string`
- Lỗi 1001, 1004

### A79

[MEDICAL_RECORDS_UPSERT_CHRONIC_DIAGNOSIS](../../backend/API_SPECIFICATION.md#medical_records_upsert_chronic_diagnosis) · `PUT /api/v1/chronic-diagnosis`

Ghi chẩn đoán MAN.

- Vào `Thân JSON (UpsertChronicDiagnosisRequest) · record_id: integer!`
- Ra `HTTP 200 · BaseResponse<ChronicDiagnosisResponse> · data: ChronicDiagnosisResponse · record_id: integer · record_type: string · primary_diagnosis: string · csu_subtype: string · dermographism: boolean · cholinergic_urticaria: boolean · cold_urticaria: boolean · adrenergic_urticaria: boolean · aquagenic_urticaria: boolean · solar_urticaria: boolean · other_inducible_urticaria: boolean · other_inducible_urticaria_details: string · disease_course_manifestation: string`
- Lỗi 1001, 1004

### A80

[MEDICAL_RECORDS_UPSERT_CHRONIC_EXAM_FINDINGS](../../backend/API_SPECIFICATION.md#medical_records_upsert_chronic_exam_findings) · `PUT /api/v1/chronic-exam-findings`

Ghi phần khám MAN.

- Vào `Thân JSON (UpsertChronicExamFindingsRequest) · exam_id: string! · hien_tai_co_san_phu: boolean · co_anh_san_phu: boolean · uu_the_ngau_nhien: boolean · thoi_gian_ton_tai_san_phu: string · trong_dot_co_phu_mach: boolean · hien_tai_co_phu_mach: boolean · co_anh_phu_mach: boolean · phu_vi_tri_mat: boolean · phu_vi_tri_moi: boolean · phu_vi_tri_luoi: boolean · phu_vi_tri_thanh_quan: boolean · phu_vi_tri_ban_tay_chan: boolean · phu_vi_tri_bo_phan_sinh_duc: boolean · phu_vi_tri_khac: boolean · phu_vi_tri_khac_ghi_ro: string · thoi_gian_ton_tai_phu_mach: string · diem_aas7: integer · chan_doan_tai_kham: string · wheal_locations: string · wheal_exacerbating_factors: string · wheal_occurrence_context: string · angioedema_episode_count: integer · angioedema_occurrence_context: string · severe_angioedema_hospitalization_count: integer · angioedema_duration_with_medication: string · angioedema_side: string · spontaneous_urticaria_duration_weeks: number · inducible_urticaria_predominant: boolean · inducible_urticaria_duration_weeks: number · equivalent_urticaria_pattern: boolean · urticaria_pattern_unknown: boolean · onset_order_relative_to_wheals: string · angioedema_within_last_week: boolean · occurrence_interval: string · other_facial_swelling: boolean · foot_swelling: boolean · hand_swelling: boolean · other_organ_abnormalities: boolean · other_organ_abnormality_details: string`
- Ra `HTTP 200 · BaseResponse<ChronicExamFindingsResponse> · data: ChronicExamFindingsResponse · exam_id: integer · record_type: string · currently_has_wheals: boolean · co_anh_san_phu: boolean · spontaneous_urticaria_predominant: boolean · thoi_gian_ton_tai_san_phu: string · angioedema_during_episode: boolean · currently_has_angioedema: boolean · co_anh_phu_mach: boolean · eyelid_swelling: boolean · lip_swelling: boolean · tongue_swelling: boolean · laryngeal_swelling: boolean · phu_vi_tri_ban_tay_chan: boolean · genital_swelling: boolean · swelling_at_other_sites: boolean · other_swelling_site_details: string · angioedema_duration_without_medication: string · aas7_score: integer · follow_up_diagnosis: string`
- Lỗi 1001, 1004

### A81

[MEDICAL_RECORDS_UPSERT_INFECTION_STATUS](../../backend/API_SPECIFICATION.md#medical_records_upsert_infection_status) · `PUT /api/v1/infection-status`

Ghi nhiễm trùng CAP.

- Vào `Thân JSON (UpsertInfectionStatusRequest) · record_id: integer · cough: boolean · sore_throat: boolean · sneezing: boolean · runny_nose: boolean · respiratory_symptom_duration: number · respiratory_symptom_interval: number · painful_urination: boolean · burning_urination: boolean · urinary_symptom_duration: number · urinary_symptom_interval: number · acne: boolean · skin_abscess: boolean · skin_symptom_duration: number · skin_symptom_interval: number · other_infection_details: string · other_symptom_duration: number · other_symptom_interval: number`
- Ra `HTTP 200 · BaseResponse<InfectionStatusResponse> · data: InfectionStatusResponse · record_id: integer · infection_status_id: integer · cough: boolean · sore_throat: boolean · sneezing: boolean · runny_nose: boolean · respiratory_symptom_duration: number · respiratory_symptom_interval: number · painful_urination: boolean · burning_urination: boolean · urinary_symptom_duration: number · urinary_symptom_interval: number · acne: boolean · skin_abscess: boolean · skin_symptom_duration: number · skin_symptom_interval: number · other_infection_details: string · other_symptom_duration: number · other_symptom_interval: number`
- Lỗi 1001, 1004

### A82

[MEDICAL_RECORDS_UPSERT_PREVIOUS_EPISODES](../../backend/API_SPECIFICATION.md#medical_records_upsert_previous_episodes) · `PUT /api/v1/previous-episodes`

Ghi đợt trước MAN.

- Vào `Thân JSON (UpsertPreviousEpisodesRequest) · record_id: integer · had_similar_previous_episodes: boolean · age_at_onset: integer · previous_episode_count: integer · episode_course: string · wheal_manifestation: boolean · angioedema_manifestation: boolean · other_manifestation_details: string · previous_hospitalization: string · hospitalization_count: integer · time_since_last_episode: number · previous_episode_course: string`
- Ra `HTTP 200 · BaseResponse<PreviousEpisodesResponse> · data: PreviousEpisodesResponse · record_id: integer · previous_episode_history_id: integer · had_similar_previous_episodes: boolean · age_at_onset: integer · previous_episode_count: integer · episode_course: string · wheal_manifestation: boolean · angioedema_manifestation: boolean · other_manifestation_details: string · previous_hospitalization: string · hospitalization_count: integer · time_since_last_episode: number · previous_episode_course: string`
- Lỗi 1001, 1004

### A83

[MEDICAL_RECORDS_UPSERT_SELF_HISTORY](../../backend/API_SPECIFICATION.md#medical_records_upsert_self_history) · `PUT /api/v1/self-history`

Ghi tiền sử cá nhân.

- Vào `Thân JSON (UpsertSelfHistoryRequest) · record_id: integer!`
- Ra `HTTP 201 · BaseResponse<SelfHistoryResponse> · data: SelfHistoryResponse · created: boolean · record_id: integer · personal_history_id: integer · atopic_history: string · atopic_dermatitis: boolean · asthma: boolean · allergic_rhinitis: boolean · other_atopic_condition: boolean · other_atopic_condition_details: string · thyroid_disease_history: boolean · thyroid_disease_details: string · autoimmune_disease_history: boolean · autoimmune_disease_details: string · allergy_history: string · drug_allergy: boolean · drug_allergy_details: string · food_allergy: boolean · food_allergy_details: string · other_allergen_allergy: boolean · other_allergen_allergy_details: string · anaphylaxis_history: boolean · anaphylaxis_history_details: string · chronic_infection_history: boolean · chronic_infection_history_details: string · other_disease_history: boolean · other_disease_history_details: string`
- Lỗi 1001, 1004

### A84

[UAS7_SCORE_CREATE_CYCLE](../../backend/API_SPECIFICATION.md#uas7_score_create_cycle) · `POST /api/v1/patients/{patient_id}/uas7-cycles`

Tạo chu kỳ không chồng lấn.

- Vào `path patient_id: string! · Thân JSON (CreateUas7CycleRequest) · start_date: string!`
- Ra `HTTP 201 · BaseResponse<Uas7CycleResponse> · data: Uas7CycleResponse · cycle_id: string · patient_id: string · start_date: string · end_date: string · cycle_status: string · eligible_day_count: integer · created_at: string · updated_at: string`
- Lỗi 1001, 1003, 1004, 1005

### A85

[UAS7_SCORE_CREATE_DAILY_SCORE](../../backend/API_SPECIFICATION.md#uas7_score_create_daily_score) · `POST /api/v1/uas7-scores`

Tạo điểm ngày, có thể phát sinh chu kỳ.

- Vào `Thân JSON (CreateUas7ScoreRequest) · record_id: integer · hss_score: integer · iss_score: integer · date: string · medication_adherence_status: string`
- Ra `HTTP 201 · BaseResponse<Uas7ScoreResponse> · data: Uas7ScoreResponse · uas7_id: string · record_id: string · cycle_id: string · hss_score: integer · iss_score: integer · total_score: integer · score_date: string · cycle_day_number: integer · daily_status: string · medication_adherence_status: string · created_at: string`
- Lỗi 1001, 1005

### A86

[UAS7_SCORE_GET_CYCLE](../../backend/API_SPECIFICATION.md#uas7_score_get_cycle) · `GET /api/v1/uas7-cycles/{id}`

Đọc chu kỳ và điểm ngày.

- Vào `path id: string!`
- Ra `HTTP 200 · BaseResponse<Uas7CycleDetailResponse> · data: Uas7CycleDetailResponse · cycle_id: string · patient_id: string · start_date: string · end_date: string · cycle_status: string · eligible_day_count: integer · created_at: string · logs: [Uas7ScoreResponse] (fields: uas7_id: string. record_id: string. cycle_id: string. hss_score: integer. iss_score: integer. total_score: integer. score_date: string. cycle_day_number: integer. daily_status: string. medication_adherence_status: string. created_at: string)`
- Lỗi 1003, 1004

### A87

[UAS7_SCORE_GET_ELIGIBILITY](../../backend/API_SPECIFICATION.md#uas7_score_get_eligibility) · `GET /api/v1/uas7-scores/eligibility`

Kiểm tra hồ sơ và chu kỳ hôm nay.

- Vào `—`
- Ra `HTTP 200 · BaseResponse<Uas7EligibilityResponse> · data: Uas7EligibilityResponse · is_eligible: boolean · active_record_id: string · active_cycle_id: string · current_day_in_cycle: integer · scored_today: boolean · today_score_id: string`
- Lỗi 1005

### A88

[UAS7_SCORE_LIST_CYCLES](../../backend/API_SPECIFICATION.md#uas7_score_list_cycles) · `GET /api/v1/patients/{patient_id}/uas7-cycles`

Liệt kê chu kỳ và số ngày hợp lệ.

- Vào `path patient_id: string!`
- Ra `HTTP 200 · BaseResponse<List<Uas7CycleResponse>>`
- Lỗi 1003, 1004

### A89

[UAS7_SCORE_LIST_PATIENT_SCORES](../../backend/API_SPECIFICATION.md#uas7_score_list_patient_scores) · `GET /api/v1/uas7-scores/patient/{patient_id}`

Tra cứu điểm theo ngày hoặc chu kỳ.

- Vào `path patient_id: string! · query from_date: string? · query to_date: string? · query cycle_id: string?`
- Ra `HTTP 200 · BaseResponse<List<Uas7ScoreResponse>>`
- Lỗi 1001, 1003, 1004

### A90

[UAS7_SCORE_UPDATE_CYCLE_STATUS](../../backend/API_SPECIFICATION.md#uas7_score_update_cycle_status) · `PUT /api/v1/uas7-cycles/{id}`

Kết thúc hoặc hủy chu kỳ đang mở.

- Vào `path id: string! · Thân JSON (UpdateUas7CycleStatusRequest) · cycle_status: string!`
- Ra `HTTP 200 · BaseResponse<Uas7CycleResponse> · data: Uas7CycleResponse · cycle_id: string · patient_id: string · start_date: string · end_date: string · cycle_status: string · eligible_day_count: integer · created_at: string · updated_at: string`
- Lỗi 1001, 1003, 1004

### A91

[UAS7_SCORE_UPDATE_DAILY_SCORE](../../backend/API_SPECIFICATION.md#uas7_score_update_daily_score) · `PUT /api/v1/uas7-scores/{uas7_score_id}`

Sửa điểm, giữ ngày và thứ tự.

- Vào `path uas7_score_id: integer! · Thân JSON (UpdateUas7DailyScoreRequest) · hss_score: integer · iss_score: integer · medication_adherence_status: string · daily_status: string`
- Ra `HTTP 200 · BaseResponse<Uas7DailyScoreResponse> · data: Uas7DailyScoreResponse · uas7_score_id: integer · cycle_id: integer · chronic_record_id: integer · patient_id: integer · score_date: string · cycle_day_number: integer · hss_score: integer · iss_score: integer · daily_uas_score: integer · medication_adherence_status: string · daily_status: string · updated_at: string`
- Lỗi 1001, 1003, 1004, 1012

### A92

[LAB_GET_LAB_RESULTS](../../backend/API_SPECIFICATION.md#lab_get_lab_results) · `GET /api/v1/lab-results`

Đọc xét nghiệm theo lượt.

- Vào `query exam_id: integer?`
- Ra `HTTP 200 · BaseResponse<LabResultResponse> · data: LabResultResponse · created: boolean`
- Lỗi 1001, 1003, 1004

### A93

[LAB_UPSERT_LAB_RESULTS](../../backend/API_SPECIFICATION.md#lab_upsert_lab_results) · `PUT /api/v1/lab-results`

Ghi xét nghiệm.

- Vào `Thân JSON (UpsertLabResultsRequest) · record_id: integer · exam_id: integer · wbc: number · crp: number · total_ige: number · other_tests: string · other_lab_notes: string · performed_at: string · lymphocytes: number · neutrophils: number · platelets: number · acute_tryptase: number · baseline_tryptase: number · autologous_serum_skin_test_result: string · anti_tpo_ige_result: string · basophil_activation_test_result: string · anti_il24_ige_result: string · ana_hep2_result: string · asst_wheal_diameter_mm: number · eosinophils: number · basophils: number · anti_tpo: number · tsh: number · ft4: number · ft3: number · esr_2h: number · esr_1h: number · thyroid_ultrasound: string`
- Ra `HTTP 201 · BaseResponse<LabResultResponse> · data: LabResultResponse · created: boolean`
- Lỗi 1001, 1004

### A94

[PRESCRIPTIONS_CREATE_PRESCRIPTIONS](../../backend/API_SPECIFICATION.md#prescriptions_create_prescriptions) · `POST /api/v1/prescriptions`

Tạo đơn có dòng thuốc.

- Vào `Thân JSON (CreatePrescriptionRequest) · record_id: integer · prescribed_date: string · prescription_status: string · treatment_notes: string · stop_medication_next_time: boolean · medications_to_stop_before_follow_up: string · items: array<PrescriptionItemRequest> · items[].medicine_id: string · items[].custom_medicine_name: string · items[].dosage: string · items[].duration: string · items[].treatment_plan_id: string`
- Ra `HTTP 201 · BaseResponse<PrescriptionResponse> · data: PrescriptionResponse · prescription_id: string · record_id: string · prescribed_date: string · prescription_status: string · treatment_notes: string · stop_medication_next_time: boolean · medications_to_stop_before_follow_up: string · created_at: string · updated_at: string · items: [PrescriptionItemResponse] (fields: prescription_item_id: string. medicine_id: string. medicine_name: string. custom_medicine_name: string. dosage: string. duration: string. treatment_plan_id: string)`
- Lỗi 1001, 1004

### A95

[PRESCRIPTIONS_GET_PRESCRIPTIONS](../../backend/API_SPECIFICATION.md#prescriptions_get_prescriptions) · `GET /api/v1/prescriptions`

Lọc đơn theo hồ sơ, trạng thái hoặc ngày.

- Vào `query record_id: integer? · query prescription_status: string? · query prescribed_from: string? · query prescribed_to: string? · query page: integer? · query page_size: integer?`
- Ra `HTTP 200 · BaseResponse<List<PrescriptionResponse>>`
- Lỗi 1001, 1003, 1004

### A96

[PRESCRIPTIONS_GET_STOP_MEDICATION](../../backend/API_SPECIFICATION.md#prescriptions_get_stop_medication) · `GET /api/v1/stop-instructions`

Đọc bảng ngừng thuốc.

- Vào `query prescription_id: integer?`
- Ra `HTTP 200 · BaseResponse<StopMedicationResponse> · data: StopMedicationResponse · prescription_id: string · stop_medication_next_time: boolean · instructions: [StopInstructionResponse] (fields: stop_instruction_id: string. medication_to_stop: string. stop_from_date: string. duration_off_days: integer. purpose: string. other_purpose_details: string)`
- Lỗi 1001, 1003, 1004

### A97

[PRESCRIPTIONS_UPDATE_PRESCRIPTION](../../backend/API_SPECIFICATION.md#prescriptions_update_prescription) · `PUT /api/v1/prescriptions/{prescription_id}`

Sửa đơn, thay dòng nếu gửi items.

- Vào `path prescription_id: integer! · Thân JSON (UpdatePrescriptionRequest) · prescription_status: string · treatment_notes: string · stop_medication_next_time: boolean · medications_to_stop_before_follow_up: string · items: array<PrescriptionItemRequest> · items[].medicine_id: string · items[].custom_medicine_name: string · items[].dosage: string · items[].duration: string · items[].treatment_plan_id: string`
- Ra `HTTP 200 · BaseResponse<PrescriptionResponse> · data: PrescriptionResponse · prescription_id: string · record_id: string · prescribed_date: string · prescription_status: string · treatment_notes: string · stop_medication_next_time: boolean · medications_to_stop_before_follow_up: string · created_at: string · updated_at: string · items: [PrescriptionItemResponse] (fields: prescription_item_id: string. medicine_id: string. medicine_name: string. custom_medicine_name: string. dosage: string. duration: string. treatment_plan_id: string)`
- Lỗi 1001, 1004

### A98

[PRESCRIPTIONS_UPSERT_STOP_MEDICATION](../../backend/API_SPECIFICATION.md#prescriptions_upsert_stop_medication) · `PUT /api/v1/stop-instructions`

Thay danh sách hướng dẫn.

- Vào `Thân JSON (UpsertStopMedicationRequest) · prescription_id: integer · instructions: array<StopInstructionRequest> · instructions[].medication_to_stop: string · instructions[].stop_from_date: string · instructions[].duration_off_days: integer · instructions[].purpose: string · instructions[].other_purpose_details: string`
- Ra `HTTP 200 · BaseResponse<StopMedicationResponse> · data: StopMedicationResponse · prescription_id: string · stop_medication_next_time: boolean · instructions: [StopInstructionResponse] (fields: stop_instruction_id: string. medication_to_stop: string. stop_from_date: string. duration_off_days: integer. purpose: string. other_purpose_details: string)`
- Lỗi 1001, 1004

### A99

[MEDIA_CREATE_ATTACHMENT](../../backend/API_SPECIFICATION.md#media_create_attachment) · `POST /api/v1/attachments`

Lưu tệp rồi ghi siêu dữ liệu.

- Vào `query file: tệp (MultipartFile)? · query record_id: string? · query purpose_category: string? · query file_description: string?`
- Ra `HTTP 201 · BaseResponse<AttachmentResponse> · data: AttachmentResponse · attachment_id: integer · record_id: integer · original_file_name: string · file_url: string · file_format: string · media_type: string · file_size_bytes: integer · purpose_category: string · file_description: string · created_at: string`
- Lỗi 1001, 1003, 1004, 1009, 1010, 1012

### A100

[MEDIA_DELETE_ATTACHMENT](../../backend/API_SPECIFICATION.md#media_delete_attachment) · `DELETE /api/v1/attachments/{attachment_id}`

Xóa tệp chưa bị tham chiếu.

- Vào `path attachment_id: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1003, 1004, 1005, 1012

### A101

[MEDIA_GET_ATTACHMENTS](../../backend/API_SPECIFICATION.md#media_get_attachments) · `GET /api/v1/attachments`

Đọc tệp và cấp lại URL.

- Vào `query record_id: string?`
- Ra `HTTP 200 · BaseResponse<List<AttachmentResponse>>`
- Lỗi 1001, 1003, 1004, 1012

### A102

[MEDIA_DOWNLOAD_LOCAL_FILE](../../backend/API_SPECIFICATION.md#media_download_local_file) · `GET /api/v1/files/attachments/{file_name}`

Tải trực tiếp qua URL ký cục bộ.

- Vào `path file_name: string! · query expires: string! khi kiểm chữ ký · query signature: string! khi kiểm chữ ký`
- Ra `HTTP 200 · binary`
- Lỗi 1003, 1004

### A103

[LESION_CREATE_LESION_EPISODE](../../backend/API_SPECIFICATION.md#lesion_create_lesion_episode) · `POST /api/v1/lesion-episodes`

Tạo đợt của bệnh nhân.

- Vào `Thân JSON (CreateLesionEpisodeRequest) · chronic_record_id: string · lesion_episode_name: string · onset_at: string · occurrence_context: string · other_occurrence_context: string · medication_used_near_onset: string · medication_duration_before_onset: string · time_unit: string · episode_details: string`
- Ra `HTTP 201 · BaseResponse<LesionEpisodeResponse> · data: LesionEpisodeResponse · episode_id: integer · patient_id: integer · chronic_record_id: integer · lesion_episode_name: string · onset_at: string · occurrence_context: string · other_occurrence_context: string · medication_used_near_onset: string · medication_duration_before_onset: string · time_unit: string · episode_details: string · created_at: string`
- Lỗi 1001, 1003, 1004, 1005

### A104

[LESION_CREATE_LESION_LOCATION](../../backend/API_SPECIFICATION.md#lesion_create_lesion_location) · `POST /api/v1/lesion-locations`

Thêm vị trí vào đợt.

- Vào `Thân JSON (CreateLesionLocationRequest) · episode_id: string · body_location: string · onset_at: string · related_medicine_name: string · medication_duration_before_onset: string · occurrence_context: string · other_occurrence_context: string · time_unit: string`
- Ra `HTTP 201 · BaseResponse<LesionLocationResponse> · data: LesionLocationResponse · location_id: integer · episode_id: integer · body_location: string · onset_at: string · related_medicine_name: string · medication_duration_before_onset: string · occurrence_context: string · other_occurrence_context: string · time_unit: string · created_at: string`
- Lỗi 1001, 1004

### A105

[LESION_CREATE_LESION_PHOTO](../../backend/API_SPECIFICATION.md#lesion_create_lesion_photo) · `POST /api/v1/lesion-photos`

Gắn tệp ảnh vào đợt hoặc vị trí.

- Vào `Thân JSON (CreateLesionPhotoRequest) · attachment_id: string · episode_id: string · location_id: string · captured_at: string · progression_stage: string · diem_ngua_nrs: number · diem_dau_nrs: number · diem_bong_rat_nrs: number · wheal_count: number · local_auas_index: number · photo_url: string`
- Ra `HTTP 201 · BaseResponse<LesionPhotoResponse> · data: LesionPhotoResponse · photo_id: integer · attachment_id: integer · episode_id: integer · location_id: integer · captured_at: string · progression_stage: string · diem_ngua_nrs: integer · diem_dau_nrs: integer · diem_bong_rat_nrs: integer · wheal_count: integer · local_auas_index: number · photo_url: string · created_at: string · attachment: AttachmentLink`
- Lỗi 1001, 1003, 1004

### A106

[LESION_DELETE_LESION_EPISODE](../../backend/API_SPECIFICATION.md#lesion_delete_lesion_episode) · `DELETE /api/v1/lesion-episodes/{lesion_episode_id}`

Xóa đợt không còn dữ liệu con.

- Vào `path lesion_episode_id: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1003, 1004, 1005

### A107

[LESION_DELETE_LESION_LOCATION](../../backend/API_SPECIFICATION.md#lesion_delete_lesion_location) · `DELETE /api/v1/lesion-locations/{lesion_location_id}`

Xóa vị trí không còn ảnh.

- Vào `path lesion_location_id: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1004, 1005

### A108

[LESION_DELETE_LESION_PHOTO](../../backend/API_SPECIFICATION.md#lesion_delete_lesion_photo) · `DELETE /api/v1/lesion-photos/{photo_id}`

Xóa liên kết ảnh.

- Vào `path photo_id: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1003, 1004

### A109

[LESION_EDIT_LESION_EPISODE](../../backend/API_SPECIFICATION.md#lesion_edit_lesion_episode) · `PUT /api/v1/lesion-episodes/{lesion_episode_id}`

Sửa đợt.

- Vào `path lesion_episode_id: string! · Thân JSON (UpdateLesionEpisodeRequest) · lesion_episode_name: string · onset_at: string · occurrence_context: string · other_occurrence_context: string · medication_used_near_onset: string · medication_duration_before_onset: string · time_unit: string · episode_details: string`
- Ra `HTTP 200 · BaseResponse<LesionEpisodeResponse> · data: LesionEpisodeResponse · episode_id: integer · patient_id: integer · chronic_record_id: integer · lesion_episode_name: string · onset_at: string · occurrence_context: string · other_occurrence_context: string · medication_used_near_onset: string · medication_duration_before_onset: string · time_unit: string · episode_details: string · created_at: string`
- Lỗi 1001, 1003, 1004

### A110

[LESION_EDIT_LESION_LOCATION](../../backend/API_SPECIFICATION.md#lesion_edit_lesion_location) · `PUT /api/v1/lesion-locations/{lesion_location_id}`

Sửa vị trí.

- Vào `path lesion_location_id: string! · Thân JSON (UpdateLesionLocationRequest) · body_location: string · onset_at: string · related_medicine_name: string · medication_duration_before_onset: string · occurrence_context: string · other_occurrence_context: string · time_unit: string`
- Ra `HTTP 200 · BaseResponse<LesionLocationResponse> · data: LesionLocationResponse · location_id: integer · episode_id: integer · body_location: string · onset_at: string · related_medicine_name: string · medication_duration_before_onset: string · occurrence_context: string · other_occurrence_context: string · time_unit: string · created_at: string`
- Lỗi 1001, 1004

### A111

[LESION_EDIT_LESION_PHOTO](../../backend/API_SPECIFICATION.md#lesion_edit_lesion_photo) · `PUT /api/v1/lesion-photos/{photo_id}`

Sửa thuộc tính ảnh.

- Vào `path photo_id: string! · Thân JSON (UpdateLesionPhotoRequest) · captured_at: string · progression_stage: string · diem_ngua_nrs: number · diem_dau_nrs: number · diem_bong_rat_nrs: number · wheal_count: number · local_auas_index: number · photo_url: string`
- Ra `HTTP 200 · BaseResponse<LesionPhotoResponse> · data: LesionPhotoResponse · photo_id: integer · attachment_id: integer · episode_id: integer · location_id: integer · captured_at: string · progression_stage: string · diem_ngua_nrs: integer · diem_dau_nrs: integer · diem_bong_rat_nrs: integer · wheal_count: integer · local_auas_index: number · photo_url: string · created_at: string · attachment: AttachmentLink`
- Lỗi 1001, 1003, 1004

### A112

[LESION_GET_LESION_EPISODE](../../backend/API_SPECIFICATION.md#lesion_get_lesion_episode) · `GET /api/v1/lesion-episodes/{lesion_episode_id}`

Đọc đợt.

- Vào `path lesion_episode_id: string!`
- Ra `HTTP 200 · BaseResponse<LesionEpisodeResponse> · data: LesionEpisodeResponse · episode_id: integer · patient_id: integer · chronic_record_id: integer · lesion_episode_name: string · onset_at: string · occurrence_context: string · other_occurrence_context: string · medication_used_near_onset: string · medication_duration_before_onset: string · time_unit: string · episode_details: string · created_at: string`
- Lỗi 1001, 1003, 1004

### A113

[LESION_GET_LESION_LOCATIONS](../../backend/API_SPECIFICATION.md#lesion_get_lesion_locations) · `GET /api/v1/lesion-locations`

Đọc vị trí theo đợt.

- Vào `query episode_id: string?`
- Ra `HTTP 200 · BaseResponse<List<LesionLocationResponse>>`
- Lỗi 1001, 1004

### A114

[LESION_GET_LESION_PHOTOS](../../backend/API_SPECIFICATION.md#lesion_get_lesion_photos) · `GET /api/v1/lesion-photos`

Đọc ảnh theo vị trí hoặc đợt.

- Vào `query location_id: string? · query episode_id: string?`
- Ra `HTTP 200 · BaseResponse<List<LesionPhotoResponse>>`
- Lỗi 1001, 1004

### A115

[LESION_GET_MY_LESION_EPISODES](../../backend/API_SPECIFICATION.md#lesion_get_my_lesion_episodes) · `GET /api/v1/lesion-episodes`

Liệt kê đợt theo quyền.

- Vào `query chronic_record_id: string?`
- Ra `HTTP 200 · BaseResponse<List<LesionEpisodeResponse>>`
- Lỗi 1001, 1003, 1004

### A116

[TEST_TYPE_CREATE](../../backend/API_SPECIFICATION.md#test_type_create) · `POST /api/v1/test-types`

Tạo loại nghiệm pháp.

- Vào `Thân JSON (CreateTestTypeRequest) · test_type_name: string · procedure_method: string · standard_duration: number`
- Ra `HTTP 201 · BaseResponse<TestTypeResponse> · data: TestTypeResponse · test_type_id: integer · test_type_name: string · procedure_method: string · standard_duration: number`
- Lỗi 1001, 1005

### A117

[TEST_TYPE_DELETE](../../backend/API_SPECIFICATION.md#test_type_delete) · `DELETE /api/v1/test-types/{test_type_id}`

Xóa loại nghiệm pháp.

- Vào `path test_type_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1004, 1005

### A118

[TEST_TYPE_GET](../../backend/API_SPECIFICATION.md#test_type_get) · `GET /api/v1/test-types/{test_type_id}`

Đọc loại nghiệm pháp.

- Vào `path test_type_id: integer!`
- Ra `HTTP 200 · BaseResponse<TestTypeResponse> · data: TestTypeResponse · test_type_id: integer · test_type_name: string · procedure_method: string · standard_duration: number`
- Lỗi 1001, 1004

### A119

[TEST_TYPE_LIST](../../backend/API_SPECIFICATION.md#test_type_list) · `GET /api/v1/test-types`

Danh sách loại theo ID.

- Vào `—`
- Ra `HTTP 200 · BaseResponse<List<TestTypeResponse>>`
- Lỗi xem hợp đồng

### A120

[TEST_TYPE_UPDATE](../../backend/API_SPECIFICATION.md#test_type_update) · `PUT /api/v1/test-types/{test_type_id}`

Sửa loại nghiệm pháp.

- Vào `path test_type_id: integer! · Thân JSON (UpdateTestTypeRequest) · test_type_name: string · procedure_method: string · standard_duration: number`
- Ra `HTTP 200 · BaseResponse<TestTypeResponse> · data: TestTypeResponse · test_type_id: integer · test_type_name: string · procedure_method: string · standard_duration: number`
- Lỗi 1001, 1004, 1005

### A121

[STIM_TEST_RESULTS_BULK_CREATE](../../backend/API_SPECIFICATION.md#stim_test_results_bulk_create) · `POST /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session/results`

Thêm nhiều kết quả vào phiên.

- Vào `path record_id: integer! · path exam_id: integer! · Thân JSON (CreateStimulationTestResultsRequest) · items: array<StimulationTestResultInput> · items[].test_type_id: integer · items[].result: string · items[].other_trigger_name: string · items[].numeric_threshold: number · items[].text_threshold: string · items[].unit: string · items[].itch_nrs_score: integer · items[].pain_nrs_score: integer · items[].burning_nrs_score: integer`
- Ra `HTTP 201 · BaseResponse<List<StimulationTestResultResponse>>`
- Lỗi 1001, 1003, 1004

### A122

[STIM_TEST_RESULT_DELETE](../../backend/API_SPECIFICATION.md#stim_test_result_delete) · `DELETE /api/v1/stimulation-test-results/{stimulation_test_result_id}`

Xóa kết quả.

- Vào `path stimulation_test_result_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1003, 1004

### A123

[STIM_TEST_RESULT_UPDATE](../../backend/API_SPECIFICATION.md#stim_test_result_update) · `PUT /api/v1/stimulation-test-results/{stimulation_test_result_id}`

Sửa kết quả.

- Vào `path stimulation_test_result_id: integer! · Thân JSON (UpdateStimulationTestResultRequest) · test_type_id: integer · result: string · other_trigger_name: string · numeric_threshold: number · text_threshold: string · unit: string · itch_nrs_score: integer · pain_nrs_score: integer · burning_nrs_score: integer`
- Ra `HTTP 200 · BaseResponse<StimulationTestResultResponse> · data: StimulationTestResultResponse · stimulation_test_result_id: integer · stimulation_test_session_id: integer · test_type_id: integer · test_type_name: string · result: string · other_trigger_name: string · numeric_threshold: number · text_threshold: string · unit: string · itch_nrs_score: integer · pain_nrs_score: integer · burning_nrs_score: integer`
- Lỗi 1001, 1003, 1004

### A124

[STIM_TEST_SESSION_GET](../../backend/API_SPECIFICATION.md#stim_test_session_get) · `GET /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session`

Đọc phiên và kết quả MAN.

- Vào `path record_id: integer! · path exam_id: integer!`
- Ra `HTTP 200 · BaseResponse<StimulationTestSessionDetailResponse> · data: StimulationTestSessionDetailResponse · stimulation_test_session_id: integer · exam_id: integer · antihistamine_discontinued: boolean · antihistamine_discontinuation_days: integer · corticosteroid_discontinued: boolean · corticosteroid_discontinuation_days: integer · results: [StimulationTestResultResponse] (fields: stimulation_test_result_id: integer. stimulation_test_session_id: integer. test_type_id: integer. test_type_name: string. result: string. other_trigger_name: string. numeric_threshold: number. text_threshold: string. unit: string. itch_nrs_score: integer. pain_nrs_score: integer. burning_nrs_score: integer)`
- Lỗi 1001, 1003, 1004

### A125

[STIM_TEST_SESSION_UPSERT](../../backend/API_SPECIFICATION.md#stim_test_session_upsert) · `PUT /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session`

Ghi thông tin ngừng thuốc của phiên.

- Vào `path record_id: integer! · path exam_id: integer! · Thân JSON (UpsertStimulationTestSessionRequest) · antihistamine_discontinued: boolean · antihistamine_discontinuation_days: integer · corticosteroid_discontinued: boolean · corticosteroid_discontinuation_days: integer`
- Ra `HTTP 200 · BaseResponse<StimulationTestSessionResponse> · data: StimulationTestSessionResponse · stimulation_test_session_id: integer · exam_id: integer · antihistamine_discontinued: boolean · antihistamine_discontinuation_days: integer · corticosteroid_discontinued: boolean · corticosteroid_discontinuation_days: integer`
- Lỗi 1001, 1003, 1004

### A126

[MEDICINE_CREATE](../../backend/API_SPECIFICATION.md#medicine_create) · `POST /api/v1/medicines`

Tạo thuốc.

- Vào `Thân JSON (CreateMedicineRequest) · medicine_id: string · medicine_name: string · active_ingredient: string · treatment_group: string`
- Ra `HTTP 201 · BaseResponse<MedicineResponse> · data: MedicineResponse · medicine_id: string · medicine_name: string · active_ingredient: string · treatment_group: string · created_at: string · updated_at: string`
- Lỗi 1001, 1005

### A127

[MEDICINE_DELETE](../../backend/API_SPECIFICATION.md#medicine_delete) · `DELETE /api/v1/medicines/{medicine_id}`

Xóa thuốc.

- Vào `path medicine_id: string!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1004, 1005

### A128

[MEDICINE_GET](../../backend/API_SPECIFICATION.md#medicine_get) · `GET /api/v1/medicines/{medicine_id}`

Đọc thuốc.

- Vào `path medicine_id: string!`
- Ra `HTTP 200 · BaseResponse<MedicineResponse> · data: MedicineResponse · medicine_id: string · medicine_name: string · active_ingredient: string · treatment_group: string · created_at: string · updated_at: string`
- Lỗi 1001, 1004

### A129

[MEDICINE_LIST](../../backend/API_SPECIFICATION.md#medicine_list) · `GET /api/v1/medicines`

Lọc thuốc theo nhóm.

- Vào `query treatment_group: string?`
- Ra `HTTP 200 · BaseResponse<List<MedicineResponse>>`
- Lỗi 1001

### A130

[MEDICINE_UPDATE](../../backend/API_SPECIFICATION.md#medicine_update) · `PUT /api/v1/medicines/{medicine_id}`

Sửa thuốc.

- Vào `path medicine_id: string! · Thân JSON (UpdateMedicineRequest) · medicine_name: string · active_ingredient: string · treatment_group: string`
- Ra `HTTP 200 · BaseResponse<MedicineResponse> · data: MedicineResponse · medicine_id: string · medicine_name: string · active_ingredient: string · treatment_group: string · created_at: string · updated_at: string`
- Lỗi 1001, 1004

### A131

[WHEAL_CREATE](../../backend/API_SPECIFICATION.md#wheal_create) · `POST /api/v1/wheal-characteristics`

Tạo đặc điểm sẩn.

- Vào `Thân JSON (CreateWhealCharacteristicRequest) · characteristic_name: string · description: string`
- Ra `HTTP 201 · BaseResponse<WhealCharacteristicResponse> · data: WhealCharacteristicResponse · wheal_characteristic_id: integer · characteristic_name: string · description: string`
- Lỗi 1001, 1005

### A132

[WHEAL_DELETE](../../backend/API_SPECIFICATION.md#wheal_delete) · `DELETE /api/v1/wheal-characteristics/{characteristic_id}`

Xóa đặc điểm chưa dùng.

- Vào `path characteristic_id: integer!`
- Ra `HTTP 200 · BaseResponse<Void> · data: không có nội dung (Void)`
- Lỗi 1001, 1004, 1005

### A133

[WHEAL_LIST](../../backend/API_SPECIFICATION.md#wheal_list) · `GET /api/v1/wheal-characteristics`

Liệt kê đặc điểm sẩn.

- Vào `—`
- Ra `HTTP 200 · BaseResponse<List<WhealCharacteristicResponse>>`
- Lỗi xem hợp đồng

### A134

[WHEAL_UPDATE](../../backend/API_SPECIFICATION.md#wheal_update) · `PUT /api/v1/wheal-characteristics/{characteristic_id}`

Sửa đặc điểm sẩn.

- Vào `path characteristic_id: integer! · Thân JSON (UpdateWhealCharacteristicRequest) · characteristic_name: string · description: string`
- Ra `HTTP 200 · BaseResponse<WhealCharacteristicResponse> · data: WhealCharacteristicResponse · wheal_characteristic_id: integer · characteristic_name: string · description: string`
- Lỗi 1001, 1004, 1005

### A135

`POST /api/v1/aas7-scores` · [AAS7_SCORE_CREATE_DAILY_SCORE](../../backend/API_SPECIFICATION.md#aas7_score_create_daily_score) · Nhật ký AAS7 (phù mạch) · (F47)

- Vào `Thân JSON (CreateAasScoreRequest) · record_id: integer · date: string (YYYY-MM-DD) · has_swelling_episode: boolean! · onset_at: string · discomfort_level: integer (0–3) · activity_limitation: integer (0–3) · appearance_impact: integer (0–3) · overall_severity: integer (0–3)`
- Ra `HTTP 201 · BaseResponse<AasScoreResponse> · data: AasScoreResponse · aas_id: integer · patient_id: integer · record_id: integer | null · tracking_date: string · has_swelling_episode: boolean · onset_at: string | null · discomfort_level: integer | null · activity_limitation: integer | null · appearance_impact: integer | null · overall_severity: integer | null · daily_aas_score: integer (0–12) · updated_at: string`
- Lỗi 1001, 1003, 1005

### A136

`GET /api/v1/aas7-scores/patient/{patient_id}` · [AAS7_SCORE_LIST_PATIENT_SCORES](../../backend/API_SPECIFICATION.md#aas7_score_list_patient_scores) · Nhật ký AAS7 (phù mạch) · (F47)

- Vào `path patient_id: integer! · query from_date: string? · query to_date: string?`
- Ra `HTTP 200 · BaseResponse<List<Aas7DailyScoreResponse>> · data: Aas7DailyScoreResponse[] · aas7_score_id: integer · patient_id: integer · chronic_record_id: integer | null · tracking_date: string · has_swelling_episode: boolean · onset_time: string | null · discomfort_level: integer | null · activity_limitation: integer | null · appearance_impact: integer | null · overall_severity: integer | null · daily_aas_score: integer (0–12) · updated_at: string`
- Lỗi 1001, 1003

### A137

`PUT /api/v1/aas7-scores/{aas7_score_id}` · [AAS7_SCORE_UPDATE_DAILY_SCORE](../../backend/API_SPECIFICATION.md#aas7_score_update_daily_score) · Nhật ký AAS7 (phù mạch) · (F47)

- Vào `path aas7_score_id: integer! · Thân JSON (UpdateAasScoreRequest) · has_swelling_episode: boolean · onset_at: string · discomfort_level: integer (0–3) · activity_limitation: integer (0–3) · appearance_impact: integer (0–3) · overall_severity: integer (0–3)`
- Ra `HTTP 200 · BaseResponse<AasScoreResponse> · data: AasScoreResponse · aas_id: integer · patient_id: integer · record_id: integer | null · tracking_date: string · has_swelling_episode: boolean · onset_at: string | null · discomfort_level: integer | null · activity_limitation: integer | null · appearance_impact: integer | null · overall_severity: integer | null · daily_aas_score: integer (0–12) · updated_at: string`
- Lỗi 1001, 1003, 1004

## Bổ sung từ mã nguồn backend chưa có trong API_SPECIFICATION.md (commit `69d5562`)

Đồng bộ từ `anhhoangtrung05/DrMayDayBackend` nhánh `main` (`69d5562`, ngày 21/12/2026) và đối chiếu chéo với [API Design - IT4788 - IT1 CT3.xlsx](../API%20Design%20-%20IT4788%20-%20IT1%20CT3.xlsx) (20/12/2026). Các mục dưới đây đã có trong mã nguồn Java nhưng **chưa được cập nhật vào `backend/API_SPECIFICATION.md`** ([KT11](gap-analysis.md#đối-chiếu-kỹ-thuật-bổ-sung)). Chưa mở rộng phạm vi mobile F01–39 trước khi hợp đồng chính thức được đồng bộ.

### Trường, tham số và hành vi bổ sung trên A01–137 hiện có

| API | Thay đổi trong mã nguồn `69d5562` |
| --- | --- |
| A06 | `RegisterPatientRequest` nhận thêm `his_code: string` tùy chọn (`@Size(max = 50)`). Theo JavaDoc backend, đây chỉ là placeholder để kiểm tra độ dài và **chưa lưu DB / chưa xác minh HIS** — mobile không hiển thị hay gửi trường chưa lưu. |
| A12, A13, A16, A21, A29 | `PersonProfileResponse` bổ sung `avatar_url: string \| null` (migration `V3__add_person_avatar.sql`). |
| A60, A72 | `CreateExamRequest` và `UpdateExamRequest` nhận thêm `status: "draft" \| "completed"` tùy chọn; `ExamResponse` trả `status`. A60 tự tạo dòng khám CAP/MAN kèm phiên khám. Đặt/đổi `follow_up_date` tự ghi thông báo `appointment` vào `thongbao` (`50007e6`). |
| A65, A66, A70 | `ExamDetailResponse`, `ExamSummaryResponse`, `ExamHistoryResponse` bổ sung `status: "draft" \| "completed"`. A66 và A70 nhận thêm query `status` tùy chọn. A70 đã bảo vệ trường hợp `doctor_id`/`clinic_id` null. |
| A69, A71, A75 | `MedicalRecordResponse` bổ sung `template_id: string \| null` (luôn serialize kể cả null). **A71 (`4cd2c9c`)**: mở `@PreAuthorize` thêm vai trò `PATIENT` (`hasAnyRole('ADMIN','DOCTOR','PATIENT')`), luôn giới hạn theo `person_id` của bệnh nhân đăng nhập; gửi `patient_id` khác trả 403/1003 (`CANNOT_ACCESS_ANOTHER_USER_DATA`). |
| A92, A93 | **A92 (`bf14389`)**: sửa kiểm tra quyền sở hữu kết quả cận lâm sàng của bệnh nhân theo `person_id` (thay vì `account_id`) và áp dụng cho cả `PATIENT` lẫn `BENH_NHAN`. **A93 (`50007e6`)**: tạo/cập nhật kết quả xét nghiệm tự ghi thông báo `lab_result` (`reference_id = exam_id`). |
| A94, A95, A97 | **A94 (`4a211f6`)**: khôi phục `exam_id` **bắt buộc** (chấp nhận alias `phien_kham_id`) trên `CreatePrescriptionRequest`, ánh xạ cột `donthuoc.ma_phien_kham`, kiểm tra phiên thuộc `record_id` (sai trả 404/1004 `EXAM_NOT_FOUND`), và trả `exam_id` trong `PrescriptionResponse`; tạo đơn tự ghi thông báo `general` (`50007e6`). **A95 (`2a7111e`)**: khôi phục query `exam_id` tùy chọn (dùng độc lập như bộ lọc; bệnh nhân lọc theo `exam_id` của người khác trả 403/1003; `exam_id` không tồn tại trả mảng rỗng). |
| A102 | `LocalFileController` đổi prefix gốc thành `/api/v1/files` (giữ nguyên `/api/v1/files/attachments/{file_name}` ký HMAC và bổ sung `/api/v1/files/avatars/{file_name}`). MinIO trả presigned URL. |
| A129 | Query `treatment_group` khai báo 5 giá trị Swagger enum: `Khang histamine H1 TH2`, `Sinh hoc/dich`, `Uc che mien dich`, `Corticosteroid toan than`, `Khac`. |

### 32 endpoint mới trong mã nguồn `69d5562`

Mã tra cứu nội bộ (`B*`, `AV*`, `DP*`, `CL*`, `N*`, `FB*`, `AI*`) khớp với `mobile/src/core/http/contracts/registry.ts` cho các endpoint phục vụ luồng Bệnh nhân (N) và Bác sĩ (B).

| Mã | Nhóm | Phương thức và đường dẫn | Quyền (`@PreAuthorize` / SecurityConfig) | Chức năng |
| --- | --- | --- | --- | --- |
| `B01` | Pre-Visit Report (B.9) | `GET /api/v1/exams/{exam_id}/pre-visit-report` | `hasAnyRole('PATIENT','DOCTOR','ADMIN')` | F46 |
| `B02` | Pre-Visit Report (B.9) | `PUT /api/v1/exams/{exam_id}/pre-visit-report` | `hasAnyRole('PATIENT','BENH_NHAN')` | F46 |
| `AV01` | Profile Avatar | `PUT /api/v1/profile/avatar` (multipart `file`) | Bearer | F14 |
| `AV02` | Profile Avatar | `DELETE /api/v1/profile/avatar` | Bearer | F14 |
| `AV03` | Media Local | `GET /api/v1/files/avatars/{file_name}` | Công khai (URL ký HMAC) | F14 |
| `DP01` | Doctor Patient | `GET /api/v1/doctor/patients/search` (`q`, `page`, `page_size`) | `hasAnyRole('DOCTOR','NURSE')` | F50 |
| `DP02` | Doctor Patient | `GET /api/v1/doctor/patients/{patient_id}` | `hasAnyRole('DOCTOR','NURSE')` | F50, F51 |
| `CL01` | Activity Assessment | `GET /api/v1/activity-assessments` (`exam_id`) | `hasAnyRole('PATIENT','DOCTOR','NURSE','ADMIN')` | F48, F55 |
| `CL02` | Activity Assessment | `PUT /api/v1/activity-assessments` | `hasAnyRole('DOCTOR','ADMIN')` | F48, F55 |
| `CL03` | PROMS | `GET /api/v1/proms` (`exam_id`) | `hasAnyRole('PATIENT','DOCTOR','NURSE','ADMIN')` | F48, F55 |
| `CL04` | PROMS | `PUT /api/v1/proms` | `hasAnyRole('DOCTOR','ADMIN')` | F48, F55 |
| `N01` | Notification | `GET /api/v1/notifications` (`page`, `page_size`) — nhận thông báo tự động từ sự kiện lâm sàng (`appointment`, `lab_result`, `general`) và lịch nhắc tái khám 07:00 hằng ngày (`50007e6`) | Bearer | F49 |
| `N02` | Notification | `PUT /api/v1/notifications/{id}/read` | Bearer | F49 |
| `N03` | Notification | `DELETE /api/v1/notifications/{id}` | Bearer | F49 |
| `N04` | Notification | `POST /api/v1/notifications/token` (`fcm_token`, `device_type`) | Bearer | F49 |
| `FB01` | Form Template | `GET /api/v1/templates/{id}` | Bearer | F42, F43 |
| `FB05` | Form Template | `GET /api/v1/templates/all` (`is_active`, phân trang) | Bearer | F40–43 |
| `FB02` | Form Record | `POST /api/v1/medical_records` (`template_id` và `answers` tùy chọn từ `3a940fb`; gửi `answers` không có `template_id` trả 400 `ANSWER_INVALID`) | `hasAnyRole('ADMIN','BAC_SI','BENH_NHAN')` | F40, F42, F43 |
| `FB03` | Form Record | `GET /api/v1/medical_records/{id}/answers` | `hasAnyRole('ADMIN','BAC_SI','BENH_NHAN')` | F42, F43, F53 |
| `FB04` | Form Record | `PUT /api/v1/medical_records/{id}/answers` | `hasAnyRole('ADMIN','BAC_SI','BENH_NHAN')` | F42, F43 |
| `AI01` | Answer Image | `POST /api/v1/answer-images` | `hasAnyRole('PATIENT','DOCTOR','ADMIN')` | F41, F42, (F44) |
| `AI02` | Answer Image | `GET /api/v1/answer-images/{answer_id}` | `hasAnyRole('PATIENT','DOCTOR','ADMIN')` | F41, F42, (F44) |
| `AI03` | Answer Image | `DELETE /api/v1/answer-images/{id}` | `hasAnyRole('PATIENT','DOCTOR','ADMIN')` | F41, F42, (F44) |
| — | Form Template (Admin) | `POST /api/v1/templates`, `PUT/DELETE /api/v1/templates/{id}` | `hasRole('ADMIN')` | — |
| — | Form Section (Admin) | `POST /api/v1/templates/{template_id}/sections`, `PUT/DELETE /api/v1/templates/sections/{section_id}` | `hasRole('ADMIN')` | — |
| — | Form Question (Admin) | `POST /api/v1/templates/sections/{section_id}/questions`, `PUT/DELETE /api/v1/templates/questions/{question_id}` | `hasRole('ADMIN')` | — |

### Đối chiếu chéo với `docs/API Design - IT4788 - IT1 CT3.xlsx` (20/12/2026)

Workbook liệt kê 170 dòng (= 137 A01–137 + 32 endpoint mới + 1 alias `PUT /api/v1/medical-records/self-history`). Các điểm lệch giữa workbook (20/12/2026) và mã nguồn backend `69d5562` (21/12/2026):

| Mục trong workbook | Ghi trong workbook | Thực tế mã nguồn `69d5562` |
| --- | --- | --- |
| Sheet 1 mục 1 & 3 | Ghi Flyway `V1–V6` (dù ô C1–C2 nhắc `V7`) | Có `V1`–`V7` (`V7__seed_acute_self_report_template.sql`, mã `CAP_TU_KHAI`) |
| STT 6 (`AUTH_REGISTER_PATIENT`) | `his_code: string [O]` | Tùy chọn (`[X]`, placeholder `@Size(max = 50)`, chưa lưu DB) |
| STT 56 (`MEDICAL_RECORDS_LIST_MEDICAL_RECORDS` / A71) | `@PreAuthorize("hasAnyRole('ADMIN','DOCTOR')")` | Mở thêm `PATIENT` (`4cd2c9c`), tự lọc theo `person_id` của người gọi |
| STT 99 (`POST /api/v1/prescriptions` / A94) | Cột C bị dán nhầm DTO; cột D/M ghi không có `exam_id` (mâu thuẫn cột I/J) | `exam_id` bắt buộc (alias `phien_kham_id`), lưu `ma_phien_kham` và trả về trong response (`4a211f6`) |
| STT 100 (`GET /api/v1/prescriptions` / A95) | Cột H thiếu `exam_id`; cột I ghi tất cả bộ lọc `[O]`; cột M ghi không lọc `exam_id` | Có query `exam_id` tùy chọn, dùng độc lập được (`2a7111e`); tối thiểu 1 bộ lọc |
| STT 151 (`FORM_CREATE_RECORD`) | Ghi `patient_id` và `answers` `[O]` | `template_id` và `answers` tùy chọn (`3a940fb`); `patient_id` bỏ qua với `PATIENT` |
| STT 167–170 (Thông báo) | Chưa nêu luồng sinh thông báo | Tự ghi `thongbao` khi đặt/đổi ngày tái khám, cập nhật CLS, kê đơn mới và lịch nhắc 07:00 (`50007e6`); chưa gửi FCM push |
