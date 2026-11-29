CREATE TABLE IF NOT EXISTS public.lab_request (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    record_id BIGINT NOT NULL REFERENCES public.hosobenhan (ma_ho_so),
    requested_by BIGINT NOT NULL REFERENCES public.taikhoan (ma_tai_khoan),
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.lab_request_item (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id BIGINT NOT NULL REFERENCES public.lab_request (id) ON DELETE CASCADE,
    test_name VARCHAR(200) NOT NULL CHECK (btrim(test_name) <> ''),
    description TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_lab_request_record ON public.lab_request (record_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_lab_request_item_request ON public.lab_request_item (request_id, id);
