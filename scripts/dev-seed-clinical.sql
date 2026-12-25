-- Fictional clinical enrichment data for local development:
-- lesion episodes, personal history, earlier episodes, red-alert screenings, extra branches,
-- prior treatment drugs, stop-drug instructions, triggers, chronic/acute lesion details,
-- PROMs, disease activity assessment, stimulation tests, and lab results.
-- Looks up IDs dynamically so it works on any local database. Each block is idempotent.

-- Extra clinic branches.
INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai)
SELECT v.ten, v.dia_chi, v.sdt, true
FROM (VALUES
  ('Cơ sở 2 - Phòng khám Da liễu Cầu Giấy', '45 Trần Thái Tông, Cầu Giấy, Hà Nội', '02437951234'),
  ('Cơ sở 3 - Phòng khám Da liễu Quận 3', '118 Võ Văn Tần, Quận 3, TP.HCM', '02839304567')
) AS v(ten, dia_chi, sdt)
WHERE NOT EXISTS (SELECT 1 FROM public.chinhanh c WHERE c.ten_chi_nhanh = v.ten);

-- Lesion episode for default patient 0912345678 (three body sites x three milestones).
DO $$
DECLARE
  v_pid     BIGINT;
  v_acc     BIGINT;
  v_rec     BIGINT;
  episode   BIGINT;
  site      BIGINT;
  file_id   BIGINT;
  place     TEXT;
  stage     TEXT;
  s         INT;
  m         INT;
  itch      INT[]  := ARRAY[5, 9, 2];
  stages    TEXT[] := ARRAY['Khởi phát', 'Đỉnh', 'Bình thường'];
  places    TEXT[] := ARRAY['Cổ tay phải', 'Vai trái', 'Vùng bụng'];
BEGIN
  IF EXISTS (SELECT 1 FROM public.dottonthuongda) THEN
    RAISE NOTICE 'dottonthuongda already has rows, skipped';
    RETURN;
  END IF;

  SELECT b.ma_benh_nhan, t.ma_tai_khoan INTO v_pid, v_acc
  FROM public.benhnhan b
  JOIN public.nguoi n ON n.ma_nguoi = b.ma_benh_nhan
  JOIN public.taikhoan t ON t.ma_nguoi = n.ma_nguoi
  WHERE n.so_dien_thoai = '0912345678'
  LIMIT 1;

  SELECT ma_ho_so INTO v_rec
  FROM public.hosobenhan
  WHERE ma_benh_nhan = v_pid AND loai_benh_an = 'MAN'
  ORDER BY ma_ho_so DESC
  LIMIT 1;

  IF v_pid IS NULL OR v_rec IS NULL THEN
    RAISE NOTICE 'no chronic record for 0912345678, skipped lesion episode';
    RETURN;
  END IF;

  INSERT INTO public.dottonthuongda (
    ma_benh_nhan, ma_ho_so_man, ten_dot_ton_thuong_da, thoi_diem_xuat_hien,
    ten_thuoc_dung_gan_thoi_diem_xuat_hien, chi_tiet_dot_ton_thuong
  ) VALUES (
    v_pid, v_rec, 'Đợt bùng phát mày đay mùa thu', now() - INTERVAL '18 days',
    'Aspirin 81mg', 'Sẩn phù rải rác vùng cổ tay và vai, ngứa tăng vào buổi tối.'
  ) RETURNING ma_dot_ton_thuong_da INTO episode;

  FOR s IN 1..3 LOOP
    place := places[s];
    INSERT INTO public.vitritonthuong (ma_dot_ton_thuong_da, vi_tri_co_the, thoi_diem_xuat_hien)
    VALUES (episode, place, now() - INTERVAL '18 days' + (s - 1) * INTERVAL '1 day')
    RETURNING ma_vi_tri_ton_thuong INTO site;

    FOR m IN 1..3 LOOP
      stage := stages[m];
      INSERT INTO public.tepdinhkem (
        ma_ho_so, ma_tai_khoan, ten_tep_goc, duong_dan_luu_tru, duong_dan_url,
        dinh_dang_tep, loai_phuong_tien, dung_luong_byte, phan_loai_muc_dich, mo_ta_tep
      ) VALUES (
        v_rec, v_acc, format('anh-da-%s-%s.jpg', s, m), format('seed/gallery/anh-da-%s-%s.jpg', s, m),
        format('https://example.invalid/seed/gallery/anh-da-%s-%s.jpg', s, m),
        'jpg', 'image/jpeg', 198000 + s * 1200 + m * 300, 'ANH_TON_THUONG', format('%s · %s', place, stage)
      ) RETURNING ma_tep_dinh_kem INTO file_id;

      INSERT INTO public.anhchuptonthuong (
        ma_tep_dinh_kem, ma_dot_ton_thuong_da, ma_vi_tri_ton_thuong, thoi_diem_chup, moc_tien_trien,
        diem_ngua_nrs, diem_dau_nrs, diem_bong_rat_nrs, so_luong_not_san, url_anh
      ) VALUES (
        file_id, episode, site, now() - INTERVAL '18 days' + ((s - 1) * 2 + (m - 1) * 5) * INTERVAL '1 day',
        stage, GREATEST(0, itch[m] - (s - 1)), GREATEST(0, itch[m] / 3), GREATEST(0, itch[m] - s - 1),
        GREATEST(0, itch[m] + 2), format('https://example.invalid/seed/gallery/anh-da-%s-%s.jpg', s, m)
      );
    END LOOP;
  END LOOP;
END $$;

-- Personal history for the first 5 records without one.
INSERT INTO public.tiensubanthan (
  ma_ho_so, tien_su_co_dia, co_dia_viem_da_co_dia, co_dia_hen, tien_su_di_ung, di_ung_thuoc, di_ung_thuoc_ghi_ro,
  tien_su_phan_ve, tien_su_tu_mien, tien_su_tuyen_giap, tien_su_viem_nhiem_man, tien_su_benh_khac
)
SELECT h.ma_ho_so, 'CO', true, false, 'CO', true, 'Dị ứng Amoxicillin và cua biển',
       false, false, false, false, false
FROM public.hosobenhan h
WHERE NOT EXISTS (SELECT 1 FROM public.tiensubanthan)
ORDER BY h.ma_ho_so
LIMIT 5;

-- Earlier episodes for chronic records.
INSERT INTO public.benhsucacdotbenhtruoc (
  ma_ho_so, tung_co_dot_tuong_tu, tuoi_khoi_phat, so_dot_truoc, kieu_dien_bien, bieu_hien_san_phu, bieu_hien_phu_mach,
  da_tung_nhap_vien, so_lan_nhap_vien, thoi_gian_tu_dot_gan_nhat, dien_bien_cac_dot_truoc
)
SELECT m.ma_ho_so, true, 26, 3, 'Tái phát theo mùa', true, true, 'Không', 0, 8,
       'Các đợt trước đáp ứng tốt sau 2 tuần dùng Bilastine 20mg mỗi ngày.'
FROM public.benhanmaydayman m
WHERE NOT EXISTS (SELECT 1 FROM public.benhsucacdotbenhtruoc)
ORDER BY m.ma_ho_so
LIMIT 5;

-- Prior treatment drugs & stop-drug instruction.
INSERT INTO public.chitietthuocdieutritruocdo (ten_thuoc, lieu_dung, thoi_gian_dung, tuan_thu, dap_ung)
SELECT v.ten, v.lieu, v.tg, v.tuan_thu, v.dap_ung
FROM (VALUES
  ('Bilastine 20mg', '1 viên trước ăn sáng', '4 tuần', 'Dùng đều', 'Đáp ứng tốt'),
  ('Rupatadine 10mg', '1 viên buổi tối', '3 tuần', 'Dùng đều', 'Đáp ứng một phần'),
  ('Ebastine 10mg', '1 viên mỗi ngày', '2 tuần', 'Quên vài ngày', 'Cải thiện nhẹ')
) AS v(ten, lieu, tg, tuan_thu, dap_ung)
WHERE NOT EXISTS (SELECT 1 FROM public.chitietthuocdieutritruocdo);

INSERT INTO public.chidanngungthuoc (ma_don_thuoc, thuoc_can_ngung, ngung_tu_ngay, thoi_gian_ngung_ngay, muc_dich)
SELECT d.ma_don_thuoc, 'Bilastine 20mg', CURRENT_DATE + 3, 5, 'Test kich thich'
FROM public.donthuoc d
WHERE d.ma_don_thuoc = (SELECT min(ma_don_thuoc) FROM public.donthuoc)
  AND NOT EXISTS (SELECT 1 FROM public.chidanngungthuoc);

-- Infection state & allergy onset circumstances.
INSERT INTO public.tinhtrangnhiemtrung (
  ma_ho_so, ho_hap_ho, ho_hap_dau_hong, ho_hap_hat_hoi, ho_hap_so_mui, ho_hap_thoi_gian, ho_hap_khoang_cach,
  tiet_nieu_tieu_rat, tiet_nieu_tieu_buot, da_mun, da_nhot
)
SELECT h.ma_ho_so, true, false, true, true, 4, 3, false, false, false, false
FROM public.hosobenhan h
WHERE h.loai_benh_an = 'CAP'
  AND NOT EXISTS (SELECT 1 FROM public.tinhtrangnhiemtrung)
ORDER BY h.ma_ho_so DESC
LIMIT 1;

INSERT INTO public.hoancanhkhoiphatdiung (
  ma_ho_so, thuc_an_nghi_ngo, thuc_an_thoi_gian, thuc_an_tung_bi,
  thuoc_nghi_ngo, thuoc_thoi_gian, thuoc_tung_bi, thuoc_tien_su_ghi_ro,
  con_trung_tung_bi, khac_tung_bi
)
SELECT h.ma_ho_so, 'Tôm sú nướng', 3, false, 'Aspirin 81mg', 5, true, 'Từng nổi mẩn nhẹ sau dùng NSAID', false, false
FROM public.hosobenhan h
WHERE h.loai_benh_an = 'CAP'
  AND NOT EXISTS (SELECT 1 FROM public.hoancanhkhoiphatdiung)
ORDER BY h.ma_ho_so DESC
LIMIT 1;

-- Chronic & acute lesion details, PROMs, disease activity assessment.
INSERT INTO public.chitiettonthuongsanphu (
  ma_phien_kham, dang_ton_thuong, kich_thuoc, thoi_gian_ton_tai, thoi_diem, tinh_trang_dung_thuoc,
  ma_dac_diem_san_phu, so_luong, vi_tri
)
SELECT k.ma_phien_kham, 'Sẩn phù', 18 + (k.ma_phien_kham % 12), 5, now() - INTERVAL '2 days', 'Dùng đều',
       (SELECT min(ma_dac_diem_san_phu) FROM public.dacdiemsanphu), 5 + (k.ma_phien_kham % 4), 'Cẳng tay, vai và lưng'
FROM public.phienkhamman k
WHERE NOT EXISTS (SELECT 1 FROM public.chitiettonthuongsanphu)
ORDER BY k.ma_phien_kham DESC
LIMIT 10;

INSERT INTO public.chitiettonthuongcaptinh (
  ma_phien_kham, dang_ton_thuong, kich_thuoc_max_mm, kich_thuoc_min_mm, kich_thuoc_dong_deu_mm, loai_kich_thuoc,
  thoi_gian_ton_tai_tb, so_luong_san_phu, phu_mach_ben, vi_tri
)
SELECT k.ma_phien_kham, 'Sẩn phù', 35, 8, 20, 'Khong deu', 6, 10, false, 'Thân mình và hai cẳng tay'
FROM public.phienkhamcap k
WHERE NOT EXISTS (SELECT 1 FROM public.chitiettonthuongcaptinh)
ORDER BY k.ma_phien_kham DESC
LIMIT 5;

INSERT INTO public.ketquaproms (ma_phien_kham_man, uct_diem, aect_diem, act_diem_legacy, dlqi_diem, cu_q2ol_diem)
SELECT k.ma_phien_kham, 10 + (k.ma_phien_kham % 5), 11, 13, 5 + (k.ma_phien_kham % 4), 32.0
FROM public.phienkhamman k
WHERE NOT EXISTS (SELECT 1 FROM public.ketquaproms)
ORDER BY k.ma_phien_kham DESC
LIMIT 10;

INSERT INTO public.danhgiamucdohoatdongbenh (
  ma_phien_kham_man, du_du_lieu_7_ngay, ma_nguoi_danh_gia, thoi_diem_danh_gia,
  hss7_san_phu_khong_dung_thuoc, hss7_san_phu_dung_thuoc_deu, hss7_san_phu_dung_thuoc_khong_deu,
  iss7_ngua_khong_dung_thuoc, iss7_ngua_dung_thuoc_deu, iss7_ngua_dung_thuoc_khong_deu,
  uas7_tong_khong_dung_thuoc, uas7_tong_dung_thuoc_deu, uas7_tong_dung_thuoc_khong_deu, ghi_chu
)
SELECT k.ma_phien_kham, true, (SELECT min(ma_nhan_vien) FROM public.nhanvien), now() - INTERVAL '1 day',
       14, 8, 11, 13, 7, 10, 27, 15, 21,
       'UAS7 cải thiện rõ rệt khi duy trì Bilastine đều đặn.'
FROM public.phienkhamman k
WHERE NOT EXISTS (SELECT 1 FROM public.danhgiamucdohoatdongbenh)
ORDER BY k.ma_phien_kham DESC
LIMIT 3;

-- Stimulation tests.
DO $$
DECLARE
  visit RECORD;
  session_id BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.phiennghiemphapkichthich) THEN
    RAISE NOTICE 'phiennghiemphapkichthich already has rows, skipped';
    RETURN;
  END IF;

  FOR visit IN SELECT ma_phien_kham FROM public.phienkhamman ORDER BY ma_phien_kham DESC LIMIT 5 LOOP
    INSERT INTO public.phiennghiemphapkichthich (ma_phien_kham, ngung_khang_histamine, thoi_gian_ngung_histamine, ngung_corticoid)
    VALUES (visit.ma_phien_kham, true, 5, false)
    RETURNING ma_phien_nghiem_phap INTO session_id;

    INSERT INTO public.chitietketquanghiemphap (
      ma_phien_nghiem_phap, loai_nghiem_phap, la_can_nguyen_khac, ket_qua, nguong_gia_tri_so, don_vi_do, diem_ngua_nrs
    ) VALUES
      (session_id, 1, false, 'Duong tinh', 20, 'phut', 4),
      (session_id, 2, false, 'Am tinh', 20, 'phut', 0);
  END LOOP;
END $$;

-- Lab results for chronic and acute visits.
DO $$
DECLARE
  visit RECORD;
  result_id BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.ketquacanlamsang) THEN
    RAISE NOTICE 'ketquacanlamsang already has rows, skipped';
    RETURN;
  END IF;

  FOR visit IN SELECT ma_phien_kham FROM public.phienkhamman ORDER BY ma_phien_kham DESC LIMIT 3 LOOP
    INSERT INTO public.ketquacanlamsang (ma_phien_kham, loai_ket_qua_can_lam_sang, wbc, crp, ige_toan_phan, thoi_diem_thuc_hien)
    VALUES (visit.ma_phien_kham, 'MAN', 6.8, 2.4, 155, now() - INTERVAL '3 days')
    RETURNING ma_ket_qua_can_lam_sang INTO result_id;

    INSERT INTO public.ketquacanlamsangman (
      ma_ket_qua_can_lam_sang, test_huyet_thanh_tu_than, asst_duong_kinh_mm, ige_khang_tpo_ket_qua, bat_ket_qua,
      ige_khang_il24_ket_qua, eo, ba_bach_cau, anti_tpo, tsh, ft4, ft3, ana_hep2, sieu_am_tuyen_giap
    ) VALUES (
      result_id, 'Am tinh', NULL, 'Am tinh', 'Chua lam', 'Chua lam', 0.18, 0.04, 14, 2.1, 15.0, 4.4, 'Am tinh',
      'Nhu mô tuyến giáp đồng nhất, không có nhân.'
    );
  END LOOP;

  FOR visit IN SELECT ma_phien_kham FROM public.phienkhamcap ORDER BY ma_phien_kham DESC LIMIT 2 LOOP
    INSERT INTO public.ketquacanlamsang (ma_phien_kham, loai_ket_qua_can_lam_sang, wbc, crp, ige_toan_phan, thoi_diem_thuc_hien)
    VALUES (visit.ma_phien_kham, 'CAP', 9.1, 6.2, 210, now() - INTERVAL '2 days')
    RETURNING ma_ket_qua_can_lam_sang INTO result_id;

    INSERT INTO public.ketquacanlamsangcap (ma_ket_qua_can_lam_sang, lym, neu, plt, tryptase_cap, tryptase_nen)
    VALUES (result_id, 2.3, 5.9, 245, 11, 5);
  END LOOP;
END $$;
