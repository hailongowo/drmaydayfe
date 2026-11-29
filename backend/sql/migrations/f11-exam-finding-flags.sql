ALTER TABLE public.phienkhamcap
    ADD COLUMN IF NOT EXISTS co_trieu_chung_da BOOLEAN,
    ADD COLUMN IF NOT EXISTS co_trieu_chung_ho_hap BOOLEAN,
    ADD COLUMN IF NOT EXISTS co_trieu_chung_tuan_hoan BOOLEAN,
    ADD COLUMN IF NOT EXISTS co_trieu_chung_tieu_hoa BOOLEAN,
    ADD COLUMN IF NOT EXISTS trieu_chung_khac TEXT;

ALTER TABLE public.phienkhamman
    ADD COLUMN IF NOT EXISTS co_anh_san_phu BOOLEAN,
    ADD COLUMN IF NOT EXISTS co_anh_phu_mach BOOLEAN,
    ADD COLUMN IF NOT EXISTS thoi_gian_ton_tai_san_phu TEXT;
