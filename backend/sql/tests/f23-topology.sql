-- Run through psql against a disposable PostgreSQL 16 QA database.
-- Creates a branch-only room before applying the migration, then removes the fixtures.
\set ON_ERROR_STOP on
INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi)
VALUES ('F23 Migration QA', 'Synthetic address') RETURNING ma_chi_nhanh AS qa_branch \gset
INSERT INTO public.phongkham (ma_chi_nhanh, ten_phong_kham)
VALUES (:qa_branch, 'F23 Legacy Room QA') RETURNING ma_phong_kham AS qa_room \gset

\ir ../migrations/f23-topology.sql
\ir ../migrations/f23-topology.sql

BEGIN;
SELECT set_config('qa.f23_branch', :'qa_branch', true), set_config('qa.f23_room', :'qa_room', true);
DO $$
DECLARE
    branch_id BIGINT := current_setting('qa.f23_branch')::BIGINT;
    room_id BIGINT := current_setting('qa.f23_room')::BIGINT;
    other_branch_id BIGINT;
    department_id BIGINT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.phongkham
                   WHERE ma_phong_kham = room_id AND ma_chi_nhanh = branch_id AND ma_khoa IS NULL) THEN
        RAISE EXCEPTION 'Legacy room did not retain its ID and branch';
    END IF;

    INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi)
    VALUES ('F23 Other Branch QA', 'Synthetic address') RETURNING ma_chi_nhanh INTO other_branch_id;
    INSERT INTO public.khoa (ma_chi_nhanh, ten_khoa)
    VALUES (branch_id, 'F23 Department QA') RETURNING ma_khoa INTO department_id;

    BEGIN
        INSERT INTO public.phongkham (ma_chi_nhanh, ma_khoa, ten_phong_kham)
        VALUES (other_branch_id, department_id, 'Wrong Branch QA');
        RAISE EXCEPTION 'Cross-branch assignment was accepted';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    BEGIN
        INSERT INTO public.khoa (ma_chi_nhanh, ten_khoa) VALUES (branch_id, 'F23 Department QA');
        RAISE EXCEPTION 'Duplicate department name was accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    BEGIN
        DELETE FROM public.chinhanh WHERE ma_chi_nhanh = branch_id;
        RAISE EXCEPTION 'A branch with dependents was deleted';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    UPDATE public.phongkham SET ma_khoa = department_id WHERE ma_phong_kham = room_id;
    BEGIN
        UPDATE public.khoa SET ma_chi_nhanh = other_branch_id WHERE ma_khoa = department_id;
        RAISE EXCEPTION 'A department with rooms was moved to another branch';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    DELETE FROM public.khoa WHERE ma_khoa = department_id;
    IF NOT EXISTS (SELECT 1 FROM public.phongkham
                   WHERE ma_phong_kham = room_id AND ma_chi_nhanh = branch_id AND ma_khoa IS NULL) THEN
        RAISE EXCEPTION 'Department deletion did not detach and preserve the room';
    END IF;
    DELETE FROM public.chinhanh WHERE ma_chi_nhanh = other_branch_id;
END $$;

DELETE FROM public.phongkham WHERE ma_phong_kham = :qa_room;
DELETE FROM public.chinhanh WHERE ma_chi_nhanh = :qa_branch;
COMMIT;
