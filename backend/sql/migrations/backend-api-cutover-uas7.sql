-- The official UAS7 API permits one daily score per patient across all cycles.
-- The earlier F15 migration removed this constraint in existing databases.
BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.nhatkyuashangngay'::regclass
          AND conname = 'uq_nhatkyuas_benhnhan_ngay'
    ) THEN
        IF EXISTS (
            SELECT 1
            FROM public.nhatkyuashangngay
            GROUP BY ma_benh_nhan, ngay_cham_diem
            HAVING count(*) > 1
        ) THEN
            RAISE EXCEPTION 'Resolve duplicate UAS7 patient/day entries before applying the backend cutover';
        END IF;

        ALTER TABLE public.nhatkyuashangngay
            ADD CONSTRAINT uq_nhatkyuas_benhnhan_ngay UNIQUE (ma_benh_nhan, ngay_cham_diem);
    END IF;
END
$$;

COMMIT;
