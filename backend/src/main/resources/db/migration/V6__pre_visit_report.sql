-- B.9: bệnh nhân tự báo cáo tuân thủ / tác dụng phụ / đáp ứng trước mỗi lần tái khám.
-- Mỗi phiên khám MẠN đã hẹn tái khám có tối đa 1 báo cáo (cho giai đoạn đến lần tái khám kế tiếp).
CREATE TABLE public.baocaotruoctaikham (
    ma_bao_cao                 BIGINT GENERATED ALWAYS AS IDENTITY,
    ma_phien_kham              BIGINT NOT NULL,
    loai_benh_an               TEXT GENERATED ALWAYS AS ('MAN'::TEXT) STORED,
    tinh_trang_dung_thuoc      VARCHAR(30) NOT NULL,
    ly_do_khong_tuan_thu       JSONB,
    ly_do_khong_tuan_thu_khac  TEXT,
    co_tac_dung_phu            BOOLEAN NOT NULL,
    tac_dung_phu_ghi_ro        TEXT,
    muc_do_dap_ung             VARCHAR(30) NOT NULL,
    cau_hoi_cho_bac_si         TEXT,
    ma_tai_khoan_cap_nhat      BIGINT NOT NULL,
    thoi_diem_tao              TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_baocaotruoctaikham PRIMARY KEY (ma_bao_cao),
    CONSTRAINT uq_baocaotruoctaikham_phien_kham UNIQUE (ma_phien_kham),
    CONSTRAINT fk_baocaotruoctaikham_phienkham FOREIGN KEY (ma_phien_kham, loai_benh_an)
        REFERENCES public.phienkham (ma_phien_kham, loai_benh_an) ON DELETE CASCADE,
    CONSTRAINT fk_baocaotruoctaikham_taikhoan FOREIGN KEY (ma_tai_khoan_cap_nhat)
        REFERENCES public.taikhoan (ma_tai_khoan) ON DELETE RESTRICT,
    CONSTRAINT ck_baocaotruoctaikham_tinh_trang CHECK (tinh_trang_dung_thuoc IN ('dung_deu', 'dung_khong_deu', 'tu_dung_thuoc', 'khong_duoc_ke_don')),
    CONSTRAINT ck_baocaotruoctaikham_dap_ung CHECK (muc_do_dap_ung IN ('het_trieu_chung', 'do_nhieu', 'do_mot_phan', 'khong_do', 'nang_hon')),
    -- lý do: mảng mã, bắt buộc (khác rỗng) đúng khi không dùng đều hoặc đã tự dừng
    CONSTRAINT ck_baocaotruoctaikham_ly_do_kieu CHECK (
        ly_do_khong_tuan_thu IS NULL OR jsonb_typeof(ly_do_khong_tuan_thu) = 'array'
    ),
    CONSTRAINT ck_baocaotruoctaikham_ly_do_dieu_kien CHECK (
        (tinh_trang_dung_thuoc IN ('dung_khong_deu', 'tu_dung_thuoc'))
        = (ly_do_khong_tuan_thu IS NOT NULL AND jsonb_array_length(ly_do_khong_tuan_thu) > 0)
    ),
    CONSTRAINT ck_baocaotruoctaikham_ly_do_khac CHECK (
        (ly_do_khong_tuan_thu_khac IS NOT NULL AND btrim(ly_do_khong_tuan_thu_khac) <> '')
        = COALESCE(ly_do_khong_tuan_thu @> '["khac"]'::jsonb, FALSE)
    ),
    CONSTRAINT ck_baocaotruoctaikham_tac_dung_phu CHECK (
        co_tac_dung_phu = (tac_dung_phu_ghi_ro IS NOT NULL AND btrim(tac_dung_phu_ghi_ro) <> '')
    ),
    CONSTRAINT ck_baocaotruoctaikham_thoi_gian CHECK (thoi_diem_cap_nhat >= thoi_diem_tao)
);

CREATE TRIGGER trg_baocaotruoctaikham_cap_nhat
    BEFORE UPDATE ON public.baocaotruoctaikham FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');

COMMENT ON TABLE public.baocaotruoctaikham IS
    'B.9: bệnh nhân tự đánh giá tuân thủ và đáp ứng điều trị trước mỗi lần tái khám; gắn với phiên khám MẠN đã hẹn tái khám.';
