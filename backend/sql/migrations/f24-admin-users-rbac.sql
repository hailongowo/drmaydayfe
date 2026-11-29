-- PostgreSQL 16. Apply after f23-topology.sql on an existing database.
BEGIN;

ALTER TABLE public.vaitro ADD COLUMN IF NOT EXISTS ma_vai_tro_cha BIGINT;
ALTER TABLE public.nhanvien ADD COLUMN IF NOT EXISTS ma_khoa BIGINT;
ALTER TABLE public.nhanvien ADD COLUMN IF NOT EXISTS ma_phong_kham BIGINT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'public.vaitro'::regclass
                   AND conname = 'fk_vai_tro_cha') THEN
        ALTER TABLE public.vaitro ADD CONSTRAINT fk_vai_tro_cha
            FOREIGN KEY (ma_vai_tro_cha) REFERENCES public.vaitro (ma_vai_tro) ON DELETE RESTRICT;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'public.phongkham'::regclass
                   AND conname = 'uq_phongkham_vi_tri') THEN
        ALTER TABLE public.phongkham ADD CONSTRAINT uq_phongkham_vi_tri
            UNIQUE (ma_chi_nhanh, ma_khoa, ma_phong_kham);
    END IF;
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'public.nhanvien'::regclass
                   AND conname = 'fk_nhan_vien_phong') THEN
        ALTER TABLE public.nhanvien
            ADD CONSTRAINT ck_nhan_vien_vi_tri CHECK ((ma_khoa IS NULL) = (ma_phong_kham IS NULL)),
            ADD CONSTRAINT fk_nhan_vien_phong FOREIGN KEY (ma_chi_nhanh, ma_khoa, ma_phong_kham)
                REFERENCES public.phongkham (ma_chi_nhanh, ma_khoa, ma_phong_kham)
                ON DELETE SET NULL (ma_khoa, ma_phong_kham);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_nhan_vien_phong ON public.nhanvien (ma_phong_kham)
    WHERE ma_phong_kham IS NOT NULL;

-- A legacy branch-only update clears the previous room and department.
CREATE OR REPLACE FUNCTION public.clear_staff_room_on_branch_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.ma_chi_nhanh <> OLD.ma_chi_nhanh AND
       (NEW.ma_khoa, NEW.ma_phong_kham) IS NOT DISTINCT FROM (OLD.ma_khoa, OLD.ma_phong_kham) THEN
        NEW.ma_khoa := NULL;
        NEW.ma_phong_kham := NULL;
    END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER trg_clear_staff_room_on_branch_change
    BEFORE UPDATE OF ma_chi_nhanh ON public.nhanvien
    FOR EACH ROW EXECUTE FUNCTION public.clear_staff_room_on_branch_change();

-- A room move clears the staff placement while retaining the employee's branch.
CREATE OR REPLACE FUNCTION public.clear_staff_assignment_on_room_move() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.ma_chi_nhanh, NEW.ma_khoa) IS DISTINCT FROM (OLD.ma_chi_nhanh, OLD.ma_khoa) THEN
        UPDATE public.nhanvien SET ma_khoa = NULL, ma_phong_kham = NULL
            WHERE ma_phong_kham = OLD.ma_phong_kham;
    END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER trg_clear_staff_assignment_on_room_move
    BEFORE UPDATE OF ma_chi_nhanh, ma_khoa ON public.phongkham
    FOR EACH ROW EXECUTE FUNCTION public.clear_staff_assignment_on_room_move();

-- Device-binding storage referenced by the admin design. Account deletion closes all bindings.
CREATE TABLE IF NOT EXISTS public.user_fcm_tokens (
    fcm_token TEXT PRIMARY KEY CHECK (btrim(fcm_token) <> ''),
    user_id BIGINT NOT NULL REFERENCES public.taikhoan (ma_tai_khoan) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_user_fcm_tokens_user_id ON public.user_fcm_tokens (user_id);

COMMIT;
