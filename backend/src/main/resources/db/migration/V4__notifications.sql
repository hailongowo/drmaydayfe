CREATE TABLE public.thongbao (
    ma_thong_bao         BIGINT GENERATED ALWAYS AS IDENTITY,
    ma_tai_khoan         BIGINT NOT NULL,
    tieu_de              VARCHAR(255) NOT NULL,
    noi_dung             TEXT NOT NULL,
    loai                 VARCHAR(50) NOT NULL DEFAULT 'general',
    anh_dai_dien         VARCHAR(500),
    ma_tham_chieu        VARCHAR(100),
    da_doc               BOOLEAN NOT NULL DEFAULT FALSE,
    thoi_diem_doc        TIMESTAMPTZ,
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_thongbao PRIMARY KEY (ma_thong_bao),
    CONSTRAINT fk_thongbao_taikhoan
        FOREIGN KEY (ma_tai_khoan)
        REFERENCES public.taikhoan (ma_tai_khoan)
        ON DELETE CASCADE,
    CONSTRAINT ck_thongbao_loai CHECK (loai IN ('appointment', 'lab_result', 'general')),
    CONSTRAINT ck_thongbao_da_doc CHECK (da_doc = (thoi_diem_doc IS NOT NULL))
);

CREATE INDEX idx_thongbao_taikhoan_tao
    ON public.thongbao (ma_tai_khoan, thoi_diem_tao DESC, ma_thong_bao DESC);

CREATE TABLE public.tokenthietbi (
    ma_token             BIGINT GENERATED ALWAYS AS IDENTITY,
    ma_tai_khoan         BIGINT NOT NULL,
    fcm_token            VARCHAR(512) NOT NULL,
    loai_thiet_bi        VARCHAR(10) NOT NULL,
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_tokenthietbi PRIMARY KEY (ma_token),
    CONSTRAINT fk_tokenthietbi_taikhoan
        FOREIGN KEY (ma_tai_khoan)
        REFERENCES public.taikhoan (ma_tai_khoan)
        ON DELETE CASCADE,
    CONSTRAINT uq_tokenthietbi_fcm_token UNIQUE (fcm_token),
    CONSTRAINT ck_tokenthietbi_loai_thiet_bi CHECK (loai_thiet_bi IN ('android', 'ios', 'web'))
);

CREATE INDEX idx_tokenthietbi_taikhoan ON public.tokenthietbi (ma_tai_khoan);

COMMENT ON TABLE public.thongbao IS 'Hộp thư thông báo của từng tài khoản.';
COMMENT ON TABLE public.tokenthietbi IS 'FCM token của thiết bị; mỗi token chỉ thuộc một tài khoản (người đăng ký gần nhất).';
