# Ma trận quyền

[Nguồn và ký hiệu](frontend-specification.md) · Từng hàng có năm lớp. Mở route theo [danh mục](screen-inventory.md), hiện thành phần theo vai trò, bật hành động sau điều kiện F, giới hạn dữ liệu theo cột tài nguyên, rồi kiểm tra từng A theo [ma trận API](api-capability-matrix.md). Quyền hiển thị là quyết định sản phẩm. Server xác thực lại mọi yêu cầu. Không gán quyền vì biết ID.

| Màn | Hiện cho | Thành phần hoặc hành động | Dữ liệu | Request |
| --- | --- | --- | --- | --- |
| T | K | [F01](api-mapping.md#f01) Mở sàng lọc | Trước định danh, dữ liệu vừa nhập | [A54](api-capability-matrix.md#a54) |
| T | K | [F02](api-mapping.md#f02) Chọn dấu hiệu hoặc không có | Cục bộ theo phiên, không cấp quyền API | — |
| T | K | [F03](api-mapping.md#f03) Gửi phiên mới | Trước định danh, dữ liệu vừa nhập | [A56](api-capability-matrix.md#a56) |
| T | K | [F04](api-mapping.md#f04) Xác nhận và mở trình gọi | Trước định danh, dữ liệu vừa nhập | [A57](api-capability-matrix.md#a57) |
| L | N | [F05](api-mapping.md#f05) Gắn phiên vừa nhập | Phiên ẩn danh vừa nhập, chỉ N hiện tại | [A53](api-capability-matrix.md#a53) |
| L | K | [F06](api-mapping.md#f06) Đăng nhập | Trước định danh, dữ liệu vừa nhập | [A03](api-capability-matrix.md#a03) |
| A | N+B | [F07](api-mapping.md#f07) Khôi phục hoặc hết hạn | Tài khoản hiện tại, không nhận person_id ngoài phiên | [A05](api-capability-matrix.md#a05) |
| R | K | [F08](api-mapping.md#f08) Đăng ký | Trước định danh, dữ liệu vừa nhập | [A06](api-capability-matrix.md#a06) |
| F | K | [F09](api-mapping.md#f09) Xin mã và đặt lại | Trước định danh, dữ liệu vừa nhập | [A02](api-capability-matrix.md#a02) → [A07](api-capability-matrix.md#a07) |
| A | N+B | [F10](api-mapping.md#f10) Đổi mật khẩu | Tài khoản hiện tại, không nhận person_id ngoài phiên | [A01](api-capability-matrix.md#a01) |
| A | N+B | [F11](api-mapping.md#f11) Đăng xuất trực tuyến | Tài khoản hiện tại, không nhận person_id ngoài phiên | [A04](api-capability-matrix.md#a04) |
| A | N+B | [F12](api-mapping.md#f12) Thoát khi ngoại tuyến | Cục bộ theo phiên, không cấp quyền API | — |
| A | N+B | [F13](api-mapping.md#f13) Đọc bản lưu hồ sơ | Cục bộ theo phiên, không cấp quyền API | — |
| A | N+B | [F14](api-mapping.md#f14) Xem và sửa cá nhân (gồm avatar) | Tài khoản hiện tại, không nhận person_id ngoài phiên | [A12](api-capability-matrix.md#a12) → [A13](api-capability-matrix.md#a13) · `AV01–03` |
| A | N | [F15](api-mapping.md#f15) Bổ sung hành chính | Tài khoản hiện tại, không nhận person_id ngoài phiên | [A10](api-capability-matrix.md#a10) → [A11](api-capability-matrix.md#a11) |
| A | B | [F16](api-mapping.md#f16) Xem đơn vị của tôi | Tài khoản hiện tại, không nhận person_id ngoài phiên | [A08](api-capability-matrix.md#a08) |
| J | N | [F17](api-mapping.md#f17) Kiểm tra hôm nay | N đang đăng nhập, chỉ chu kỳ của mình | [A87](api-capability-matrix.md#a87) → [A86](api-capability-matrix.md#a86) |
| J W | N+B | [F18](api-mapping.md#f18) Xem chu kỳ cũ | N sở hữu chu kỳ, B chỉ đọc tại W | [A88](api-capability-matrix.md#a88) → [A86](api-capability-matrix.md#a86) |
| E | N | [F19](api-mapping.md#f19) Tạo điểm | N sở hữu chu kỳ | [A87](api-capability-matrix.md#a87) → [A85](api-capability-matrix.md#a85) |
| E | N | [F20](api-mapping.md#f20) Sửa hôm nay | N sở hữu chu kỳ | [A87](api-capability-matrix.md#a87) → [A86](api-capability-matrix.md#a86) → [A91](api-capability-matrix.md#a91) |
| H W | N+B | [F21](api-mapping.md#f21) Mở lịch sử | N tự thân hoặc B trong hồ sơ được phép | [A70](api-capability-matrix.md#a70) |
| D | B | [F22](api-mapping.md#f22) Lọc và phân trang | Kết quả do máy chủ cho B, không suy quyền ngoài trang | [A71](api-capability-matrix.md#a71) |
| W | B | [F23](api-mapping.md#f23) Xem và cập nhật chuyển tuyến | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A71](api-capability-matrix.md#a71) → [A75](api-capability-matrix.md#a75) |
| V | N+B | [F24](api-mapping.md#f24) Đọc lần khám | N tự thân hoặc B trong hồ sơ được phép | [A65](api-capability-matrix.md#a65) |
| X | B | [F25](api-mapping.md#f25) Tạo lượt | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A60](api-capability-matrix.md#a60) |
| X | B | [F26](api-mapping.md#f26) Sửa lượt và hẹn | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A65](api-capability-matrix.md#a65) → [A72](api-capability-matrix.md#a72) |
| V Y | B | [F27](api-mapping.md#f27) Đọc và thêm lần đo | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A68](api-capability-matrix.md#a68) → [A59](api-capability-matrix.md#a59) |
| V | B | [F28](api-mapping.md#f28) Xem nghiệm pháp | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A124](api-capability-matrix.md#a124) |
| Q | N+B | [F29](api-mapping.md#f29) Đọc đơn | N tự thân hoặc B trong hồ sơ được phép | [A95](api-capability-matrix.md#a95) |
| G | N+B | [F30](api-mapping.md#f30) Mở album | N tự thân hoặc B trong hồ sơ được phép | [A115](api-capability-matrix.md#a115) → [A113](api-capability-matrix.md#a113) → [A114](api-capability-matrix.md#a114) → [A101](api-capability-matrix.md#a101) → [A102](api-capability-matrix.md#a102) |
| G | N | [F31](api-mapping.md#f31) Tạo, sửa, xóa đợt và vị trí | N sở hữu đợt, vị trí và tệp cùng hồ sơ | [A103](api-capability-matrix.md#a103) → [A104](api-capability-matrix.md#a104) · [A106](api-capability-matrix.md#a106) · [A107](api-capability-matrix.md#a107) · [A109](api-capability-matrix.md#a109) · [A110](api-capability-matrix.md#a110) · [A112](api-capability-matrix.md#a112) |
| C | N | [F32](api-mapping.md#f32) Tải, gắn, sửa và xóa ảnh | N sở hữu đợt, vị trí và tệp cùng hồ sơ | [A99](api-capability-matrix.md#a99) → [A105](api-capability-matrix.md#a105) · [A100](api-capability-matrix.md#a100) · [A108](api-capability-matrix.md#a108) · [A111](api-capability-matrix.md#a111) |
| G | N+B | [F33](api-mapping.md#f33) Lọc và so sánh | Cục bộ theo phiên, không cấp quyền API | — |
| Q | N+B | [F34](api-mapping.md#f34) Xem chỉ dẫn ngừng thuốc | N tự thân hoặc B trong hồ sơ được phép | [A95](api-capability-matrix.md#a95) → [A96](api-capability-matrix.md#a96) |
| Z | B | [F35](api-mapping.md#f35) Lập đơn | Hồ sơ và lượt B được phép, kiểm tra mã cha và `exam_id` | [A129](api-capability-matrix.md#a129) → [A70](api-capability-matrix.md#a70) → [A94](api-capability-matrix.md#a94) |
| Z | B | [F36](api-mapping.md#f36) Sửa đơn | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A95](api-capability-matrix.md#a95) → [A97](api-capability-matrix.md#a97) |
| Z | B | [F37](api-mapping.md#f37) Thay bảng ngừng thuốc | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A96](api-capability-matrix.md#a96) → [A98](api-capability-matrix.md#a98) |
| O | B | [F38](api-mapping.md#f38) Ghi thông tin phiên test | Đúng bác sĩ phụ trách lượt MAN | [A65](api-capability-matrix.md#a65) → [A124](api-capability-matrix.md#a124) → [A125](api-capability-matrix.md#a125) |
| W | B | [F39](api-mapping.md#f39) Cập nhật tiền sử gia đình | Hồ sơ B được phép, kiểm tra mã cha và lượt nếu có | [A71](api-capability-matrix.md#a71) → [A75](api-capability-matrix.md#a75) |
| I | N | [F40](api-mapping.md#f40)–[F43](api-mapping.md#f43) Tự khai Bước 2–3 & `CAP_TU_KHAI` | Hồ sơ thuộc N hiện tại (`A71` tự lọc `person_id`) | `FB01–05`, `AI01–03`, [A71](api-capability-matrix.md#a71) |
| P | N+B | [F46](api-mapping.md#f46) Báo cáo trước tái khám B.9 | N nộp/sửa khi `locked=false`; B chỉ đọc theo `exam_id` | `B01` (N+B), `B02` (N) |
| J U W | N+B | [F47](api-mapping.md#f47) Nhật ký phù mạch AAS7 | N tạo/sửa điểm của mình; B chỉ đọc theo `patient_id` | [A136](api-capability-matrix.md#a136) (N+B), [A135](api-capability-matrix.md#a135) · [A137](api-capability-matrix.md#a137) (N) |
| K | N+B | [F48](api-mapping.md#f48) Hoạt động bệnh & PROMs | N và B đọc theo `exam_id` MAN; chỉ B ghi | `CL01`, `CL03` (N+B); `CL02`, `CL04` (B) |
| N | N+B | [F49](api-mapping.md#f49) Hộp thư thông báo & token thiết bị | Tài khoản hiện tại | `N01` → `N02` · `N03` · `N04` |
| S | B | [F50](api-mapping.md#f50)–[F51](api-mapping.md#f51) Tra cứu BN, hành chính & tạo hồ sơ | Danh bạ BN do máy chủ cấp cho `DOCTOR` | `DP01` → `DP02` → [A61](api-capability-matrix.md#a61) / `FB02` |
| X W | B | [F52](api-mapping.md#f52) Trạng thái phiên khám & hồ sơ | Hồ sơ và lượt B được phép | [A60](api-capability-matrix.md#a60) · [A72](api-capability-matrix.md#a72) · [A75](api-capability-matrix.md#a75) |
| B | B | [F53](api-mapping.md#f53) Chi tiết bệnh án, bản tự khai & bối cảnh/tiền sử | Hồ sơ B được phép | [A69](api-capability-matrix.md#a69), `FB03`, `AI02` → [A78](api-capability-matrix.md#a78) · [A81](api-capability-matrix.md#a81) · [A82](api-capability-matrix.md#a82) · [A83](api-capability-matrix.md#a83) |
| O | B | [F54](api-mapping.md#f54) Thêm, sửa, xóa dòng kết quả test CIndU | Đúng bác sĩ phụ trách lượt MAN đã có phiên test | [A119](api-capability-matrix.md#a119) → [A121](api-capability-matrix.md#a121) · [A123](api-capability-matrix.md#a123) · [A122](api-capability-matrix.md#a122) |
| K | B | [F55](api-mapping.md#f55) Khám lâm sàng theo thể CAP/MAN | Lượt khám thuộc hồ sơ B được phép | [A65](api-capability-matrix.md#a65) → [A77](api-capability-matrix.md#a77) / [A80](api-capability-matrix.md#a80) |
| M | B | [F56](api-mapping.md#f56) Bảng tổn thương lặp CAP/MAN | Hồ sơ/lượt B được phép | [A133](api-capability-matrix.md#a133) → [A67](api-capability-matrix.md#a67) → [A58](api-capability-matrix.md#a58) · [A74](api-capability-matrix.md#a74) · [A63](api-capability-matrix.md#a63) |
| K | N+B | [F57](api-mapping.md#f57) Xem và ghi xét nghiệm CLS | N chỉ đọc kết quả của mình; B (`BAC_SI`) đọc và ghi | [A92](api-capability-matrix.md#a92) (N+B), [A93](api-capability-matrix.md#a93) (B) |
| B | B | [F58](api-mapping.md#f58) Chẩn đoán xác định CAP/MAN | Hồ sơ B được phép | [A69](api-capability-matrix.md#a69) → [A76](api-capability-matrix.md#a76) / [A79](api-capability-matrix.md#a79) |
| H W | N+B | [F63](api-mapping.md#f63) Lịch sử phiên báo động đỏ | N chỉ xem phiên của mình; B xem theo bệnh nhân được phép | [A55](api-capability-matrix.md#a55) |

## Quy tắc từ chối

- K chỉ dùng phần công khai. L chỉ chạy F05 sau xác thực N. F07 thuộc vòng đời phiên toàn ứng dụng. F18 chia theo J cho N và W cho B. F21 chia theo H cho N và W cho B. F27 đọc tại V, thêm tại Y. F33 chỉ dùng ảnh đã được phép tải.
- N dùng PATIENT, B dùng DOCTOR. [UserPrincipal](../../backend/src/main/java/com/example/drmayday/common/security/UserPrincipal.java) còn ánh xạ benh_nhan và bac_si sang cặp authority tương ứng. Đây là bằng chứng implementation. A93/94/97/98 nêu BAC_SI, không tự cấp quyền theo nhãn hiển thị. Đối chiếu [LoginResponse.UserInfo](../../backend/src/main/java/com/example/drmayday/features/auth/dto/LoginResponse.java) với môi trường đích. Không rõ role hoặc is_active khác true thì không vào dữ liệu, cho đổi tài khoản.
- A70 dùng person_id theo MedicalRecordServiceImpl.checkPatientAccess và khóa bệnh nhân A15, không dùng user_id. A65/68 phải khớp lượt. A95/96 kiểm quan hệ đơn. A101/114 không gửi URL ký hoặc token tới đích tùy ý. Chưa có quy tắc B được thấy tất cả chi nhánh, không tự suy diễn.
- Các mục đang bị chặn/chưa hỗ trợ/chưa xác minh (`F44–45` phần nộp server, `F59`, `F60`, `F61`, `F62`) không có quyền UI hay request trong bản này. 403 xóa dữ liệu liên quan, đóng sheet và về cha an toàn. Khi refresh đổi vai trò, xóa cache và stack cũ trước khi dựng lại. Mọi phản hồi trễ của phiên cũ phải bị bỏ.
