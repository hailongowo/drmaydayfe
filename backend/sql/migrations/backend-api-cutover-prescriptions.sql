-- The official prescription API creates prescriptions against a medical record.
-- Preserve visit links and their foreign key for prescriptions that already have one.
ALTER TABLE public.donthuoc
    ALTER COLUMN ma_phien_kham DROP NOT NULL;
