-- The administrative data dictionary assigns workplace to HIS.
-- Existing patients retain NULL until an authorized source populates it.
ALTER TABLE public.benhnhan ADD COLUMN IF NOT EXISTS noi_lam_viec TEXT;
