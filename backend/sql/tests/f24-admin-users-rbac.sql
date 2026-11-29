-- Run against a disposable PostgreSQL QA database after the F24 migration.
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
    branch_id BIGINT;
    first_department BIGINT;
    second_department BIGINT;
    room_id BIGINT;
    person_id BIGINT;
    account_id BIGINT;
BEGIN
    INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi)
        VALUES ('QA F24 migration clinic', 'Synthetic') RETURNING ma_chi_nhanh INTO branch_id;
    INSERT INTO public.khoa (ma_chi_nhanh, ten_khoa) VALUES (branch_id, 'Department A')
        RETURNING ma_khoa INTO first_department;
    INSERT INTO public.khoa (ma_chi_nhanh, ten_khoa) VALUES (branch_id, 'Department B')
        RETURNING ma_khoa INTO second_department;
    INSERT INTO public.phongkham (ma_chi_nhanh, ma_khoa, ten_phong_kham)
        VALUES (branch_id, first_department, 'Room F24') RETURNING ma_phong_kham INTO room_id;
    INSERT INTO public.nguoi (ho_ten, so_dien_thoai)
        VALUES ('F24 migration staff', '0998500000') RETURNING ma_nguoi INTO person_id;
    INSERT INTO public.nhanvien (ma_nhan_vien, ma_chi_nhanh, ma_khoa, ma_phong_kham)
        VALUES (person_id, branch_id, first_department, room_id);

    BEGIN
        UPDATE public.nhanvien SET ma_khoa = second_department WHERE ma_nhan_vien = person_id;
        RAISE EXCEPTION 'mismatched department and room accepted';
    EXCEPTION WHEN foreign_key_violation THEN
        NULL;
    END;

    UPDATE public.phongkham SET ma_khoa = second_department WHERE ma_phong_kham = room_id;
    IF NOT EXISTS (SELECT FROM public.nhanvien WHERE ma_nhan_vien = person_id
                   AND ma_chi_nhanh = branch_id AND ma_khoa IS NULL AND ma_phong_kham IS NULL) THEN
        RAISE EXCEPTION 'moving a room did not clear the placement and preserve the employee branch';
    END IF;

    UPDATE public.nhanvien SET ma_khoa = second_department, ma_phong_kham = room_id
        WHERE ma_nhan_vien = person_id;
    DELETE FROM public.khoa WHERE ma_khoa = second_department;
    IF NOT EXISTS (SELECT FROM public.nhanvien WHERE ma_nhan_vien = person_id
                   AND ma_chi_nhanh = branch_id AND ma_khoa IS NULL AND ma_phong_kham IS NULL) THEN
        RAISE EXCEPTION 'deleting a department did not clear the placement';
    END IF;

    INSERT INTO public.taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa)
        SELECT person_id, ma_vai_tro, 'qa_f24_migration_account', 'synthetic'
        FROM public.vaitro WHERE ten_vai_tro = 'bac_si'
        RETURNING ma_tai_khoan INTO STRICT account_id;
    INSERT INTO public.user_fcm_tokens (fcm_token, user_id) VALUES ('qa-f24-migration-binding', account_id);
    DELETE FROM public.taikhoan WHERE ma_tai_khoan = account_id;
    IF EXISTS (SELECT FROM public.user_fcm_tokens WHERE user_id = account_id)
       OR NOT EXISTS (SELECT FROM public.nhanvien WHERE ma_nhan_vien = person_id) THEN
        RAISE EXCEPTION 'account deletion did not clear device bindings and preserve the employee';
    END IF;
END $$;

ROLLBACK;
