-- Apply once to an existing database initialized with the pre-F02 schema.
BEGIN;

ALTER TABLE public.nguoi
    ADD COLUMN nam_sinh INTEGER,
    ADD CONSTRAINT ck_nguoi_nam_sinh CHECK (nam_sinh BETWEEN 1 AND EXTRACT(YEAR FROM CURRENT_DATE)),
    ALTER COLUMN gioi_tinh TYPE VARCHAR(4),
    DROP CONSTRAINT ck_nguoi_gioi_tinh,
    ADD CONSTRAINT ck_nguoi_gioi_tinh CHECK (gioi_tinh IN ('Nam', 'Nu', 'Khac'));

COMMIT;
