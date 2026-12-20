ALTER TABLE public.nguoi
    ADD COLUMN IF NOT EXISTS duong_dan_anh_dai_dien VARCHAR(500);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_nguoi_anh_dai_dien'
          AND conrelid = 'public.nguoi'::regclass
    ) THEN
        ALTER TABLE public.nguoi
            ADD CONSTRAINT ck_nguoi_anh_dai_dien CHECK (
                duong_dan_anh_dai_dien IS NULL OR btrim(duong_dan_anh_dai_dien) <> ''
            );
    END IF;
END $$;

COMMENT ON COLUMN public.nguoi.duong_dan_anh_dai_dien IS
    'Đường dẫn lưu trữ ảnh đại diện trong kho lưu trữ (thư mục avatars/); NULL nếu chưa có avatar.';
