# DrMayDay · Đặc tả nền tảng cho Frontend IT4788

**Phạm vi đã xác nhận:** 24 feature ở bảng dưới. Kho mã tại thời điểm khảo sát gồm `docs/` và `backend/`. Yêu cầu còn để trống framework mobile. Các hợp đồng ở giai đoạn này độc lập với Flutter, React Native và nền tảng native. Chỉ tiêu nghiệm thu là hai bản chạy trên điện thoại thật. [Bảng đối chiếu API](01-api-gap-and-mock-strategy.md) · [Phiên, cache, push và thiết bị](02-cross-cutting-concerns.md)

## Phạm vi và bản đồ màn hình

| Điểm vào | Điều hướng và quyền |
|---|---|
| Mở app để sàng lọc | Bước 0 công khai hoạt động ngay cả khi mất mạng. Chọn bất kỳ một trong bốn dấu hiệu → cảnh báo đỏ, hành động gọi có xác nhận, kết thúc luồng. Không chọn dấu hiệu → định danh hoặc tiếp tục phiên hợp lệ → chọn biểu hiện và thời gian → khai yếu tố nguy cơ. Luồng ghi ngưỡng **<6 tuần** và **≥6 tuần**, đúng 6 tuần vào nhánh mạn. |
| Trang bệnh nhân | Nhánh cấp → A.1–A.9. Nhánh mạn → B.1–B.8, hiện B.3/B.4 theo sẩn phù/phù mạch → nhật ký UAS, AAS hoặc cả hai. Tái khám → B.9–B.10. Từ lịch sử chọn một lần khám để xem dặn dò, đơn và xét nghiệm. Từ trang chủ cũng vào hồ sơ cá nhân, đợt tổn thương, ảnh hoặc hộp thư. |
| Trang bác sĩ | Tìm/chọn bệnh nhân → lịch sử → nhận hồ sơ hoặc tạo hồ sơ → chọn phiên đầu/tái khám. Bốn thẻ **A. Hành chính, B. Chuyên môn, D. Ảnh, C. Tái khám** theo tài liệu bác sĩ. Thẻ B đi từ lưu trữ qua §2–9. Lưu nháp từng bước, hoàn tất sau khi kiểm tra dữ liệu. A0 đọc kết quả từ §6. |
| Nhân viên và quản trị | SQL tạo `admin`, `bac_si`, `dieu_duong`, `benh_nhan`. Bác sĩ và bệnh nhân có luồng mobile riêng. Điều dưỡng chỉ thấy tác vụ phù hợp quyền thực. Lễ tân, trưởng khoa, giám đốc là vai trò nghiệp vụ trong slide, cần gán quyền thực trước khi mở màn. Quản trị tài khoản, hạ tầng và thiết kế mẫu là phạm vi **Web Admin** theo 1.pdf tr. 14–15. Mobile tiêu thụ dữ liệu dùng chung. |
| Mở từ thông báo | Kiểm tra phiên và chủ sở hữu → tải bản ghi từ API → mở đơn, kết quả hoặc lịch hẹn. Phiên hết hạn → đăng nhập, kiểm lại đích. Đích đã xóa → hộp thư. |

## Bảy tiêu chí nghiệm thu

| Dòng trong tieuchi.txt | Feature chịu trách nhiệm | Phép thử chấp nhận trên bản cài thật |
|---|---|---|
| 1 · iPhone thật | Toàn bộ, đặc biệt F01/F19/F21 | Cài bản ký, cold start, sàng lọc, đăng nhập, chụp ảnh, đưa về nền, mở lại từ push trên iPhone. |
| 2 · Android thật | Toàn bộ, đặc biệt F01/F19/F21 | Cài bản ký, lặp lại luồng trên Android, kiểm tra Back, quyền camera và quyền thông báo. |
| 3 · Đăng nhập | F01 | Dùng tài khoản hợp lệ của từng vai trò, kiểm tra trang đầu, tải dữ liệu đúng người và mở lại app. |
| 4 · Sai dữ liệu đăng nhập | F01/F02 | Thử rỗng, sai định dạng, sai mật khẩu, tài khoản không tồn tại/bị khóa. Hiện lỗi, không tạo phiên, sửa rồi thử lại thành công. |
| 5 · Logout offline | F01 và mọi feature giữ dữ liệu | Bật chế độ máy bay khi đang xem hồ sơ, logout, kill/mở lại và bấm thông báo cũ. Chỉ vào màn công khai/đăng nhập. |
| 6 · Cache offline | F03/F07/F15/F17/F18/F22 | Mở dữ liệu online, ngắt mạng rồi khởi động lại trong phiên còn hạn. Xem đúng bản và giờ tải. Kiểm thử cả máy chưa có cache, đổi tài khoản, nối mạng lại. |
| 7 · Push notification | F21, đích F08/F17/F18 | Gửi từ nhà cung cấp thật đến từng máy ở foreground, background và sau cold start. Kiểm tra đúng đích, từ chối quyền, đổi tài khoản. Mock hộp thư chỉ kiểm thử được UI. |

## Danh mục đặc tả chức năng

Mỗi liên kết bên dưới mở một đặc tả trong `spec/features/`. Các mã F dùng xuyên suốt bộ tài liệu. Các số XLSX là số dòng của sheet **ĐẶC TẢ API**.

| ID | File | Vai trò | Phạm vi | Nguồn chính |
|---|---|---|---|---|
| F01 | [auth-login.spec.md](features/auth-login.spec.md) | Mọi vai trò | Đăng nhập bằng số điện thoại, lỗi nhập liệu, chọn màn hình theo phiên, hết hạn và logout cả khi mất mạng. | TC3–5, XLSX 6–7, 2.pdf |
| F02 | [account-recovery.spec.md](features/account-recovery.spec.md) | Khách, người dùng | Tự đăng ký bệnh nhân, quên mật khẩu qua SMS, nhập mã, đặt lại và đổi mật khẩu. | 2.pdf tr. 5–7, 16–21, XLSX 8–10 |
| F03 | [profile.spec.md](features/profile.spec.md) | Bệnh nhân, nhân viên | Ghép person với patient/employee, thông tin HIS, BHYT, liên hệ, nghề nghiệp và chi nhánh. Phân biệt số tài khoản, mã người và mã HIS. | A0–A1, XLSX 12–17 |
| F04 | [patient-triage.spec.md](features/patient-triage.spec.md) | Khách → bệnh nhân | Bước 0 công khai, dừng khi có báo động đỏ. Bước 1 định danh, bước 2 chọn nhánh theo 6 tuần, bước 3 khai dị nguyên/nguy cơ dùng chung. | Luồng bước 0–3, mockup tr. 3–6 |
| F05 | [patient-intake.spec.md](features/patient-intake.spec.md) | Bệnh nhân | A.1–A.9 và B.1–B.8, form rẽ nhánh, chụp ảnh, điền trước, lưu và gửi câu trả lời về đúng bệnh án. | Luồng nhánh A/B, BA bệnh nhân A2, §2–3 |
| F06 | [patient-directory.spec.md](features/patient-directory.spec.md) | Bác sĩ, nhân viên theo quyền | Tìm theo tên/điện thoại, giới và năm sinh, phân trang, tạo bệnh nhân đến viện, chọn người trước khi mở hồ sơ. | 5.pdf tr. 5–11 |
| F07 | [medical-records.spec.md](features/medical-records.spec.md) | Bác sĩ, bệnh nhân theo chủ sở hữu, admin | Danh sách, lịch sử, tạo/sửa/xóa, phân loại mẫu, tóm tắt, nhận ca và chốt hồ sơ. Tách hồ sơ khỏi từng phiên khám. | 5.pdf medrec01–14, XLSX 50–55 |
| F08 | [encounters-follow-up.spec.md](features/encounters-follow-up.spec.md) | Bác sĩ, bệnh nhân theo phần hiển thị | Phiên đầu/tái khám, lưu nháp bốn tab, lịch hẹn, tóm tắt nội bộ, dặn dò người bệnh, B.9 tuân thủ và B.10 ảnh theo lần. | BA bác sĩ A2, B1, §8–9, Luồng B.9–10, XLSX 62–65 |
| F09 | [clinical-history.spec.md](features/clinical-history.spec.md) | Bệnh nhân khai, bác sĩ duyệt | Tiền sử cá nhân/gia đình, hoàn cảnh dị ứng, nhiễm trùng, đợt trước, bảng thuốc đã dùng và quyền sửa dữ liệu điền trước. | BA bác sĩ §3.1–3.4, XLSX 58–61 |
| F10 | [vital-signs.spec.md](features/vital-signs.spec.md) | Bác sĩ, bệnh nhân đọc theo quyền | Sốt, nhiệt độ theo phiên, chuỗi mạch, huyết áp, nhịp thở, SpO₂ và dấu hiệu bất thường theo thời điểm đo. | BA bác sĩ §4, XLSX 68–69 |
| F11 | [exam-findings.spec.md](features/exam-findings.spec.md) | Bác sĩ | Biểu hiện cấp theo cơ quan, biểu hiện mạn theo sẩn phù/phù mạch và điều kiện mở trường phụ. | BA bác sĩ §2.1–2.3, XLSX 66–67 |
| F12 | [diagnoses.spec.md](features/diagnoses.spec.md) | Bác sĩ | Chẩn đoán riêng cấp/mạn, phân nhóm CSU/CIndU, đồng mắc, bệnh phụ, phản ánh kết quả lên A0. | BA bác sĩ A0, §6, XLSX 56–57 |
| F13 | [lesion-details.spec.md](features/lesion-details.spec.md) | Bác sĩ ghi, bệnh nhân đọc theo quyền | Chi tiết tại lần khám, nhập nhiều dòng, khác biệt CAP/MAN, sửa/xóa đúng loại, danh mục đặc điểm sẩn phù. | BA bác sĩ §2, XLSX 70–73, 138–141 |
| F14 | [provocation-tests.spec.md](features/provocation-tests.spec.md) | Bác sĩ, admin quản danh mục | Chuẩn bị trước test, loại nghiệm pháp, phiên và kết quả CIndU theo ngưỡng, đơn vị và NRS. | BA bác sĩ §2.4, XLSX tiêu đề 119/125 |
| F15 | [daily-scores.spec.md](features/daily-scores.spec.md) | Bệnh nhân, bác sĩ theo dõi | Điều kiện ghi điểm, chu kỳ 7 ngày, UAS và AAS theo ngày, lịch sử, trùng ngày và ngày thiếu. | Luồng phụ lục A/B, 6.pdf, XLSX 75–83 |
| F16 | [activity-proms.spec.md](features/activity-proms.spec.md) | Bác sĩ, bệnh nhân theo quyền đọc | Tổng hợp hoạt động bệnh đủ/thiếu 7 ngày, UCT/AECT, DLQI/CU-Q2oL, trường ACT cũ và lịch sử theo phiên. | BA bác sĩ §2.2–2.5, XLSX 84–87 |
| F17 | [labs.spec.md](features/labs.spec.md) | Bác sĩ, bệnh nhân đọc kết quả | Chỉ định nhiều hạng mục, nhập/đọc kết quả theo phiên cấp hoặc mạn, ASST, giá trị tính sẵn và riêng tư. | 7.pdf lab01–02, BA bác sĩ §5, XLSX 94–95 |
| F18 | [prescriptions.spec.md](features/prescriptions.spec.md) | Bác sĩ, bệnh nhân đọc đơn | Danh mục thuốc, phác đồ, đơn thuốc nhiều dòng, ngừng thuốc trước test, thay toàn bộ danh sách khi chỉnh sửa. | BA bác sĩ §7, 7.pdf rx01, XLSX 89–93, 132–136 |
| F19 | [attachments.spec.md](features/attachments.spec.md) | Bệnh nhân, bác sĩ theo hồ sơ | Camera/thư viện, kho tệp, tải theo lô, chọn/gỡ ảnh khỏi câu trả lời, phục hồi sau lỗi tải từng ảnh. | 8.pdf img01–05, ansimg01/03/04, XLSX 97–99 |
| F20 | [lesion-tracking.spec.md](features/lesion-tracking.spec.md) | Bệnh nhân, bác sĩ theo hồ sơ | Nhật ký đợt → vị trí → ảnh ba mốc, điểm chủ quan và đối chiếu ảnh tái khám, kết quả AI do dịch vụ khác cung cấp. | 9.pdf, 1.pdf tr. 12, 16, XLSX 101–113 |
| F21 | [push-notifications.spec.md](features/push-notifications.spec.md) | Người dùng đã đăng nhập | Đăng ký thiết bị, quyền nhận/âm thanh, tin đến, hộp thư, đánh dấu đọc, xóa, định tuyến và tháo liên kết thiết bị. | TC7, 10.pdf, XLSX 115–118 |
| F22 | [dynamic-forms.spec.md](features/dynamic-forms.spec.md) | Bệnh nhân/bác sĩ điền, admin thiết kế trên web | Mẫu → phần → câu → lựa chọn, điều kiện hiển thị, ảnh, phiên bản câu trả lời và phân quyền filled_by. CRUD thiết kế để tham chiếu tích hợp. | 11.pdf, 5.pdf medrec08/10 |
| F23 | [topology.spec.md](features/topology.spec.md) | Người dùng đọc, admin ghi | Chi nhánh, khoa, phòng, lọc và chọn nơi khám, xử lý phụ thuộc khi sửa/xóa. CRUD quản trị thuộc Web Admin. | 4.pdf, XLSX 39–48 |
| F24 | [admin-users-rbac.spec.md](features/admin-users-rbac.spec.md) | Admin, người dùng đọc quyền được phép | Người → tài khoản → bệnh nhân/nhân viên, điều chuyển, vai trò, quyền và gán/thu hồi. Mobile dùng kết quả để điều hướng. | 3.pdf, XLSX 19–37 |

## Nguồn và cách giải quyết xung đột

| Nguồn trong `docs/` | Nội dung dùng để quyết định |
|---|---|
| [tieuchi.txt](../docs/tieuchi.txt) | Bảy dòng chấm độc lập, đặc biệt tách iPhone và Android. |
| [Luồng bệnh nhân](../docs/Thiet_ke_Luong_App_Benh_nhan_Cap_nhat_1.docx) và [BA bệnh nhân](../docs/Giao_dien_Benh_nhan_BA_man_chot.docx) | Bước 0–3, A.1–9/B.1–10 và phụ lục. Giữ nguồn APP/BACAP/BAMAN/BAMAN_SL/MOI/Auto, các mục suy luận và đề xuất mới phải được duyệt chuyên môn. |
| [BA bác sĩ](../docs/Thiet_ke_giao_dien_Bac_si_BA_man_chot.docx) và [Bảng biến bác sĩ v2](../docs/Bang_bien_Bac_si_v2.docx) | Bốn tab, nguồn từng trường, dạng lặp, điều kiện mở trường phụ, các biến đã loại và 183 dòng đánh số. |
| [Data Dictionary v2.0](../docs/DATA_DICTIONARY_SPECIFICATION_v2.0.pdf) | 11 trang. Định nghĩa/kiểu, mã hóa, điều kiện thu nhận nghiên cứu, giả danh hóa, phân nguồn HIS/BN/hệ thống/BS và phần cảnh báo/CDSS. Điều kiện nghiên cứu và sàng lọc khẩn cấp có mục đích khác nhau. |
| [Mobile app mockup](<../docs/Mobile_app_mockup_slide_deck 2.pptx.pdf>) | 17 trang. Trang 2 là sơ đồ, 3–8 là bước 0–3 và nhánh cấp, 9–15 là nhánh mạn, 16 là nhật ký, 17 là component dùng lại. |
| [API Design - IT4788.xlsx](<../docs/API Design - IT4788.xlsx>) | Ba sheet TỔNG QUAN HỆ THỐNG, ĐẶC TẢ API, MÃ LỖI TỔNG HỢP. 112 dòng có method và endpoint. Hai nhóm nghiệm pháp có tiêu đề nhưng thiếu chi tiết route. Ô Done chỉ ghi tiến độ nhóm. |
| [1.pdf](../docs/1.pdf), [2.pdf](../docs/2.pdf), [3.pdf](../docs/3.pdf), [4.pdf](../docs/4.pdf), [5.pdf](../docs/5.pdf) | Tổng quan và NFR, tài khoản/hồ sơ, admin/RBAC, topology ba tầng, tìm bệnh nhân và vòng đời bệnh án động. |
| [6.pdf](../docs/6.pdf), [7.pdf](../docs/7.pdf), [8.pdf](../docs/8.pdf), [9.pdf](../docs/9.pdf), [10.pdf](../docs/10.pdf), [11.pdf](../docs/11.pdf) | UAS7, đơn và chỉ định xét nghiệm, kho ảnh và liên kết câu trả lời, nhật ký tổn thương, push, bộ tạo mẫu. |
| [Java](../backend/src/main/java/com/example/drmayday/), [HTTP mẫu](../backend/api-requests.http), [SQL](../backend/sql/init.sql) | Controller + DTO + service + security quyết định request thực. Entity và khóa SQL giải thích quan hệ. Ví dụ HTTP còn gọi `/profile` cũ. Có bảng/repository chưa đủ để đánh dấu API đã có. |

**Sở hữu trường ở giai đoạn 2.** Đối soát từng STT của Bảng biến với Data Dictionary, kể cả trường chỉ đọc, trường cũ và trường điều kiện. Mapping tối thiểu theo nhóm như sau.

| STT | Feature giữ định nghĩa chính | Ghi chú triển khai |
|---|---|---|
| 1–16 | F03/F07 | HIS cấp mã bệnh nhân, hệ thống cấp mã hồ sơ. Giữ chuỗi cho mã HIS. Không dùng số tài khoản thay mã người. |
| 17–27 | F07/F08 | Mốc ngoại trú, chẩn đoán tuyến trước, kết quả bảo hiểm, người khám và lưu huyết thanh. |
| 28–48 | F04/F05/F11/F13/F15/F16/F19 | Thời gian khởi phát, đặc điểm sẩn/phù, ảnh, bảng lặp theo có/không dùng thuốc và điểm hoạt động. |
| 49–97 | F14 | Ngừng thuốc và từng kết quả test, giữ đơn vị, ngưỡng và ba thang NRS. |
| 98–102 | F16 | Điểm tổng; giữ phân biệt trường ACT cũ với AECT. |
| 103–129 | F09 | Đợt trước, thuốc trước khám, tiền sử cá nhân và gia đình. |
| 130–136 | F08/F10 | Sốt/nhiệt độ thuộc phiên. Tách huyết áp thành hai số. |
| 137–156 | F17 | Xét nghiệm định tính/định lượng và ghi chú, giữ đơn vị gốc. |
| 157–160 | F12 | Chẩn đoán và phân nhóm, cập nhật phần đầu hồ sơ. |
| 161–179 | F18 | Phác đồ theo nhóm, thuốc bổ sung và bảng ngừng thuốc. |
| 180–183 | F08 | Ngày tái khám; ghi chú nội bộ tách khỏi `dan_do` hiển thị cho bệnh nhân. |

<details>
<summary>Chỉ mục khóa cho đủ 183 biến trong Bang_bien_Bac_si_v2.docx</summary>

Đọc từ trái qua phải theo STT. Đây là tên miền lâm sàng để tra bảng gốc; tên DTO có thể khác. Ví dụ, biến 37 giữ nguyên cách viết trong nguồn.

| STT | Khóa lâm sàng theo đúng thứ tự |
|---|---|
| 1–16 | `ma_benh_nhan`, `ma_ho_so`, `ho_ten`, `ngay_sinh`, `gioi_tinh`, `so_dien_thoai`, `nghe_nghiep`, `dan_toc`, `dia_chi_so_nha_thon_pho`, `dia_chi_xa_phuong`, `dia_chi_tinh_tp`, `noi_lam_viec`, `bhyt_so_the`, `bhyt_gia_tri_den`, `nguoi_nha_ho_ten_dia_chi`, `nguoi_nha_so_dien_thoai` |
| 17–27 | `thoi_diem_kham_lan_dau`, `ngay_bat_dau_dieu_tri_ngoai_tru`, `ngay_ket_thuc_dieu_tri_ngoai_tru`, `chan_doan_tuyen_truoc`, `chan_doan_ban_dau_phong_kham`, `chan_doan_tai_kham`, `benh_phu`, `ket_qua_dieu_tri_bao_hiem`, `ngay_kham`, `bac_si_kham`, `luu_huyet_thanh` |
| 28–38 | `thoi_gian_khoi_phat_tuan`, `bieu_hien_qua_trinh_benh`, `hien_tai_co_san_phu`, `anh_san_phu`, `hoan_canh_xuat_hien_san_phu`, `uu_the_san_phu_va_phu_mach`, `dac_diem_san_phu_khong_dung_thuoc`, `dac_diem_san_phu_co_dung_thuoc`, `vi_tri_san_phu`, `yeu_to_lam_nang_sa_phu`, `danh_gia_muc_do_hoat_dong_benh` |
| 39–48 | `trong_dot_co_phu_mach`, `hien_tai_co_phu_mach`, `anh_phu_mach`, `hoan_canh_xuat_hien_phu_mach`, `vi_tri_phu_mach`, `tan_suat_va_muc_do_nang_phu_mach`, `thoi_gian_ton_tai_phu_mach`, `moi_lien_quan_san_phu_va_phu_mach`, `phu_mach_1_tuan_gan_day`, `aas7_diem` |
| 49–62 | `ngung_khang_histamine_truoc_test`, `thoi_gian_ngung_khang_histamine`, `ngung_corticoid_truoc_test`, `thoi_gian_ngung_corticoid`, `da_ve_noi_ket_qua`, `fric_score`, `da_ve_noi_ngua_nrs`, `da_ve_noi_dau_nrs`, `da_ve_noi_bong_rat_nrs`, `may_day_cholin_kq`, `thoi_gian_xuat_hien_ton_thuong`, `cholin_ngua_nrs`, `cholin_dau_nrs`, `cholin_bong_rat_nrs` |
| 63–77 | `may_day_nong_temptest_kq`, `nguong_nhiet_do_nong`, `nong_ngua_nrs`, `nong_dau_nrs`, `nong_bong_rat_nrs`, `may_day_lanh_temptest_kq`, `vung_nhiet_do_duong_tinh`, `temptest_ngua_nrs`, `temptest_dau_nrs`, `temptest_bong_rat_nrs`, `may_day_lanh_test_cuc_da_kq`, `nguong_thoi_gian`, `test_cuc_da_ngua_nrs`, `test_cuc_da_dau_nrs`, `test_cuc_da_bong_rat_nrs` |
| 78–97 | `may_day_ap_luc_cham_kq`, `nguong_ap_luc`, `ap_luc_ngua_nrs`, `ap_luc_dau_nrs`, `ap_luc_bong_rat_nrs`, `may_day_anh_sang_kq`, `buoc_song_duong_tinh`, `anh_sang_ngua_nrs`, `anh_sang_dau_nrs`, `anh_sang_bong_rat_nrs`, `may_day_nuoc_kq`, `thoi_gian_xuat_hien_nuoc`, `nuoc_ngua_nrs`, `nuoc_dau_nrs`, `nuoc_bong_rat_nrs`, `can_nguyen_khac_ten`, `can_nguyen_khac_test_kq`, `can_nguyen_khac_ngua_nrs`, `can_nguyen_khac_dau_nrs`, `can_nguyen_khac_bong_rat_nrs` |
| 98–102 | `uct_diem`, `aect_diem`, `act_diem_legacy`, `dlqi_diem`, `cu_q2ol_diem` |
| 103–113 | `tung_co_dot_tuong_tu`, `tuoi_khoi_phat`, `so_dot_truoc`, `kieu_dien_bien`, `bieu_hien_dot_truoc`, `da_tung_nhap_vien`, `so_lan_nhap_vien`, `thoi_gian_tu_dot_gan_nhat`, `dien_bien_cac_dot_truoc`, `da_dieu_tri_truoc_kham`, `dieu_tri_truoc_do` |
| 114–129 | `tien_su_co_dia`, `tien_su_co_dia_ghi_ro`, `tien_su_tuyen_giap`, `tien_su_tuyen_giap_ghi_ro`, `tien_su_tu_mien`, `tien_su_tu_mien_ghi_ro`, `tien_su_di_ung`, `tien_su_di_ung_ghi_ro`, `tien_su_phan_ve`, `tien_su_phan_ve_ghi_ro`, `tien_su_viem_nhiem_man`, `tien_su_viem_nhiem_man_ghi_ro`, `tien_su_benh_khac`, `tien_su_benh_khac_ghi_ro`, `tien_su_gia_dinh`, `tien_su_gia_dinh_ghi_ro` |
| 130–136 | `sot`, `sot_nhiet_do_c`, `mach`, `huyet_ap_tam_thu`, `huyet_ap_tam_truong`, `bat_thuong_co_quan_khac`, `bat_thuong_co_quan_khac_ghi_ro` |
| 137–156 | `test_huyet_thanh_tu_than`, `asst_duong_kinh_mm`, `bat_ket_qua`, `ige_khang_tpo_ket_qua`, `ige_khang_il24_ket_qua`, `can_lam_sang_khac_ghi_chu`, `wbc`, `eo`, `ba_bach_cau`, `crp`, `mau_lang_1h`, `mau_lang_2h`, `ft3`, `ft4`, `tsh`, `ige_toan_phan`, `anti_tpo`, `ana_hep2`, `sieu_am_tuyen_giap`, `xet_nghiem_khac` |
| 157–160 | `chan_doan_chinh`, `phan_nhom_csu`, `phan_nhom_cindu_chinh`, `phan_nhom_cindu_khac` |
| 161–179 | `nhom_dieu_tri`, `khang_histamine_ten_thuoc`, `khang_histamine_lieu_dung`, `khang_histamine_thoi_gian_dung`, `sinh_hoc_dich_loai`, `sinh_hoc_dich_lieu_dung`, `sinh_hoc_dich_thoi_gian_dung`, `uc_che_mien_dich_loai`, `uc_che_mien_dich_lieu_dung`, `uc_che_mien_dich_thoi_gian_dung`, `corticosteroid_ten_thuoc`, `corticosteroid_lieu_dung`, `corticosteroid_thoi_gian_dung`, `dieu_tri_khac_ten_thuoc`, `dieu_tri_khac_lieu_dung`, `dieu_tri_khac_thoi_gian_dung`, `ghi_chu_dieu_tri`, `ngung_thuoc_lan_sau`, `ngung_thuoc_bang` |
| 180–183 | `ngay_hen_tai_kham`, `tom_tat_buoi_kham`, `huong_xu_tri_lan_sau`, `dan_do` |

</details>

**Quyết định còn cần chủ sở hữu nghiệp vụ.** Luồng bệnh nhân để mở số điện thoại cấp cứu, ngưỡng cảnh báo ở bước 3, nội dung theo dõi tại nhà, nguồn nhập BAMAN_SL, bảng tuân thủ/ảnh tái khám và bản dịch AAS7. UCT/AECT/DLQI/CU-Q2oL có điểm tổng, thiếu bộ câu hỏi chuẩn. Khi demo dùng nội dung có nhãn và trạng thái duyệt; bản phát hành lâm sàng chỉ dùng phiên bản được duyệt. Không suy ra tiêu chuẩn điều trị từ hình mockup hoặc từ fixture. Quy tắc hiển thị phải giữ riêng dữ liệu do người bệnh khai và kết luận do bác sĩ xác nhận.

**Chỉ tiêu tích hợp từ 1.pdf tr. 18–22.** Đo thời gian tải cây form và lưu câu trả lời với mục tiêu dưới 500 ms; đo riêng upload mẻ tối đa 10 ảnh và thời gian trả kết quả AI (mục tiêu 3–5 giây). Yêu cầu uptime 99,9% thuộc dịch vụ. Hai cờ ảnh ở STT 31/41 chỉ biểu thị liên kết tệp. Data Dictionary tr. 10 mô tả ba góc toàn/trung/cận, đối chuẩn và chất lượng ảnh dành cho tập nghiên cứu; ba mốc start/peak/normal của nhật ký là trục thời gian. F19/F20 phải giữ riêng hai chiều này.

**Thứ tự lập plan.** F01/F03 cùng session, cache, DataSource → F04–F08 và F22 đọc mẫu → F09–F18 → F19/F20. F21 cần làm thử trên hai máy ngay từ đầu vì phụ thuộc chứng thư và dịch vụ đẩy. F23/F24 cung cấp dữ liệu/quyền cho các luồng trên. Mỗi spec có tám mục theo yêu cầu và fixture cho từng thao tác thiếu/lệch, gồm cả kiểm thử hai thiết bị.
