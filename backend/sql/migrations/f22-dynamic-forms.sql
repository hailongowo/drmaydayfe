BEGIN;
CREATE SEQUENCE IF NOT EXISTS public.dynamic_form_item_id;
CREATE TABLE IF NOT EXISTS public.dynamic_form_template (
    code TEXT PRIMARY KEY,
    definition JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS public.dynamic_form_record (
    record_id BIGINT PRIMARY KEY REFERENCES public.hosobenhan(ma_ho_so) ON DELETE RESTRICT,
    template_code TEXT NOT NULL REFERENCES public.dynamic_form_template(code) ON DELETE RESTRICT,
    snapshot JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS public.dynamic_form_answer (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    record_id BIGINT NOT NULL REFERENCES public.dynamic_form_record(record_id) ON DELETE RESTRICT,
    question_id TEXT NOT NULL,
    answered_by BIGINT NOT NULL,
    value JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (record_id, question_id)
);
INSERT INTO public.dynamic_form_template (code, definition)
SELECT v.code, jsonb_build_object(
    'id',v.code,'code_template',v.code,'name',v.name,'description','','version','1','is_active','1',
    'created_at',CURRENT_TIMESTAMP,'updated_at',CURRENT_TIMESTAMP,'sections',
    jsonb_build_array(jsonb_build_object(
        'section_id',v.code || '_MAIN','template_id',v.code,'title','Triệu chứng','order','1',
        'is_required','0','filled_by','patdoc','questions',jsonb_build_array(jsonb_build_object(
            'id',v.code || '_SYMPTOMS','section_id',v.code || '_MAIN','question_id','Q_MO_TA_TRIEU_CHUNG',
            'question_text','Mô tả biểu hiện trong quá trình bệnh','type_question','textarea','order','1',
            'is_required','0','parent_question_id',NULL,'show_if_answer',NULL,'allow_image','0',
            'options',jsonb_build_array()
        ))
    ))
) FROM (VALUES ('TMPL_URT_ACUTE','Phiếu mày đay cấp'),('TMPL_URT_CHRONIC','Phiếu mày đay mạn')) AS v(code,name)
ON CONFLICT (code) DO NOTHING;
COMMIT;
