BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_nhatkyuas_chuky_ngay
    ON public.nhatkyuashangngay (ma_chu_ky, ngay_cham_diem);

ALTER TABLE public.nhatkyuashangngay
    DROP CONSTRAINT IF EXISTS uq_nhatkyuas_benhnhan_ngay;

COMMIT;
