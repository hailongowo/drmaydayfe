ALTER TABLE public.phienkham
    ADD COLUMN IF NOT EXISTS trang_thai VARCHAR(20) NOT NULL DEFAULT 'draft';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_phienkham_trang_thai'
          AND conrelid = 'public.phienkham'::regclass
    ) THEN
        ALTER TABLE public.phienkham
            ADD CONSTRAINT ck_phienkham_trang_thai CHECK (trang_thai IN ('draft', 'completed'));
    END IF;
END $$;

COMMENT ON COLUMN public.phienkham.trang_thai IS
    'Trạng thái phiên khám: draft (nháp đang khám) hoặc completed (đã hoàn tất).';
