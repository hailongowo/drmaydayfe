-- Fictional notifications for local development (staff & default patient 0912345678).
-- Safe to run again: skips accounts that already have the sentinel notification title.

DO $$
DECLARE
  acc RECORD;
BEGIN
  FOR acc IN
    SELECT ma_tai_khoan, ten_dang_nhap
    FROM public.taikhoan
    WHERE ten_dang_nhap IN ('bs.hoang.minh@drmayday.local', 'dd.bui.trang@drmayday.local')
  LOOP
    IF EXISTS (SELECT 1 FROM public.thongbao WHERE ma_tai_khoan = acc.ma_tai_khoan AND tieu_de = 'Danh sách ca khám trong ngày') THEN
      RAISE NOTICE 'notifications of % already seeded, skipped', acc.ten_dang_nhap;
      CONTINUE;
    END IF;

    INSERT INTO public.thongbao (ma_tai_khoan, tieu_de, noi_dung, loai, ma_tham_chieu, da_doc, thoi_diem_doc, thoi_diem_tao) VALUES
      (acc.ma_tai_khoan, 'Danh sách ca khám trong ngày', 'Hôm nay bạn có 4 bệnh nhân hẹn tái khám chuyên khoa Da liễu.', 'appointment', NULL, false, NULL, now() - interval '15 minutes'),
      (acc.ma_tai_khoan, 'Kết quả xét nghiệm IgE mới', 'Phòng xét nghiệm vừa trả kết quả IgE toàn phần cho bệnh nhân theo dõi mạn tính.', 'lab_result', NULL, false, NULL, now() - interval '90 minutes'),
      (acc.ma_tai_khoan, 'Bệnh nhân cập nhật kho ảnh da', 'Có 3 ảnh tổn thương mới được tải lên cần bác sĩ đối chiếu.', 'general', NULL, false, NULL, now() - interval '4 hours'),
      (acc.ma_tai_khoan, 'Nhắc duyệt báo cáo trước tái khám', 'Bệnh nhân đã gửi báo cáo tuân thủ thuốc trước buổi khám tuần này.', 'general', NULL, true, now() - interval '1 day', now() - interval '2 days'),
      (acc.ma_tai_khoan, 'Thay đổi lịch phòng khám', 'Lịch hội chẩn chuyên môn tuần này chuyển sang chiều thứ Năm lúc 15:30.', 'appointment', NULL, true, now() - interval '3 days', now() - interval '4 days');
  END LOOP;
END $$;

DO $$
DECLARE
  acc RECORD;
BEGIN
  FOR acc IN
    SELECT t.ma_tai_khoan, t.ten_dang_nhap
    FROM public.taikhoan t
    JOIN public.nguoi n ON n.ma_nguoi = t.ma_nguoi
    WHERE t.ten_dang_nhap = '0912345678' OR n.so_dien_thoai = '0912345678'
  LOOP
    IF EXISTS (SELECT 1 FROM public.thongbao WHERE ma_tai_khoan = acc.ma_tai_khoan AND tieu_de = 'Nhắc nhập nhật ký triệu chứng hôm nay') THEN
      RAISE NOTICE 'notifications of % already seeded, skipped', acc.ten_dang_nhap;
      CONTINUE;
    END IF;

    INSERT INTO public.thongbao (ma_tai_khoan, tieu_de, noi_dung, loai, ma_tham_chieu, da_doc, thoi_diem_doc, thoi_diem_tao) VALUES
      (acc.ma_tai_khoan, 'Nhắc nhập nhật ký triệu chứng hôm nay', 'Bạn chưa chấm điểm sẩn phù & ngứa cho ngày hôm nay. Mở mục Nhật ký để cập nhật nhanh.', 'general', NULL, false, NULL, now() - interval '25 minutes'),
      (acc.ma_tai_khoan, 'Lịch tái khám tuần tới', 'Bác sĩ Hoàng Minh Khang hẹn tái khám đánh giá đáp ứng thuốc sau 4 tuần.', 'appointment', NULL, false, NULL, now() - interval '2 hours'),
      (acc.ma_tai_khoan, 'Đã có kết quả xét nghiệm máu', 'Kết quả cận lâm sàng định kỳ của bạn đã được cập nhật trong hồ sơ bệnh án.', 'lab_result', NULL, false, NULL, now() - interval '6 hours'),
      (acc.ma_tai_khoan, 'Bác sĩ đã xem kho ảnh tổn thương', 'Bác sĩ ghi nhận tình trạng sẩn phù đang cải thiện tốt, tiếp tục duy trì đơn thuốc hiện tại.', 'general', NULL, true, now() - interval '2 days', now() - interval '3 days');
  END LOOP;
END $$;
