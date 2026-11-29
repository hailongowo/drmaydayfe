ALTER TABLE public.benhsucacdotbenhtruoc
    ADD COLUMN IF NOT EXISTS bieu_hien_dot_truoc TEXT,
    ADD COLUMN IF NOT EXISTS dieu_tri_truoc_do JSONB;
