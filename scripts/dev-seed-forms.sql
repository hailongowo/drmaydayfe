-- Fictional dynamic form templates for local development.
-- Safe to run again: skipped when the template codes already exist.

DO $$
DECLARE
  sid BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.mauphieukham WHERE ma_mau_phieu IN ('MAN-TIEPNHAN-V2', 'CAP-TIEPNHAN-V2')) THEN
    RAISE NOTICE 'drmayday form templates already exist, skipped';
    RETURN;
  END IF;

  INSERT INTO public.mauphieukham (ma_mau_phieu, ten_mau_phieu, mo_ta, phien_ban) VALUES
    ('MAN-TIEPNHAN-V2', 'Mày đay mạn tính · Tiếp nhận & Đánh giá', 'Biểu mẫu động mẫu cho hồ sơ mày đay mạn tính', '2.0'),
    ('CAP-TIEPNHAN-V2', 'Mày đay cấp · Khai báo & Khám nhanh', 'Biểu mẫu động mẫu cho hồ sơ mày đay cấp tính', '2.0');

  -- Chronic template.
  INSERT INTO public.phanmauphieu (ma_mau_phieu, tieu_de, thu_tu, bat_buoc, nguoi_dien)
  VALUES ('MAN-TIEPNHAN-V2', 'Bối cảnh khởi phát & Triệu chứng', 1, true, 'both') RETURNING ma_phan INTO sid;
  INSERT INTO public.cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, goi_y_nhap, thu_tu, bat_buoc, van_ban_tro_giup) VALUES
    ('M2-Q-START', sid, 'Thời điểm bắt đầu nổi sẩn phù', 'date', NULL, 1, true, 'Chọn ngày gần đúng nhất'),
    ('M2-Q-DAYS', sid, 'Số ngày có triệu chứng mỗi tuần', 'number', 'Nhập từ 0 đến 7', 2, false, NULL),
    ('M2-Q-FACTOR', sid, 'Yếu tố làm nặng triệu chứng', 'text', 'Ví dụ: nắng nóng, áp lực quần áo, thức khuya', 3, false, NULL);
  INSERT INTO public.cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, thu_tu, bat_buoc) VALUES
    ('M2-Q-SLEEP', sid, 'Mức độ ảnh hưởng giấc ngủ', 'radio', 4, true),
    ('M2-Q-HISTORY', sid, 'Bệnh lý nền liên quan', 'checkbox', 5, false);
  INSERT INTO public.luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu, cho_nhap_them) VALUES
    ('M2-Q-SLEEP', 'Không ảnh hưởng', 'none', 1, false),
    ('M2-Q-SLEEP', 'Khó vào giấc nhẹ', 'mild', 2, false),
    ('M2-Q-SLEEP', 'Thức giấc giữa đêm', 'moderate', 3, false),
    ('M2-Q-SLEEP', 'Mất ngủ kéo dài', 'severe', 4, true),
    ('M2-Q-HISTORY', 'Viêm da cơ địa', 'atopic', 1, false),
    ('M2-Q-HISTORY', 'Viêm mũi dị ứng', 'rhinitis', 2, false),
    ('M2-Q-HISTORY', 'Rối loạn tuyến giáp', 'thyroid', 3, false),
    ('M2-Q-HISTORY', 'Khác', 'other', 4, true);

  INSERT INTO public.phanmauphieu (ma_mau_phieu, tieu_de, thu_tu, bat_buoc, nguoi_dien)
  VALUES ('MAN-TIEPNHAN-V2', 'Ghi nhận của bác sĩ chuyên khoa', 2, false, 'doctor') RETURNING ma_phan INTO sid;
  INSERT INTO public.cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, goi_y_nhap, thu_tu, bat_buoc, cho_phep_anh) VALUES
    ('M2-Q-LESION', sid, 'Đặc điểm tổn thương hiện tại', 'mix_text_image', 'Vị trí phân bố, đường kính, quầng đỏ', 1, false, true),
    ('M2-Q-IMG', sid, 'Ảnh lâm sàng đối chiếu', 'image_upload', NULL, 2, false, true),
    ('M2-Q-DX', sid, 'Nhận định lâm sàng', 'text', 'Phân nhóm CSU / CIndU', 3, true, false);

  -- Acute template.
  INSERT INTO public.phanmauphieu (ma_mau_phieu, tieu_de, thu_tu, bat_buoc, nguoi_dien)
  VALUES ('CAP-TIEPNHAN-V2', 'Thông tin đợt cấp hiện tại', 1, true, 'both') RETURNING ma_phan INTO sid;
  INSERT INTO public.cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, goi_y_nhap, thu_tu, bat_buoc) VALUES
    ('C2-Q-DATE', sid, 'Ngày xuất hiện sẩn phù', 'date', NULL, 1, true),
    ('C2-Q-DUR', sid, 'Thời gian mỗi nốt tồn tại (giờ)', 'number', 'Ví dụ: 4', 2, false),
    ('C2-Q-SUSPECT', sid, 'Thực phẩm hoặc thuốc nghi ngờ', 'text', 'Ghi rõ tên món ăn / tên thuốc', 3, false);
  INSERT INTO public.cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, thu_tu, bat_buoc) VALUES
    ('C2-Q-SIGN', sid, 'Dấu hiệu đi kèm', 'checkbox', 4, false),
    ('C2-Q-MED', sid, 'Đã tự uống thuốc chống dị ứng chưa', 'radio', 5, true);
  INSERT INTO public.luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu, cho_nhap_them) VALUES
    ('C2-Q-SIGN', 'Sưng môi hoặc mí mắt', 'angioedema', 1, false),
    ('C2-Q-SIGN', 'Khàn tiếng / khó thở', 'respiratory', 2, false),
    ('C2-Q-SIGN', 'Buồn nôn / đau bụng', 'gi', 3, false),
    ('C2-Q-SIGN', 'Triệu chứng khác', 'other', 4, true),
    ('C2-Q-MED', 'Chưa dùng thuốc', 'no', 1, false),
    ('C2-Q-MED', 'Đã dùng thuốc', 'yes', 2, true);

  INSERT INTO public.phanmauphieu (ma_mau_phieu, tieu_de, thu_tu, bat_buoc, nguoi_dien)
  VALUES ('CAP-TIEPNHAN-V2', 'Xử trí của bác sĩ', 2, false, 'doctor') RETURNING ma_phan INTO sid;
  INSERT INTO public.cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, goi_y_nhap, thu_tu, bat_buoc) VALUES
    ('C2-Q-ASSESS', sid, 'Chẩn đoán sơ bộ', 'text', 'Mày đay cấp...', 1, true),
    ('C2-Q-PLAN', sid, 'Kế hoạch theo dõi', 'text', 'Hướng dẫn theo dõi tại nhà và dấu hiệu cần tái khám sớm', 2, false);

  UPDATE public.hosobenhan SET ma_mau_phieu = 'MAN-TIEPNHAN-V2' WHERE loai_benh_an = 'MAN' AND ma_mau_phieu IS NULL;
  UPDATE public.hosobenhan SET ma_mau_phieu = 'CAP-TIEPNHAN-V2' WHERE loai_benh_an = 'CAP' AND ma_mau_phieu IS NULL;
END $$;
