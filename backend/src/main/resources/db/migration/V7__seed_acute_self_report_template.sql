-- Mẫu phiếu "Bệnh án mày đay cấp - bệnh nhân tự khai" (Nhánh A, A.0 - A.9).
-- Câu chữ và loại trả lời theo tài liệu bệnh viện (chuyển thể từ Bệnh án mày đay cấp, chỉ giữ mục bệnh nhân tự khai được).
-- Quy ước:
--   * Mã câu hỏi cố định, tiền tố CAP_ ; mã lựa chọn là chuỗi ASCII (gia_tri_lua_chon).
--   * single_choice -> radio, multi_choice -> checkbox, photo_upload -> image_upload, system_output -> label.
--   * Câu phụ: ma_cau_hoi_cha + dieu_kien_hien_thi = {"value": "<gia_tri_lua_chon của câu cha>"}.
--   * Lựa chọn "Không có" của câu chọn nhiều loại trừ các lựa chọn khác: FE xử lý.

INSERT INTO public.mauphieukham (ma_mau_phieu, ten_mau_phieu, mo_ta, phien_ban, dang_hoat_dong)
VALUES ('CAP_TU_KHAI',
        'Bệnh án mày đay cấp - bệnh nhân tự khai',
        'Nhánh A (mày đay cấp, dưới 6 tuần): bệnh nhân tự khai báo trước khi khám. 10 phần A.0 - A.9.',
        '1.0', TRUE);

INSERT INTO public.phanmauphieu (ma_mau_phieu, tieu_de, thu_tu, bat_buoc, nguoi_dien) VALUES
    ('CAP_TU_KHAI', 'A.0 Tư vấn ban đầu', 0, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.1 Thời gian diễn biến', 1, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.2 Biểu hiện tại Da', 2, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.3 Biểu hiện Hô hấp', 3, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.4 Biểu hiện Tuần hoàn', 4, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.5 Biểu hiện Tiêu hoá', 5, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.6 Tình trạng nhiễm trùng gần đây', 6, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.7 Điều trị đã dùng cho đợt này', 7, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.8 Tiền sử bản thân', 8, FALSE, 'patient'),
    ('CAP_TU_KHAI', 'A.9 Tiền sử gia đình', 9, FALSE, 'patient');

-- (phần, mã câu hỏi, nội dung, loại, thứ tự, cho phép ảnh, câu cha, điều kiện hiển thị)
INSERT INTO public.cauhoimauphieu
    (ma_phan, ma_cau_hoi, noi_dung, loai_cau_hoi, thu_tu, bat_buoc, cho_phep_anh, ma_cau_hoi_cha, dieu_kien_hien_thi)
SELECT p.ma_phan, q.ma_cau_hoi, q.noi_dung, q.loai, q.thu_tu, FALSE, q.cho_phep_anh, q.cha, q.dieu_kien::jsonb
FROM (VALUES
    (0, 'CAP_A0_TU_VAN',
     'Triệu chứng của bạn phù hợp với MÀY ĐAY CẤP THÔNG THƯỜNG. Bạn có thể theo dõi tại nhà và dùng thuốc theo hướng dẫn (nếu có đơn trước đó); nếu triệu chứng nặng lên hoặc kéo dài, hãy đến cơ sở y tế để được tư vấn thêm.',
     'label', 1, FALSE, NULL, NULL),

    (1, 'CAP_A1_THOI_GIAN',
     'Triệu chứng mày đay của bạn trong đợt này xuất hiện từ khi nào? (ví dụ: 2 ngày trước, 1 tuần trước...)',
     'text', 1, FALSE, NULL, NULL),

    (2, 'CAP_A2_TRIEU_CHUNG',
     'Trong đợt này, bạn đang có biểu hiện nào ở da? (Có thể chọn nhiều)',
     'checkbox', 1, FALSE, NULL, NULL),
    (2, 'CAP_A2_TIEN_SU',
     'Bạn có tiền sử/bệnh nền nào sau đây liên quan đến da không?',
     'checkbox', 2, FALSE, NULL, NULL),
    (2, 'CAP_A2_SO_VOI_THUONG_NGAY',
     'So với tình trạng thường ngày của bạn, biểu hiện da hiện tại là?',
     'radio', 3, FALSE, NULL, NULL),
    (2, 'CAP_A2_ANH',
     'Vui lòng chụp/tải thêm ảnh cận cảnh tổn thương da hiện tại của bạn (nếu chưa chụp ở bước trước).',
     'image_upload', 4, TRUE, NULL, NULL),

    (3, 'CAP_A3_TRIEU_CHUNG',
     'Bạn có triệu chứng hô hấp nào sau đây không?',
     'checkbox', 1, FALSE, NULL, NULL),
    (3, 'CAP_A3_TIEN_SU',
     'Bạn có tiền sử bệnh hô hấp nào không?',
     'checkbox', 2, FALSE, NULL, NULL),
    (3, 'CAP_A3_SO_VOI_THUONG_NGAY',
     'So với tình trạng thường ngày, triệu chứng hô hấp hiện tại là?',
     'radio', 3, FALSE, NULL, NULL),

    (4, 'CAP_A4_TRIEU_CHUNG',
     'Bạn có bị ngất hoặc chóng mặt trong đợt này không?',
     'checkbox', 1, FALSE, NULL, NULL),
    (4, 'CAP_A4_TIEN_SU',
     'Bạn có bệnh tim mạch hoặc từng ngất/choáng tái diễn trước đây không?',
     'text', 2, FALSE, NULL, NULL),
    (4, 'CAP_A4_SO_VOI_THUONG_NGAY',
     'So với tình trạng thường ngày, triệu chứng tuần hoàn hiện tại là?',
     'radio', 3, FALSE, NULL, NULL),

    (5, 'CAP_A5_TRIEU_CHUNG',
     'Bạn có triệu chứng tiêu hoá nào sau đây không?',
     'checkbox', 1, FALSE, NULL, NULL),
    (5, 'CAP_A5_TIEN_SU',
     'Bạn có bệnh tiêu hoá mạn tính nào không?',
     'text', 2, FALSE, NULL, NULL),
    (5, 'CAP_A5_SO_VOI_THUONG_NGAY',
     'So với tình trạng thường ngày, triệu chứng tiêu hoá hiện tại là?',
     'radio', 3, FALSE, NULL, NULL),

    (6, 'CAP_A6_HO_HAP',
     'Gần đây bạn có bị ho, hắt hơi, đau họng hoặc sổ mũi không? Nếu có, nó xảy ra đồng thời, trước, hay sau khi nổi mày đay (cách bao lâu)?',
     'text', 1, FALSE, NULL, NULL),
    (6, 'CAP_A6_TIET_NIEU',
     'Gần đây bạn có bị tiểu buốt hoặc tiểu rắt không? Nếu có, nó xảy ra đồng thời, trước, hay sau khi nổi mày đay (cách bao lâu)?',
     'text', 2, FALSE, NULL, NULL),
    (6, 'CAP_A6_DA',
     'Gần đây bạn có bị mụn hoặc nhọt không? Nếu có, nó xảy ra đồng thời, trước, hay sau khi nổi mày đay (cách bao lâu)?',
     'text', 3, FALSE, NULL, NULL),
    (6, 'CAP_A6_KHAC',
     'Bạn có dấu hiệu nhiễm trùng nào khác gần đây không? Nếu có, ghi rõ và thời điểm xảy ra so với lúc nổi mày đay.',
     'text', 4, FALSE, NULL, NULL),

    (7, 'CAP_A7_DA_DIEU_TRI',
     'Bạn đã dùng thuốc gì để điều trị đợt mày đay này chưa?',
     'radio', 1, FALSE, NULL, NULL),
    (7, 'CAP_A7_CHI_TIET',
     'Vui lòng ghi rõ: tên thuốc, liều dùng, thời gian dùng, mức độ tuân thủ (đều/không đều), và bạn thấy đáp ứng thế nào (hết hoàn toàn/một phần/không đáp ứng).',
     'text', 2, FALSE, 'CAP_A7_DA_DIEU_TRI', '{"value": "co"}'),

    (8, 'CAP_A8_SO_LAN',
     'Trước đây bạn đã từng bị mày đay cấp bao nhiêu lần?',
     'text', 1, FALSE, NULL, NULL),
    (8, 'CAP_A8_TUOI_LAN_DAU',
     'Bạn bị mày đay lần đầu tiên khi bao nhiêu tuổi?',
     'text', 2, FALSE, NULL, NULL),
    (8, 'CAP_A8_DOT_GAN_NHAT',
     'Đợt mày đay gần nhất trước đợt này của bạn cách đây bao lâu?',
     'text', 3, FALSE, NULL, NULL),
    (8, 'CAP_A8_THOI_GIAN_KEO_DAI',
     'Mỗi đợt mày đay của bạn thường kéo dài trung bình bao lâu?',
     'text', 4, FALSE, NULL, NULL),

    (9, 'CAP_A9_TIEN_SU_GIA_DINH',
     'Trong gia đình bạn có ai từng mắc mày đay hoặc các bệnh dị ứng/miễn dịch tương tự không? Nếu có, ghi rõ: thành viên - bệnh lý - diễn biến.',
     'radio', 1, FALSE, NULL, NULL)
) AS q(phan, ma_cau_hoi, noi_dung, loai, thu_tu, cho_phep_anh, cha, dieu_kien)
JOIN public.phanmauphieu p ON p.ma_mau_phieu = 'CAP_TU_KHAI' AND p.thu_tu = q.phan;

-- (mã câu hỏi, nhãn, giá trị, thứ tự, cho nhập thêm)
INSERT INTO public.luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu, cho_nhap_them)
SELECT o.ma_cau_hoi, o.nhan, o.gia_tri, o.thu_tu, o.nhap_them
FROM (VALUES
    ('CAP_A2_TRIEU_CHUNG', 'Phù mạch (sưng nề)', 'phu_mach', 1, FALSE),
    ('CAP_A2_TRIEU_CHUNG', 'Sẩn phù lan rộng', 'san_phu_lan_rong', 2, FALSE),
    ('CAP_A2_TRIEU_CHUNG', 'Đỏ bừng da', 'do_bung_da', 3, FALSE),
    ('CAP_A2_TRIEU_CHUNG', 'Không có', 'khong_co', 4, FALSE),

    ('CAP_A2_TIEN_SU', 'Mày đay mạn tính trước đây', 'may_day_man_tinh', 1, FALSE),
    ('CAP_A2_TIEN_SU', 'Phù mạch tái diễn', 'phu_mach_tai_dien', 2, FALSE),
    ('CAP_A2_TIEN_SU', 'Rối loạn tế bào mast', 'roi_loan_te_bao_mast', 3, FALSE),
    ('CAP_A2_TIEN_SU', 'Viêm da cơ địa', 'viem_da_co_dia', 4, FALSE),
    ('CAP_A2_TIEN_SU', 'Không có', 'khong_co', 5, FALSE),

    ('CAP_A2_SO_VOI_THUONG_NGAY', 'Mới xuất hiện', 'moi_xuat_hien', 1, FALSE),
    ('CAP_A2_SO_VOI_THUONG_NGAY', 'Tăng nặng', 'tang_nang', 2, FALSE),
    ('CAP_A2_SO_VOI_THUONG_NGAY', 'Không thay đổi', 'khong_thay_doi', 3, FALSE),

    ('CAP_A3_TRIEU_CHUNG', 'Tiếng rít thanh quản', 'tieng_rit_thanh_quan', 1, FALSE),
    ('CAP_A3_TRIEU_CHUNG', 'Khó thở', 'kho_tho', 2, FALSE),
    ('CAP_A3_TRIEU_CHUNG', 'Thở khò khè', 'tho_kho_khe', 3, FALSE),
    ('CAP_A3_TRIEU_CHUNG', 'Nghẹn họng', 'nghen_hong', 4, FALSE),
    ('CAP_A3_TRIEU_CHUNG', 'Không có', 'khong_co', 5, FALSE),

    ('CAP_A3_TIEN_SU', 'Hen phế quản', 'hen_phe_quan', 1, FALSE),
    ('CAP_A3_TIEN_SU', 'Bệnh phổi tắc nghẽn mạn tính', 'copd', 2, FALSE),
    ('CAP_A3_TIEN_SU', 'Viêm mũi dị ứng', 'viem_mui_di_ung', 3, FALSE),
    ('CAP_A3_TIEN_SU', 'Khác (ghi rõ)', 'khac', 4, TRUE),
    ('CAP_A3_TIEN_SU', 'Không có', 'khong_co', 5, FALSE),

    ('CAP_A3_SO_VOI_THUONG_NGAY', 'Mới xuất hiện', 'moi_xuat_hien', 1, FALSE),
    ('CAP_A3_SO_VOI_THUONG_NGAY', 'Tăng nặng', 'tang_nang', 2, FALSE),
    ('CAP_A3_SO_VOI_THUONG_NGAY', 'Không thay đổi', 'khong_thay_doi', 3, FALSE),

    ('CAP_A4_TRIEU_CHUNG', 'Ngất', 'ngat', 1, FALSE),
    ('CAP_A4_TRIEU_CHUNG', 'Chóng mặt', 'chong_mat', 2, FALSE),
    ('CAP_A4_TRIEU_CHUNG', 'Không có', 'khong_co', 3, FALSE),

    ('CAP_A4_SO_VOI_THUONG_NGAY', 'Mới xuất hiện', 'moi_xuat_hien', 1, FALSE),
    ('CAP_A4_SO_VOI_THUONG_NGAY', 'Tăng nặng', 'tang_nang', 2, FALSE),
    ('CAP_A4_SO_VOI_THUONG_NGAY', 'Không thay đổi', 'khong_thay_doi', 3, FALSE),

    ('CAP_A5_TRIEU_CHUNG', 'Nôn (số lần: ...)', 'non', 1, TRUE),
    ('CAP_A5_TRIEU_CHUNG', 'Đau bụng quặn thắt', 'dau_bung_quan_that', 2, FALSE),
    ('CAP_A5_TRIEU_CHUNG', 'Không có', 'khong_co', 3, FALSE),

    ('CAP_A5_SO_VOI_THUONG_NGAY', 'Mới xuất hiện', 'moi_xuat_hien', 1, FALSE),
    ('CAP_A5_SO_VOI_THUONG_NGAY', 'Tăng nặng', 'tang_nang', 2, FALSE),
    ('CAP_A5_SO_VOI_THUONG_NGAY', 'Không thay đổi', 'khong_thay_doi', 3, FALSE),

    ('CAP_A7_DA_DIEU_TRI', 'Có', 'co', 1, FALSE),
    ('CAP_A7_DA_DIEU_TRI', 'Không', 'khong', 2, FALSE),
    ('CAP_A7_DA_DIEU_TRI', 'Không rõ', 'khong_ro', 3, FALSE),

    ('CAP_A9_TIEN_SU_GIA_DINH', 'Có (ghi rõ)', 'co', 1, TRUE),
    ('CAP_A9_TIEN_SU_GIA_DINH', 'Không', 'khong', 2, FALSE),
    ('CAP_A9_TIEN_SU_GIA_DINH', 'Không rõ', 'khong_ro', 3, FALSE)
) AS o(ma_cau_hoi, nhan, gia_tri, thu_tu, nhap_them);
