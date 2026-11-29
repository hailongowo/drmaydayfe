ALTER TABLE public.user_fcm_tokens
    ADD COLUMN IF NOT EXISTS id UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS installation_id UUID,
    ADD COLUMN IF NOT EXISTS device_type VARCHAR(12),
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS uq_push_installation ON public.user_fcm_tokens (installation_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_push_binding_id ON public.user_fcm_tokens (id);

CREATE TABLE IF NOT EXISTS public.notification_preference (
    user_id BIGINT PRIMARY KEY REFERENCES public.taikhoan (ma_tai_khoan) ON DELETE CASCADE,
    push_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sound_enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.notification_inbox (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.taikhoan (ma_tai_khoan) ON DELETE CASCADE,
    event_key TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    reference_id TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, event_key)
);
CREATE INDEX IF NOT EXISTS idx_notification_inbox_user ON public.notification_inbox (user_id, id DESC);

CREATE TABLE IF NOT EXISTS public.notification_delivery (
    notice_id BIGINT NOT NULL REFERENCES public.notification_inbox (id) ON DELETE CASCADE,
    binding_id UUID NOT NULL REFERENCES public.user_fcm_tokens (id) ON DELETE CASCADE,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ticket_id TEXT,
    PRIMARY KEY (notice_id, binding_id)
);
CREATE INDEX IF NOT EXISTS idx_notification_delivery_ready ON public.notification_delivery (next_attempt_at);

CREATE OR REPLACE FUNCTION public.drmayday_notify_patient(
    record_id BIGINT, event_key TEXT, event_type TEXT, exam_id BIGINT, notice_title TEXT, notice_body TEXT
) RETURNS VOID LANGUAGE plpgsql AS $notice$
DECLARE
    inserted_id BIGINT;
    owner_id BIGINT;
BEGIN
    SELECT a.ma_tai_khoan INTO owner_id
      FROM public.hosobenhan r JOIN public.taikhoan a ON a.ma_nguoi = r.ma_benh_nhan
     WHERE r.ma_ho_so = record_id AND a.trang_thai_hoat_dong;
    IF owner_id IS NULL THEN RETURN; END IF;
    INSERT INTO public.notification_inbox AS n (user_id, event_key, type, reference_id, title, body)
    VALUES (owner_id, event_key, event_type, exam_id::text, notice_title, notice_body)
    ON CONFLICT ON CONSTRAINT notification_inbox_user_id_event_key_key DO NOTHING RETURNING n.id INTO inserted_id;
    IF inserted_id IS NOT NULL THEN
        INSERT INTO public.notification_delivery (notice_id, binding_id)
        SELECT inserted_id, b.id FROM public.user_fcm_tokens b
        LEFT JOIN public.notification_preference p ON p.user_id = b.user_id
        WHERE b.user_id = owner_id AND b.installation_id IS NOT NULL AND COALESCE(p.push_enabled, TRUE);
    END IF;
END;
$notice$;

CREATE OR REPLACE FUNCTION public.drmayday_notify_clinical_event()
RETURNS TRIGGER LANGUAGE plpgsql AS $notice$
DECLARE
    record_id BIGINT;
BEGIN
    IF TG_TABLE_NAME = 'phienkham' THEN
        IF NEW.ngay_hen_tai_kham IS NULL THEN RETURN NEW; END IF;
        IF TG_OP = 'UPDATE' AND NEW.ngay_hen_tai_kham IS NOT DISTINCT FROM OLD.ngay_hen_tai_kham THEN RETURN NEW; END IF;
        PERFORM public.drmayday_notify_patient(NEW.ma_ho_so,
            'appointment:' || NEW.ma_phien_kham || ':' || NEW.ngay_hen_tai_kham,
            'appointment', NEW.ma_phien_kham, 'Lịch tái khám', 'Lịch tái khám đã được cập nhật.');
    ELSIF TG_TABLE_NAME = 'ketquacanlamsang' THEN
        SELECT v.ma_ho_so INTO record_id FROM public.phienkham v WHERE v.ma_phien_kham = NEW.ma_phien_kham;
        PERFORM public.drmayday_notify_patient(record_id, 'lab_result:' || NEW.ma_ket_qua_can_lam_sang,
            'lab_result', NEW.ma_phien_kham, 'Kết quả xét nghiệm', 'Bạn có kết quả xét nghiệm mới.');
    ELSIF TG_TABLE_NAME = 'donthuoc' THEN
        PERFORM public.drmayday_notify_patient(NEW.ma_ho_so, 'prescription:' || NEW.ma_don_thuoc,
            'prescription', NEW.ma_phien_kham, 'Đơn thuốc', 'Bạn có đơn thuốc mới.');
    END IF;
    RETURN NEW;
END;
$notice$;

DROP TRIGGER IF EXISTS drmayday_appointment_notice ON public.phienkham;
CREATE TRIGGER drmayday_appointment_notice AFTER INSERT OR UPDATE OF ngay_hen_tai_kham ON public.phienkham
    FOR EACH ROW EXECUTE FUNCTION public.drmayday_notify_clinical_event();

DROP TRIGGER IF EXISTS drmayday_lab_notice ON public.ketquacanlamsang;
CREATE TRIGGER drmayday_lab_notice AFTER INSERT ON public.ketquacanlamsang
    FOR EACH ROW EXECUTE FUNCTION public.drmayday_notify_clinical_event();

DROP TRIGGER IF EXISTS drmayday_prescription_notice ON public.donthuoc;
CREATE TRIGGER drmayday_prescription_notice AFTER INSERT ON public.donthuoc
    FOR EACH ROW EXECUTE FUNCTION public.drmayday_notify_clinical_event();
