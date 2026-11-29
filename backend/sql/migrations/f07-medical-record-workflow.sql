BEGIN;
ALTER TABLE public.hosobenhan
    ADD COLUMN IF NOT EXISTS ma_tai_khoan_bac_si BIGINT REFERENCES public.taikhoan (ma_tai_khoan) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS thoi_diem_tao TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS thoi_diem_chot TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS loi_dan_bac_si TEXT;
ALTER TABLE public.hosobenhan ALTER COLUMN thoi_diem_tao SET DEFAULT CURRENT_TIMESTAMP;

-- Grant the default view access only when adding a new permission to the catalog.
WITH new_permission AS (
    INSERT INTO public.quyenhan (ten_quyen_han, nhom_quyen, mo_ta)
    VALUES ('view_medical_records', 'CLINICAL', 'Xem hồ sơ bệnh án')
    ON CONFLICT (ten_quyen_han) DO NOTHING
    RETURNING ma_quyen_han
)
INSERT INTO public.vaitroquyenhan (ma_vai_tro, ma_quyen_han)
SELECT role.ma_vai_tro, new_permission.ma_quyen_han
FROM public.vaitro role CROSS JOIN new_permission
WHERE role.ten_vai_tro IN ('admin', 'bac_si', 'benh_nhan')
ON CONFLICT (ma_vai_tro, ma_quyen_han) DO NOTHING;
COMMIT;
