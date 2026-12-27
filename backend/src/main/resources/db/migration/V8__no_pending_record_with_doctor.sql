-- "pending" means that no doctor has taken the record yet, so records that already have one are in progress.
UPDATE public.hosobenhan
SET trang_thai = 'in_progress'
WHERE trang_thai = 'pending'
  AND ma_bac_si_phu_trach IS NOT NULL;
