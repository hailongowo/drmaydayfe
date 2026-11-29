BEGIN;
CREATE TABLE IF NOT EXISTS public.patient_exam_follow_up (
    exam_id BIGINT PRIMARY KEY REFERENCES public.phienkham(ma_phien_kham) ON DELETE RESTRICT,
    response JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS public.patient_exam_follow_up_attachment (
    exam_id BIGINT NOT NULL REFERENCES public.patient_exam_follow_up(exam_id) ON DELETE CASCADE,
    attachment_id BIGINT NOT NULL REFERENCES public.tepdinhkem(ma_tep_dinh_kem) ON DELETE RESTRICT,
    PRIMARY KEY (exam_id, attachment_id)
);
COMMIT;
