# DrMayDay · Web Application cho Bác sĩ & Quản trị viên

Ứng dụng web (`drmayday-doctor-web`) phục vụ hai vai trò **Bác sĩ (`DOCTOR` / `bac_si`)** và **Quản trị viên (`ADMIN` / `admin`)** của phòng khám chuyên đề Mày đay, tách khỏi ứng dụng di động `mobile/` (dành riêng cho Bệnh nhân). Giao diện được xây dựng theo mẫu [docs/giao_dien_bac_si.html](../docs/giao_dien_bac_si.html) và hệ thống thiết kế [docs/DrMayDay-Mobile-UI.html](../docs/DrMayDay-Mobile-UI.html).

## Phân hệ chính

- **Xác thực & Tài khoản (`LoginView`, `AccountModal`)**: Đăng nhập, tự xoay vòng refresh token, quên/đặt lại mật khẩu (`A02` → `A07`, giới hạn gửi lại 45s), đăng xuất kể cả offline, xem/sửa hồ sơ cá nhân (`A12`/`A13`), đổi chi nhánh công tác (`A08`/`A09`), quản lý ảnh đại diện (`AV01`–`AV03`), đổi mật khẩu (`A01`). Chặn cứng tài khoản Bệnh nhân (hướng dẫn sử dụng app di động).
- **Không gian Bác sĩ (`DoctorWorkspaceApp`)**:
  - Danh sách & lọc hồ sơ bệnh án (`A71`), tìm kiếm bệnh nhân & tạo hồ sơ mới thường/theo biểu mẫu (`DP01`, `DP02`, `A61`, `FB02`, `FB05`).
  - **Tab A · Hành chính**: Trạng thái/xóa hồ sơ (`A75`, `A62`), thông tin HIS, biểu mẫu động & ảnh câu trả lời (`FB01`, `FB03`, `FB04`, `AI01`–`AI03`), lịch sử sàng lọc báo động đỏ (`A55`).
  - **Tab B · Chuyên môn (10 bước)**: Tạo/sửa/hoàn tất phiên khám (`A60`, `A65`, `A72`), Báo cáo trước tái khám B.9 (`B01`), khám lâm sàng & tổn thương (`A77`, `A80`, `A58`/`A63`/`A67`/`A74`), test kích thích CIndU (`A119`, `A121`–`A125`), hoạt động bệnh & PROMs & nhật ký UAS7/AAS7 (`CL01`–`CL04`, `A86`, `A88`, `A91`, `A136`), tiền sử & chẩn đoán (`A76`, `A78`, `A79`, `A81`–`A83`), sinh hiệu (`A59`, `A68`), cận lâm sàng (`A92`, `A93`), đơn thuốc & chỉ dẫn ngừng thuốc (`A94`–`A98`).
  - **Tab C · Tái khám**: Lịch hẹn tái khám tiếp theo, danh sách lần khám của bệnh án hiện tại (`A66`) và lịch sử khám xuyên các bệnh án của bệnh nhân (`A70`).
  - **Tab D · Ảnh**: Tệp đính kèm phòng khám (`A99`–`A101`) và thư viện ảnh tổn thương theo đợt của bệnh nhân có so sánh song song 2 ảnh (`A113`–`A115`).
  - Danh mục y khoa chỉ đọc (`A119`, `A129`, `A133`) và hộp thư thông báo (`N01`–`N03`).
- **Không gian Quản trị viên (`AdminWorkspaceApp`)**:
  - Tổng quan 4 chỉ số thật (`AdminOverviewSection`).
  - Quản lý Tài khoản & Nhân sự với wizard tạo 3 bước không trùng khi retry (`AdminUsersStaffSection`).
  - Quản lý Bệnh nhân (ẩn danh PII mặc định + mở PII có lý do) & Hồ sơ Người (`AdminPatientsPersonsSection`).
  - Quản lý Vai trò, Ma trận phân quyền theo nhóm & Danh mục Quyền (`AdminRolesSection`).
  - Quản lý Chi nhánh & Phòng khám (`AdminBranchesSection`).
  - Quản lý 3 Danh mục y khoa: Thuốc, Loại nghiệm pháp, Đặc điểm sẩn phù (`AdminCatalogsSection`).
  - Quản lý Biểu mẫu động (CRUD Biểu mẫu/Mục/Câu hỏi/Options, sắp xếp thứ tự, Xem trước theo đối tượng) (`AdminTemplatesSection`).

## Cài đặt và chạy

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

Mặc định ứng dụng chạy tại `http://localhost:5173` và gọi backend API tại `VITE_API_BASE_URL` (mặc định `http://localhost:8080`, đã được backend CORS cho phép với `http://localhost:*`).

## Kiểm tra build & test

```bash
npm run typecheck
npm run build
npm test
```
