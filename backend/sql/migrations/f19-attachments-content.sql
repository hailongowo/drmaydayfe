BEGIN;
CREATE TABLE IF NOT EXISTS public.attachment_content (
    attachment_id BIGINT PRIMARY KEY REFERENCES public.tepdinhkem(ma_tep_dinh_kem) ON DELETE CASCADE,
    content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 10485760)
);
CREATE TABLE IF NOT EXISTS public.answer_image_link (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    answer_id BIGINT NOT NULL REFERENCES public.dynamic_form_answer(id) ON DELETE RESTRICT,
    attachment_id BIGINT NOT NULL REFERENCES public.tepdinhkem(ma_tep_dinh_kem) ON DELETE RESTRICT,
    option_value TEXT NOT NULL,
    UNIQUE (answer_id, attachment_id, option_value)
);
COMMIT;
