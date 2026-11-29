import type { AttachmentPurpose, LocalMediaFile, MediaPickerPort, ResearchAngle } from './contracts.ts';

export type StoredAttachment = {
  attachment_id: string;
  record_id: string;
  ten_tep_goc: string;
  duong_dan_url: string;
  dinh_dang_tep: string;
  loai_phuong_tien: string;
  dung_luong_byte: number;
  phan_loai_muc_dich?: string;
  mo_ta_tep?: string;
  thoi_diem_tao: string;
  referencedByLesionPhoto?: boolean;
};

export type StoredAnswerImage = {
  id: string;
  answer_id: string;
  attachment_id: string;
  option_value: string;
};

export function initialAttachments(): StoredAttachment[] {
  return [
    {
      attachment_id: '91',
      record_id: '63',
      ten_tep_goc: 'qa-lesion.jpg',
      duong_dan_url: 'https://example.invalid/qa-lesion.jpg',
      dinh_dang_tep: 'image/jpeg',
      loai_phuong_tien: 'IMAGE',
      dung_luong_byte: 1200,
      phan_loai_muc_dich: 'Anh ton thuong',
      mo_ta_tep: '[Góc chụp: Toàn cảnh (toan_canh)] Ảnh minh họa',
      thoi_diem_tao: '2026-11-25T02:00:00Z',
    },
    {
      attachment_id: '92',
      record_id: '63',
      ten_tep_goc: 'qa-lesion-referenced.jpg',
      duong_dan_url: 'https://example.invalid/qa-lesion-referenced.jpg',
      dinh_dang_tep: 'image/jpeg',
      loai_phuong_tien: 'IMAGE',
      dung_luong_byte: 2450,
      phan_loai_muc_dich: 'Anh san phu',
      mo_ta_tep: '[Góc chụp: Cận cảnh (can_canh)] Đang được ảnh tổn thương tham chiếu',
      thoi_diem_tao: '2026-11-25T03:00:00Z',
      referencedByLesionPhoto: true,
    },
    {
      attachment_id: '93',
      record_id: '63',
      ten_tep_goc: 'qa-followup-free.jpg',
      duong_dan_url: 'https://example.invalid/qa-followup-free.jpg',
      dinh_dang_tep: 'image/jpeg',
      loai_phuong_tien: 'IMAGE',
      dung_luong_byte: 1850,
      phan_loai_muc_dich: 'Anh tai kham',
      mo_ta_tep: '[Góc chụp: Trung cảnh (trung_canh)] Tệp tự do có thể xóa',
      thoi_diem_tao: '2026-11-25T04:00:00Z',
    },
    {
      attachment_id: '94',
      record_id: '61',
      ten_tep_goc: 'qa-record61.jpg',
      duong_dan_url: 'https://example.invalid/qa-record61.jpg',
      dinh_dang_tep: 'image/jpeg',
      loai_phuong_tien: 'IMAGE',
      dung_luong_byte: 1500,
      phan_loai_muc_dich: 'Anh ton thuong',
      mo_ta_tep: '[Góc chụp: Toàn cảnh (toan_canh)] Ảnh thuộc hồ sơ #61 (patient 541)',
      thoi_diem_tao: '2026-11-24T08:00:00Z',
    },
  ];
}

export function initialAnswerImages(): StoredAnswerImage[] {
  return [
    { id: '1', answer_id: 'ans-1', attachment_id: '91', option_value: 'co' },
    { id: '2', answer_id: 'ans-2', attachment_id: '91', option_value: 'co' },
  ];
}

let qaFileSeq = 0;

export function createQaSampleFiles(
  count: number,
  options: {
    prefix?: string;
    angle?: ResearchAngle;
    purpose?: AttachmentPurpose;
    sizeBytes?: number;
    readable?: boolean;
  } = {},
): LocalMediaFile[] {
  const prefix = options.prefix ?? 'qa-photo';
  const angle = options.angle ?? 'toan_canh';
  const purpose = options.purpose ?? 'Anh ton thuong';
  const sizeBytes = options.sizeBytes ?? 1400;
  const readable = options.readable ?? true;
  return Array.from({ length: count }, (_, idx) => {
    qaFileSeq += 1;
    const fileName = `${prefix}-${qaFileSeq}-${idx + 1}.jpg`;
    return {
      localId: `local-${qaFileSeq}-${idx + 1}`,
      fileName,
      mimeType: 'image/jpeg',
      sizeBytes,
      readable,
      contentBase64: 'L3FhLWltYWdlLw==',
      angle,
      purpose,
      description: `Ảnh minh họa #${idx + 1}`,
    };
  });
}

export const qaMediaPicker: MediaPickerPort = {
  pick(mode, count = 1) {
    return Promise.resolve(createQaSampleFiles(count, {
      prefix: mode === 'camera' ? 'camera-qa' : 'library-qa',
      angle: mode === 'camera' ? 'can_canh' : 'trung_canh',
    }));
  },
};
