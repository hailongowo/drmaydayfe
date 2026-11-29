CREATE TABLE IF NOT EXISTS public.lesion_photo_analysis (
    photo_id BIGINT PRIMARY KEY REFERENCES public.anhchuptonthuong (ma_anh) ON DELETE CASCADE,
    status VARCHAR(12) NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    wheal_count INTEGER CHECK (wheal_count >= 0),
    local_auas NUMERIC(5,2) CHECK (local_auas >= 0)
);
