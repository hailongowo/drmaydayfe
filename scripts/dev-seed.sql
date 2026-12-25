-- Dev-only staff accounts for local development against backend/docker-compose.yml.
-- Fictional people only. Never run this on a shared or production database.
-- Safe to run again: existing usernames are skipped.
--
-- Accounts created:
--   doctor  bs.hoang.minh@drmayday.local / MayDay@2026
--   admin   admin.vu.lan@drmayday.local  / Admin@2026
--   nurse   dd.bui.trang@drmayday.local  / MayDay@2026

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE FUNCTION pg_temp.seed_staff_account(
    p_username TEXT,
    p_password TEXT,
    p_role TEXT,
    p_full_name TEXT,
    p_gender TEXT,
    p_phone TEXT
) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    v_branch BIGINT;
    v_person BIGINT;
BEGIN
    IF EXISTS (SELECT 1 FROM public.taikhoan WHERE lower(ten_dang_nhap) = lower(p_username)) THEN
        RETURN;
    END IF;

    SELECT min(ma_chi_nhanh) INTO v_branch FROM public.chinhanh;
    IF v_branch IS NULL THEN
        RAISE EXCEPTION 'No branch yet: start the backend once so DatabaseSeeder runs, then run this again.';
    END IF;

    INSERT INTO public.nguoi (ho_ten, gioi_tinh, so_dien_thoai)
    VALUES (p_full_name, p_gender, p_phone)
    RETURNING ma_nguoi INTO v_person;

    INSERT INTO public.nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES (v_person, v_branch);

    INSERT INTO public.taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa)
    VALUES (
        v_person,
        (SELECT ma_vai_tro FROM public.vaitro WHERE ten_vai_tro = p_role),
        p_username,
        crypt(p_password, gen_salt('bf', 10))
    );
END;
$$;

SELECT pg_temp.seed_staff_account('bs.hoang.minh@drmayday.local', 'MayDay@2026', 'bac_si', 'Hoàng Minh Khang', 'Nam', '0901000201');
SELECT pg_temp.seed_staff_account('admin.vu.lan@drmayday.local', 'Admin@2026', 'admin', 'Vũ Ngọc Lan', 'Nu', '0901000202');
SELECT pg_temp.seed_staff_account('dd.bui.trang@drmayday.local', 'MayDay@2026', 'dieu_duong', 'Bùi Thùy Trang', 'Nu', '0901000203');
