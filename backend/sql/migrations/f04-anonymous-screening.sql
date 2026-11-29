-- Record the positive screening before the user decides whether to open the dialer.
BEGIN;
ALTER TABLE public.sanglocbaodongdo
    DROP CONSTRAINT IF EXISTS ck_sanglocbaodongdo_xac_nhan,
    ADD CONSTRAINT ck_sanglocbaodongdo_xac_nhan
        CHECK (co_nguy_co_phan_ve OR xac_nhan_muon_goi_cap_cuu IS NULL);
COMMIT;
