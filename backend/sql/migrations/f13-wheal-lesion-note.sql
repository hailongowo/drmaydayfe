ALTER TABLE public.chitiettonthuongsanphu ADD COLUMN IF NOT EXISTS ghi_chu TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_wheal_feature_normalized_name
    ON public.dacdiemsanphu (lower(btrim(ten_dac_diem)));
