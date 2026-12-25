-- Bulk fictional sample data for local development: 25 patients, extra doctors, drug catalogue,
-- chronic & acute records, visits, pre-visit reports, prescriptions, UAS7/AAS7 diaries, and notifications.
-- Run after dev-seed.sql. Safe to run again (skips when patient 0923000001 already exists).
--
-- Logins created (all fictional):
--   doctors   bs.dinh.tuan@drmayday.local, bs.ngo.ha@drmayday.local / MayDay@2026
--   patients  0923000001 .. 0923000025                              / Patient@2026
-- Never run this on a shared or production database.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_branch      BIGINT;
  v_doctors     BIGINT[];
  v_ndoc        INT;
  v_person      BIGINT;
  v_account     BIGINT;
  v_role_doctor BIGINT;
  v_role_pat    BIGINT;
  v_patients    BIGINT[] := ARRAY[]::BIGINT[];
  v_pid         BIGINT;
  v_rec         BIGINT;
  v_visit       BIGINT;
  v_rx          BIGINT;
  v_doc         BIGINT;
  v_kind        INT;
  v_nvisits     INT;
  v_day         DATE;
  v_start       DATE;
  v_cycle       BIGINT;
  v_base        INT;
  v_hss         INT;
  v_iss         INT;
  v_flare       BOOLEAN;
  v_phone       TEXT;
  v_male        BOOLEAN;
  i             INT;
  k             INT;
  w             INT;
  d             INT;
  ho            TEXT[] := ARRAY['Đinh','Ngô','Dương','Lý','Tạ','Trịnh','Tô','Lâm','Mai','Võ'];
  ten_nam       TEXT[] := ARRAY['Quốc Bảo','Nhật Minh','Trung Kiên','Hoàng Phúc','Thế Vinh','Tuấn Kiệt','Xuân Trường','Hải Đăng','Trọng Nghĩa','Chí Công'];
  ten_nu        TEXT[] := ARRAY['Thảo Nguyên','Minh Châu','Bảo Hân','Thùy Dương','Yến Nhi','Khánh Linh','Quỳnh Anh','Hoài An','Tuyết Nhung','Nhã Phương'];
  nghe          TEXT[] := ARRAY['Can bo cong chuc','Hoc sinh - Sinh vien','Cong nhan','Nong dan','Khac'];
  tinh          TEXT[] := ARRAY['Thừa Thiên Huế','Khánh Hòa','Bà Rịa - Vũng Tàu','Bắc Ninh','Quảng Ninh','Bình Dương','Lâm Đồng','Thái Nguyên'];
  duong         TEXT[] := ARRAY['Hai Bà Trưng','Điện Biên Phủ','Võ Nguyên Giáp','Hùng Vương','Lý Thường Kiệt','Cách Mạng Tháng Tám'];
  chan_doan     TEXT[] := ARRAY['CSU','CSU','CIndU','CSU + CIndU','CSU','Phu mach don thuan'];
  nhom_csu      TEXT[] := ARRAY['CSU Type I','CSU Type IIb','Chong lap Type I + Type IIb','Khong xac dinh'];
  bieu_hien     TEXT[] := ARRAY['Chi san phu','San phu + phu mach','Chi phu mach'];
  yeu_to_cap    TEXT[] := ARRAY['Cua biển / động vật có vỏ','Kháng sinh nhóm Amoxicillin','Thuốc giảm đau Aspirin','Phấn hoa & bụi mịn','Thời tiết thay đổi đột ngột','Chưa rõ nguyên nhân'];
  tom_tat       TEXT[] := ARRAY[
    'Triệu chứng cải thiện rõ sau 4 tuần, sẩn phù thưa dần.',
    'Vẫn còn ngứa nhẹ lúc chiều tối, chưa ghi nhận phù mạch mới.',
    'Đáp ứng tốt với kháng histamine thế hệ 2, duy trì liều hiện tại.',
    'Điều chỉnh liều lên gấp đôi do UAS7 tuần gần nhất còn cao.',
    'Ổn định lâm sàng, hẹn tái khám đánh giá giảm liều.'
  ];
  v_thuoc       TEXT[][] := ARRAY[
    ARRAY['BILASTINE','Bilastine 20mg','Bilastine','Khang histamine H1 TH2'],
    ARRAY['RUPATADINE','Rupatadine 10mg','Rupatadine','Khang histamine H1 TH2'],
    ARRAY['EBASTINE','Ebastine 10mg','Ebastine','Khang histamine H1 TH2'],
    ARRAY['FEXOFENADINE','Fexofenadine 180mg','Fexofenadine','Khang histamine H1 TH2'],
    ARRAY['DESLORATADINE','Desloratadine 5mg','Desloratadine','Khang histamine H1 TH2'],
    ARRAY['MONTELUKAST','Montelukast 10mg','Montelukast','Khac'],
    ARRAY['OMALIZUMAB','Omalizumab 150mg','Omalizumab','Sinh hoc/dich'],
    ARRAY['METHYLPRED','Methylprednisolon 4mg','Methylprednisolone','Corticosteroid toan than']
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM public.nguoi WHERE so_dien_thoai = '0923000001') THEN
    RAISE NOTICE 'drmayday bulk seed already applied, skipped';
    RETURN;
  END IF;

  SELECT min(ma_chi_nhanh) INTO v_branch FROM public.chinhanh;
  IF v_branch IS NULL THEN
    RAISE EXCEPTION 'No branch yet: start the backend once so DatabaseSeeder runs, then run this again.';
  END IF;
  SELECT ma_vai_tro INTO v_role_doctor FROM public.vaitro WHERE ten_vai_tro = 'bac_si';
  SELECT ma_vai_tro INTO v_role_pat    FROM public.vaitro WHERE ten_vai_tro = 'benh_nhan';

  PERFORM setseed(0.73);

  -- Extra doctors.
  FOR i IN 1..2 LOOP
    IF NOT EXISTS (SELECT 1 FROM public.taikhoan WHERE ten_dang_nhap = (ARRAY['bs.dinh.tuan@drmayday.local','bs.ngo.ha@drmayday.local'])[i]) THEN
      INSERT INTO public.nguoi (ho_ten, gioi_tinh, so_dien_thoai, ngay_sinh)
      VALUES (
        (ARRAY['Đinh Quốc Tuấn','Ngô Thanh Hà'])[i],
        (ARRAY['Nam','Nu'])[i],
        '090100020' || (3 + i),
        DATE '1983-06-15' + i * 520
      ) RETURNING ma_nguoi INTO v_person;
      INSERT INTO public.nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (v_person, v_branch);
      INSERT INTO public.taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa)
      VALUES (
        v_person,
        v_role_doctor,
        (ARRAY['bs.dinh.tuan@drmayday.local','bs.ngo.ha@drmayday.local'])[i],
        crypt('MayDay@2026', gen_salt('bf', 10))
      );
    END IF;
  END LOOP;

  SELECT array_agg(t.ma_nguoi ORDER BY t.ma_nguoi) INTO v_doctors
  FROM public.taikhoan t WHERE t.ma_vai_tro = v_role_doctor;
  v_ndoc := array_length(v_doctors, 1);

  -- Drug catalogue.
  FOR i IN 1..array_length(v_thuoc, 1) LOOP
    INSERT INTO public.thuoc (ma_thuoc, ten_thuoc, hoat_chat, nhom_dieu_tri)
    VALUES (v_thuoc[i][1], v_thuoc[i][2], v_thuoc[i][3], v_thuoc[i][4])
    ON CONFLICT (ma_thuoc) DO NOTHING;
  END LOOP;

  -- Wheal feature catalogue.
  IF NOT EXISTS (SELECT 1 FROM public.dacdiemsanphu) THEN
    INSERT INTO public.dacdiemsanphu (ten_dac_diem, mo_ta) VALUES
      ('Sẩn phù ranh giới rõ', 'Mảng phù nổi gờ, ranh giới rõ với vùng da lành'),
      ('Sẩn phù dạng vòng cung', 'Liên kết thành hình vòng hoặc cung lớn'),
      ('Quầng đỏ xung quanh', 'Viền ban đỏ bao quanh trung tâm nhạt màu');
  END IF;

  -- Ensure default patient 0912345678 also gets rich chronic records, visits, UAS7 & AAS7 if missing UAS7.
  SELECT b.ma_benh_nhan INTO v_pid
  FROM public.benhnhan b JOIN public.nguoi n ON n.ma_nguoi = b.ma_benh_nhan
  WHERE n.so_dien_thoai = '0912345678'
  LIMIT 1;
  IF v_pid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.chukytheodoiuas7 WHERE ma_benh_nhan = v_pid) THEN
    v_patients := v_patients || v_pid;
  END IF;

  -- 25 distinct fictional patients (0923000001 .. 0923000025).
  FOR i IN 1..25 LOOP
    v_male  := (i % 2 = 0);
    v_phone := '0923' || lpad(i::TEXT, 6, '0');
    INSERT INTO public.nguoi (ho_ten, gioi_tinh, so_dien_thoai, ngay_sinh, dia_chi_tinh_tp, dia_chi_xa_phuong, dia_chi_so_nha_thon_pho)
    VALUES (
      ho[1 + i % 10] || ' ' || CASE WHEN v_male THEN ten_nam[1 + (i / 2) % 10] ELSE ten_nu[1 + (i / 2) % 10] END,
      CASE WHEN v_male THEN 'Nam' ELSE 'Nu' END,
      v_phone,
      DATE '1965-02-01' + ((i * 547) % 15500),
      tinh[1 + i % 8],
      'Phường ' || (1 + i % 10),
      'Số ' || (24 + i * 5) || ' đường ' || duong[1 + i % 6]
    ) RETURNING ma_nguoi INTO v_pid;

    INSERT INTO public.benhnhan (ma_benh_nhan, ma_his, nghe_nghiep, dan_toc, bhyt_so_the, bhyt_gia_tri_den, nguoi_nha_ho_ten_dia_chi, nguoi_nha_so_dien_thoai)
    VALUES (
      v_pid, 'DMY' || lpad(i::TEXT, 6, '0'), nghe[1 + i % 5], 'Kinh',
      'GD4' || lpad((8100000 + i * 211)::TEXT, 10, '0'), CURRENT_DATE + 180 + i * 7,
      'Người thân bệnh nhân #' || i, '0977' || lpad(i::TEXT, 6, '0')
    );

    INSERT INTO public.taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa)
    VALUES (v_pid, v_role_pat, v_phone, crypt('Patient@2026', gen_salt('bf', 10)));

    v_patients := v_patients || v_pid;
  END LOOP;

  -- Records, visits, prescriptions, UAS7 & AAS7 diaries, and notifications.
  FOR i IN 1..array_length(v_patients, 1) LOOP
    v_pid  := v_patients[i];
    v_doc  := v_doctors[1 + i % v_ndoc];
    v_kind := CASE WHEN i = 1 THEN 4 ELSE i % 5 END; -- default patient gets both chronic + acute

    IF v_kind IN (0, 1, 2, 4) THEN
      v_nvisits := 2 + i % 3;
      INSERT INTO public.hosobenhan (
        ma_benh_nhan, loai_benh_an, thoi_diem_kham_lan_dau, chan_doan_ban_dau_phong_kham, trang_thai,
        tien_su_gia_dinh, tien_su_gia_dinh_ghi_ro, da_dieu_tri_truoc_kham, thoi_gian_khoi_phat_tuan
      ) VALUES (
        v_pid, 'MAN', (CURRENT_DATE - (v_nvisits * 28 + 3 + i % 7))::TIMESTAMPTZ, 'Mày đay mạn tính tự phát',
        CASE WHEN i % 8 = 0 THEN 'completed' ELSE 'in_progress' END,
        (ARRAY['Co','Khong','Khong ro'])[1 + i % 3],
        CASE WHEN i % 3 = 0 THEN 'Anh trai có tiền sử viêm mũi dị ứng theo mùa' END,
        (i % 2 = 1), 8 + (i * 5) % 36
      ) RETURNING ma_ho_so INTO v_rec;

      INSERT INTO public.benhanmaydayman (ma_ho_so, chan_doan_chinh, phan_nhom_csu, bieu_hien_qua_trinh_benh, may_day_cholinergic, may_day_do_lanh)
      VALUES (v_rec, chan_doan[1 + i % 6], nhom_csu[1 + i % 4], bieu_hien[1 + i % 3], (i % 3 = 0), (i % 4 = 0));

      FOR k IN 1..v_nvisits LOOP
        v_day := CURRENT_DATE - (v_nvisits - k) * 28 - (i % 6);
        IF k = v_nvisits AND i % 4 = 0 THEN
          v_day := CURRENT_DATE;
        END IF;
        INSERT INTO public.phienkham (
          ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu, sot, ngay_hen_tai_kham, tom_tat_buoi_kham, dan_do, trang_thai
        ) VALUES (
          v_rec, v_doc, 'MAN', v_day, k, false, v_day + 28,
          tom_tat[1 + (i + k) % 5], 'Uống thuốc đúng giờ, ghi nhật ký UAS7 hằng ngày và tránh NSAID.',
          CASE WHEN k = v_nvisits AND i % 4 = 0 AND i % 8 <> 0 THEN 'draft' ELSE 'completed' END
        ) RETURNING ma_phien_kham INTO v_visit;

        INSERT INTO public.phienkhamman (
          ma_phien_kham, hien_tai_co_san_phu, hien_tai_co_phu_mach, so_lan_phu_mach_dot_nay, diem_aas7, vi_tri_san_phu
        ) VALUES (
          v_visit, true, (i % 2 = 0), (i + k) % 3, GREATEST(0, 20 - k * 3 + (i % 5)),
          (ARRAY['Cẳng tay và vai','Lưng và bụng','Hai chi dưới','Vùng cổ và ngực'])[1 + (i + k) % 4]
        );

        IF k = v_nvisits - 1 AND i % 2 = 1 THEN
          INSERT INTO public.baocaotruoctaikham (
            ma_phien_kham, tinh_trang_dung_thuoc, ly_do_khong_tuan_thu, co_tac_dung_phu, tac_dung_phu_ghi_ro,
            muc_do_dap_ung, cau_hoi_cho_bac_si, ma_tai_khoan_cap_nhat
          )
          SELECT v_visit,
            CASE WHEN i % 4 = 1 THEN 'dung_khong_deu' ELSE 'dung_deu' END,
            CASE WHEN i % 4 = 1 THEN '["quen_uong"]'::JSONB END,
            i % 4 = 1, CASE WHEN i % 4 = 1 THEN 'Khô miệng nhẹ buổi sáng' END,
            (ARRAY['do_nhieu','do_mot_phan','khong_do'])[1 + i % 3],
            'Tôi có thể tập thể dục cường độ vừa khi đang dùng thuốc không?', t.ma_tai_khoan
          FROM public.taikhoan t WHERE t.ma_nguoi = v_pid;
        END IF;
      END LOOP;

      INSERT INTO public.donthuoc (ma_ho_so, ma_phien_kham, ngay_ke_don, trang_thai_don, ghi_chu_dieu_tri)
      VALUES (v_rec, v_visit, v_day, CASE WHEN i % 8 = 0 THEN 'HOAN_THANH' ELSE 'DANG_DIEU_TRI' END, 'Uống trước ăn sáng 1 giờ, tái khám sau 4 tuần.')
      RETURNING ma_don_thuoc INTO v_rx;
      INSERT INTO public.chitietdonthuoc (ma_don_thuoc, ma_thuoc, lieu_dung, thoi_gian_dung)
      VALUES (v_rx, v_thuoc[1 + i % 5][1], '1 viên x 1 lần/ngày', '28 ngày');
      IF i % 3 = 1 THEN
        INSERT INTO public.chitietdonthuoc (ma_don_thuoc, ma_thuoc, lieu_dung, thoi_gian_dung)
        VALUES (v_rx, v_thuoc[6 + i % 3][1], 'Theo hướng dẫn bác sĩ', '8 tuần');
      END IF;

      -- UAS7: 4 weekly cycles (3 completed, 1 currently active).
      v_base := 2 + i % 2;
      FOR w IN 0..3 LOOP
        v_start := CURRENT_DATE - 23 + 7 * w;
        INSERT INTO public.chukytheodoiuas7 (ma_benh_nhan, ngay_bat_dau, ngay_ket_thuc, trang_thai_chu_ky)
        VALUES (v_pid, v_start, v_start + 6, CASE WHEN w < 3 THEN 'HOAN_THANH' ELSE 'DANG_THEO_DOI' END)
        RETURNING ma_chu_ky INTO v_cycle;
        FOR d IN 1..7 LOOP
          v_day := v_start + d - 1;
          CONTINUE WHEN v_day > CURRENT_DATE;
          CONTINUE WHEN w < 3 AND random() < 0.08;
          v_hss := LEAST(3, GREATEST(0, round(v_base - w * 0.45 + random() * 1.8 - 0.7)::INT));
          v_iss := LEAST(3, GREATEST(0, round(v_base - w * 0.45 + random() * 1.8 - 0.7)::INT));
          INSERT INTO public.nhatkyuashangngay (ma_chu_ky, ma_ho_so_man, ma_benh_nhan, ngay_cham_diem, ngay_thu_may_trong_chu_ky, diem_san_phu_hss, diem_ngua_iss, trang_thai_ngay)
          VALUES (v_cycle, v_rec, v_pid, v_day, d, v_hss, v_iss, 'HOP_LE');
        END LOOP;
      END LOOP;

      -- AAS7 diary for the last 10 days (skip existing dates for default patient).
      FOR d IN 0..9 LOOP
        v_day := CURRENT_DATE - d;
        IF NOT EXISTS (SELECT 1 FROM public.nhatkyaashangngay WHERE ma_benh_nhan = v_pid AND ngay_theo_doi = v_day) THEN
          v_flare := random() < 0.35;
          INSERT INTO public.nhatkyaashangngay (ma_benh_nhan, ma_ho_so_man, ngay_theo_doi, co_dot_sung_phu, muc_kho_chiu, han_che_hoat_dong, anh_huong_ngoai_hinh, do_nang_tong_the)
          VALUES (
            v_pid, v_rec, v_day, v_flare,
            CASE WHEN v_flare THEN 1 + (random() * 2)::INT END,
            CASE WHEN v_flare THEN (random() * 2)::INT END,
            CASE WHEN v_flare THEN 1 + (random() * 2)::INT END,
            CASE WHEN v_flare THEN 1 + (random() * 2)::INT END
          );
        END IF;
      END LOOP;
    END IF;

    IF v_kind IN (3, 4) THEN
      INSERT INTO public.hosobenhan (
        ma_benh_nhan, loai_benh_an, thoi_diem_kham_lan_dau, chan_doan_ban_dau_phong_kham, trang_thai, tien_su_gia_dinh, da_dieu_tri_truoc_kham
      ) VALUES (
        v_pid, 'CAP', (CURRENT_DATE - 2 - i % 15)::TIMESTAMPTZ, 'Mày đay cấp tính',
        CASE WHEN i % 5 = 0 THEN 'completed' ELSE 'in_progress' END, 'Khong', false
      ) RETURNING ma_ho_so INTO v_rec;

      INSERT INTO public.benhanmaydaycap (
        ma_ho_so, nhap_vien, cd_may_day_cap_thong_thuong, cd_may_day_cap_nang, co_nghi_ngo_dot_nay, ten_yeu_to_nghi_ngo, da_dieu_tri_benh_dot_nay, tuoi_lan_dau_bi_benh, so_lan_may_day_cap_truoc
      ) VALUES (v_rec, false, true, false, true, yeu_to_cap[1 + i % 6], true, 22 + i % 25, i % 2);

      v_day := CURRENT_DATE - (i % 14);
      INSERT INTO public.phienkham (ma_ho_so, ma_bac_si, loai_benh_an, ngay_kham, lan_kham_thu, sot, ngay_hen_tai_kham, tom_tat_buoi_kham, trang_thai)
      VALUES (v_rec, v_doc, 'CAP', v_day, 1, false, v_day + 7, 'Khởi phát cấp tính sau ăn thực phẩm nghi ngờ, chưa có dấu hiệu phản vệ.', 'completed')
      RETURNING ma_phien_kham INTO v_visit;
      INSERT INTO public.phienkhamcap (ma_phien_kham, co_san_phu, co_anh_san_phu, so_lan_non)
      VALUES (v_visit, true, (i % 2 = 0), 0);

      INSERT INTO public.donthuoc (ma_ho_so, ma_phien_kham, ngay_ke_don, trang_thai_don, ghi_chu_dieu_tri)
      VALUES (v_rec, v_visit, v_day, 'DANG_DIEU_TRI', 'Uống liên tục 7 ngày, tái khám nếu sẩn phù còn tái diễn.')
      RETURNING ma_don_thuoc INTO v_rx;
      INSERT INTO public.chitietdonthuoc (ma_don_thuoc, ma_thuoc, lieu_dung, thoi_gian_dung)
      VALUES (v_rx, v_thuoc[1 + (i + 1) % 5][1], '1 viên x 1 lần/ngày', '7 ngày');
    END IF;

    -- Notifications for newly created patients (skip duplicating for 0912345678, handled in dev-seed-notifications.sql).
    IF i > 1 THEN
      SELECT ma_tai_khoan INTO v_account FROM public.taikhoan WHERE ma_nguoi = v_pid;
      IF v_account IS NOT NULL THEN
        INSERT INTO public.thongbao (ma_tai_khoan, tieu_de, noi_dung, loai, da_doc, thoi_diem_doc, thoi_diem_tao)
        VALUES
          (v_account, 'Nhắc lịch tái khám chuyên khoa', 'Lịch tái khám dự kiến của bạn vào ngày ' || to_char(CURRENT_DATE + 4 + i % 9, 'DD/MM/YYYY') || '.', 'appointment', false, NULL, now() - interval '2 hours'),
          (v_account, 'Cập nhật kết quả cận lâm sàng', 'Kết quả xét nghiệm định kỳ đã được bác sĩ ghi nhận vào hồ sơ.', 'lab_result', (i % 2 = 1), CASE WHEN i % 2 = 1 THEN now() - interval '1 day' END, now() - interval '2 days'),
          (v_account, 'Nhắc nhập nhật ký triệu chứng', 'Hãy dành 1 phút chấm điểm sẩn phù & ngứa hôm nay nhé.', 'general', true, now() - interval '4 days', now() - interval '5 days');
      END IF;
    END IF;
  END LOOP;

  RAISE NOTICE 'drmayday bulk seed applied: % patients, % doctors', array_length(v_patients, 1), v_ndoc;
END;
$$;

SELECT
  (SELECT count(*) FROM public.benhnhan)            AS patients,
  (SELECT count(*) FROM public.hosobenhan)          AS records,
  (SELECT count(*) FROM public.phienkham)           AS visits,
  (SELECT count(*) FROM public.chukytheodoiuas7)    AS uas7_cycles,
  (SELECT count(*) FROM public.nhatkyuashangngay)   AS uas7_days,
  (SELECT count(*) FROM public.nhatkyaashangngay)   AS aas7_days,
  (SELECT count(*) FROM public.donthuoc)            AS prescriptions,
  (SELECT count(*) FROM public.baocaotruoctaikham)  AS pre_visit_reports,
  (SELECT count(*) FROM public.thongbao)            AS notifications;
