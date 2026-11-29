-- PostgreSQL 16. Existing rooms keep their IDs, branches and exam references.
-- No department can be inferred for existing rooms.
BEGIN;

CREATE TABLE IF NOT EXISTS public.khoa (
    ma_khoa BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ma_chi_nhanh BIGINT NOT NULL REFERENCES public.chinhanh (ma_chi_nhanh) ON DELETE RESTRICT,
    ten_khoa VARCHAR(150) NOT NULL CHECK (btrim(ten_khoa) <> ''),
    mo_ta TEXT NOT NULL DEFAULT '',
    CONSTRAINT uq_khoa_chi_nhanh_ten UNIQUE (ma_chi_nhanh, ten_khoa),
    CONSTRAINT uq_khoa_chi_nhanh_ma UNIQUE (ma_chi_nhanh, ma_khoa)
);

ALTER TABLE public.phongkham ADD COLUMN IF NOT EXISTS ma_khoa BIGINT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.phongkham'::regclass AND conname = 'fk_phongkham_khoa'
    ) THEN
        ALTER TABLE public.phongkham ADD
    CONSTRAINT fk_phongkham_khoa FOREIGN KEY (ma_chi_nhanh, ma_khoa)
        REFERENCES public.khoa (ma_chi_nhanh, ma_khoa) ON DELETE SET NULL (ma_khoa);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_phongkham_khoa ON public.phongkham (ma_khoa) WHERE ma_khoa IS NOT NULL;

COMMIT;
