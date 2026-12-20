CREATE TABLE public.mauphieukham (
    ma_mau_phieu         VARCHAR(100),
    ten_mau_phieu        VARCHAR(255) NOT NULL,
    mo_ta                TEXT,
    phien_ban            VARCHAR(50) NOT NULL DEFAULT '1.0',
    dang_hoat_dong       BOOLEAN NOT NULL DEFAULT TRUE,
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_mauphieukham PRIMARY KEY (ma_mau_phieu),
    CONSTRAINT ck_mauphieukham_ma CHECK (btrim(ma_mau_phieu) <> ''),
    CONSTRAINT ck_mauphieukham_ten CHECK (btrim(ten_mau_phieu) <> ''),
    CONSTRAINT ck_mauphieukham_phien_ban CHECK (btrim(phien_ban) <> ''),
    CONSTRAINT ck_mauphieukham_thoi_gian CHECK (
        thoi_diem_cap_nhat >= thoi_diem_tao
    )
);

CREATE TABLE public.phanmauphieu (
    ma_phan              BIGINT GENERATED ALWAYS AS IDENTITY,
    ma_mau_phieu         VARCHAR(100) NOT NULL,
    tieu_de              VARCHAR(255) NOT NULL,
    thu_tu               INTEGER,
    bat_buoc             BOOLEAN NOT NULL DEFAULT FALSE,
    nguoi_dien           VARCHAR(20) NOT NULL DEFAULT 'both',
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_phanmauphieu PRIMARY KEY (ma_phan),
    CONSTRAINT fk_phanmauphieu_mauphieukham
        FOREIGN KEY (ma_mau_phieu)
        REFERENCES public.mauphieukham (ma_mau_phieu)
        ON DELETE CASCADE,
    CONSTRAINT ck_phanmauphieu_tieu_de CHECK (btrim(tieu_de) <> ''),
    CONSTRAINT ck_phanmauphieu_thu_tu CHECK (thu_tu IS NULL OR thu_tu >= 0),
    CONSTRAINT ck_phanmauphieu_nguoi_dien CHECK (
        nguoi_dien IN ('patient', 'doctor', 'both')
    ),
    CONSTRAINT ck_phanmauphieu_thoi_gian CHECK (
        thoi_diem_cap_nhat >= thoi_diem_tao
    )
);

CREATE TABLE public.cauhoimauphieu (
    ma_cau_hoi           VARCHAR(50),
    ma_phan              BIGINT NOT NULL,
    noi_dung             TEXT NOT NULL,
    loai_cau_hoi         VARCHAR(50) NOT NULL,
    goi_y_nhap           VARCHAR(255),
    thu_tu               INTEGER,
    bat_buoc             BOOLEAN NOT NULL DEFAULT FALSE,
    ma_cau_hoi_cha       VARCHAR(50),
    dieu_kien_hien_thi   JSONB,
    quy_tac_dieu_kien    JSONB,
    van_ban_tro_giup     TEXT,
    cho_phep_anh         BOOLEAN NOT NULL DEFAULT FALSE,
    ban_nhap_tra_loi     VARCHAR(255),
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_cauhoimauphieu PRIMARY KEY (ma_cau_hoi),
    CONSTRAINT fk_cauhoimauphieu_phanmauphieu
        FOREIGN KEY (ma_phan)
        REFERENCES public.phanmauphieu (ma_phan)
        ON DELETE CASCADE,
    CONSTRAINT fk_cauhoimauphieu_cauhoi_cha
        FOREIGN KEY (ma_cau_hoi_cha)
        REFERENCES public.cauhoimauphieu (ma_cau_hoi)
        ON DELETE SET NULL,
    CONSTRAINT ck_cauhoimauphieu_ma CHECK (btrim(ma_cau_hoi) <> ''),
    CONSTRAINT ck_cauhoimauphieu_noi_dung CHECK (btrim(noi_dung) <> ''),
    CONSTRAINT ck_cauhoimauphieu_loai CHECK (
        loai_cau_hoi IN (
            'text', 'number', 'date', 'radio', 'checkbox',
            'image_upload', 'label', 'group_questions', 'mix_text_image'
        )
    ),
    CONSTRAINT ck_cauhoimauphieu_thu_tu CHECK (thu_tu IS NULL OR thu_tu >= 0),
    CONSTRAINT ck_cauhoimauphieu_cha_khac_chinh CHECK (
        ma_cau_hoi_cha IS NULL OR ma_cau_hoi_cha <> ma_cau_hoi
    ),
    CONSTRAINT ck_cauhoimauphieu_thoi_gian CHECK (
        thoi_diem_cap_nhat >= thoi_diem_tao
    )
);

CREATE TABLE public.luachoncauhoi (
    ma_lua_chon          BIGINT GENERATED ALWAYS AS IDENTITY,
    ma_cau_hoi           VARCHAR(50) NOT NULL,
    noi_dung_lua_chon    VARCHAR(255) NOT NULL,
    gia_tri_lua_chon     VARCHAR(50) NOT NULL,
    thu_tu               INTEGER,
    cho_nhap_them        BOOLEAN NOT NULL DEFAULT FALSE,
    yeu_cau_tai_anh      BOOLEAN NOT NULL DEFAULT FALSE,
    nhan_tai_anh         VARCHAR(255),
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_luachoncauhoi PRIMARY KEY (ma_lua_chon),
    CONSTRAINT fk_luachoncauhoi_cauhoimauphieu
        FOREIGN KEY (ma_cau_hoi)
        REFERENCES public.cauhoimauphieu (ma_cau_hoi)
        ON DELETE CASCADE,
    CONSTRAINT uq_luachoncauhoi_cauhoi_gia_tri
        UNIQUE (ma_cau_hoi, gia_tri_lua_chon),
    CONSTRAINT uq_luachoncauhoi_cauhoi_lua_chon
        UNIQUE (ma_cau_hoi, ma_lua_chon),
    CONSTRAINT ck_luachoncauhoi_noi_dung CHECK (btrim(noi_dung_lua_chon) <> ''),
    CONSTRAINT ck_luachoncauhoi_gia_tri CHECK (btrim(gia_tri_lua_chon) <> ''),
    CONSTRAINT ck_luachoncauhoi_thu_tu CHECK (thu_tu IS NULL OR thu_tu >= 0),
    CONSTRAINT ck_luachoncauhoi_thoi_gian CHECK (
        thoi_diem_cap_nhat >= thoi_diem_tao
    )
);

CREATE TABLE public.cautraloi (
    ma_cau_tra_loi       BIGINT GENERATED ALWAYS AS IDENTITY,
    ma_ho_so             BIGINT NOT NULL,
    ma_cau_hoi           VARCHAR(50) NOT NULL,
    ma_lua_chon          BIGINT,
    noi_dung_tra_loi     TEXT,
    gia_tri_tra_loi      JSONB,
    ma_nguoi_tra_loi     BIGINT,
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_cautraloi PRIMARY KEY (ma_cau_tra_loi),
    CONSTRAINT fk_cautraloi_hosobenhan
        FOREIGN KEY (ma_ho_so)
        REFERENCES public.hosobenhan (ma_ho_so)
        ON DELETE CASCADE,
    CONSTRAINT fk_cautraloi_cauhoimauphieu
        FOREIGN KEY (ma_cau_hoi)
        REFERENCES public.cauhoimauphieu (ma_cau_hoi)
        ON DELETE RESTRICT,
    CONSTRAINT fk_cautraloi_luachoncauhoi
        FOREIGN KEY (ma_cau_hoi, ma_lua_chon)
        REFERENCES public.luachoncauhoi (ma_cau_hoi, ma_lua_chon)
        ON DELETE RESTRICT,
    CONSTRAINT uq_cautraloi_hoso_cauhoi UNIQUE (ma_ho_so, ma_cau_hoi),
    CONSTRAINT ck_cautraloi_thoi_gian CHECK (
        thoi_diem_cap_nhat >= thoi_diem_tao
    )
);

CREATE TABLE public.anhcautraloi (
    ma_anh_cau_tra_loi   BIGINT GENERATED ALWAYS AS IDENTITY,
    ma_cau_tra_loi       BIGINT NOT NULL,
    ma_tep_dinh_kem      BIGINT NOT NULL,
    gia_tri_lua_chon     VARCHAR(255),
    thoi_diem_tao        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    thoi_diem_cap_nhat   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_anhcautraloi PRIMARY KEY (ma_anh_cau_tra_loi),
    CONSTRAINT fk_anhcautraloi_cautraloi
        FOREIGN KEY (ma_cau_tra_loi)
        REFERENCES public.cautraloi (ma_cau_tra_loi)
        ON DELETE CASCADE,
    CONSTRAINT fk_anhcautraloi_tepdinhkem
        FOREIGN KEY (ma_tep_dinh_kem)
        REFERENCES public.tepdinhkem (ma_tep_dinh_kem)
        ON DELETE CASCADE,
    CONSTRAINT uq_anhcautraloi_cautraloi_tep
        UNIQUE (ma_cau_tra_loi, ma_tep_dinh_kem),
    CONSTRAINT ck_anhcautraloi_gia_tri CHECK (
        gia_tri_lua_chon IS NULL OR btrim(gia_tri_lua_chon) <> ''
    ),
    CONSTRAINT ck_anhcautraloi_thoi_gian CHECK (
        thoi_diem_cap_nhat >= thoi_diem_tao
    )
);

ALTER TABLE public.hosobenhan
    ADD COLUMN ma_mau_phieu VARCHAR(100),
    ADD COLUMN ma_bac_si_phu_trach BIGINT,
    ADD COLUMN ma_tai_khoan_tao BIGINT,
    ADD COLUMN thoi_diem_tao TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN thoi_diem_cap_nhat TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN thoi_diem_hoan_thanh TIMESTAMPTZ,
    ADD COLUMN huong_dan TEXT;

ALTER TABLE public.hosobenhan
    ADD CONSTRAINT fk_hosobenhan_mauphieukham
        FOREIGN KEY (ma_mau_phieu)
        REFERENCES public.mauphieukham (ma_mau_phieu)
        ON DELETE RESTRICT,
    ADD CONSTRAINT fk_hosobenhan_bacsi_phu_trach
        FOREIGN KEY (ma_bac_si_phu_trach)
        REFERENCES public.nhanvien (ma_nhan_vien)
        ON DELETE SET NULL,
    ADD CONSTRAINT fk_hosobenhan_taikhoan_tao
        FOREIGN KEY (ma_tai_khoan_tao)
        REFERENCES public.taikhoan (ma_tai_khoan)
        ON DELETE SET NULL,
    ADD CONSTRAINT ck_hosobenhan_hoan_thanh CHECK (
        thoi_diem_hoan_thanh IS NULL
        OR thoi_diem_hoan_thanh >= thoi_diem_tao
    );

ALTER TABLE public.tepdinhkem
    DROP CONSTRAINT fk_tepdinhkem_hosobenhan;

ALTER TABLE public.tepdinhkem
    ALTER COLUMN ma_ho_so DROP NOT NULL;

ALTER TABLE public.tepdinhkem
    ADD CONSTRAINT fk_tepdinhkem_hosobenhan
        FOREIGN KEY (ma_ho_so)
        REFERENCES public.hosobenhan (ma_ho_so)
        ON DELETE SET NULL;

CREATE INDEX idx_phanmauphieu_mauphieukham
    ON public.phanmauphieu (ma_mau_phieu);
CREATE INDEX idx_cauhoimauphieu_phan
    ON public.cauhoimauphieu (ma_phan);
CREATE INDEX idx_cauhoimauphieu_cauhoi_cha
    ON public.cauhoimauphieu (ma_cau_hoi_cha);
CREATE INDEX idx_luachoncauhoi_cauhoi
    ON public.luachoncauhoi (ma_cau_hoi);
CREATE INDEX idx_cautraloi_cauhoi
    ON public.cautraloi (ma_cau_hoi);
CREATE INDEX idx_cautraloi_nguoi_tra_loi
    ON public.cautraloi (ma_nguoi_tra_loi);
CREATE INDEX idx_anhcautraloi_tepdinhkem
    ON public.anhcautraloi (ma_tep_dinh_kem);
CREATE INDEX idx_hosobenhan_mauphieukham
    ON public.hosobenhan (ma_mau_phieu);
CREATE INDEX idx_hosobenhan_bacsi_phu_trach
    ON public.hosobenhan (ma_bac_si_phu_trach);
CREATE INDEX idx_hosobenhan_taikhoan_tao
    ON public.hosobenhan (ma_tai_khoan_tao);
CREATE INDEX idx_hosobenhan_trang_thai
    ON public.hosobenhan (trang_thai);
CREATE INDEX idx_hosobenhan_benhnhan_thoi_diem_tao
    ON public.hosobenhan (ma_benh_nhan, thoi_diem_tao DESC);

CREATE TRIGGER trg_mauphieukham_cap_nhat
    BEFORE UPDATE ON public.mauphieukham FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');

CREATE TRIGGER trg_phanmauphieu_cap_nhat
    BEFORE UPDATE ON public.phanmauphieu FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');

CREATE TRIGGER trg_cauhoimauphieu_cap_nhat
    BEFORE UPDATE ON public.cauhoimauphieu FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');

CREATE TRIGGER trg_luachoncauhoi_cap_nhat
    BEFORE UPDATE ON public.luachoncauhoi FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');

CREATE TRIGGER trg_cautraloi_cap_nhat
    BEFORE UPDATE ON public.cautraloi FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');

CREATE TRIGGER trg_anhcautraloi_cap_nhat
    BEFORE UPDATE ON public.anhcautraloi FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');

CREATE TRIGGER trg_hosobenhan_cap_nhat
    BEFORE UPDATE ON public.hosobenhan FOR EACH ROW
    EXECUTE FUNCTION public.fn_cap_nhat_thoi_gian('protect_tao');
