import type { Reply } from '../auth/contracts.ts';

export type ExamFindingsSourceMode = 'mock' | 'remote';
export type ExamFindingsConfigMode = ExamFindingsSourceMode | 'off';
export type ExamSubtype = 'CAP' | 'MAN';

export const freshness = 5 * 60 * 1000;
export const retention = 24 * 60 * 60 * 1000;
export const validationMessage = 'Kiểm tra trường phụ của biểu hiện đang chọn.';

export function resolveExamFindingsSource(
  authSource: ExamFindingsSourceMode,
  override?: string,
): ExamFindingsConfigMode {
  if (override === 'off' || override === 'mock' || override === 'remote') return override;
  return authSource;
}

export const canManageExamFindings = (role: string) => role === 'bac_si' || role === 'admin';

export const isExamSubtype = (value: unknown): value is ExamSubtype =>
  value === 'CAP' || value === 'MAN';

export type ExamFindingsFieldKey =
  | 'examId'
  | 'soLanNon'
  | 'diemAas7'
  | 'phuViTriKhacGhiRo'
  | 'form';

export type ExamFindingsFieldErrors = Partial<Record<ExamFindingsFieldKey, string>>;

export type ExamFindingsIssue =
  | 'validation'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'type-mismatch'
  | 'server'
  | 'uncertain'
  | 'storage'
  | 'timeout';

export class ExamFindingsError extends Error {
  readonly issue: ExamFindingsIssue;
  readonly code?: string;
  readonly fieldErrors?: ExamFindingsFieldErrors;

  constructor(issue: ExamFindingsIssue, code?: string, fieldErrors?: ExamFindingsFieldErrors) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export type AcuteExamFindings = {
  examId: string;
  loaiBenhAn: 'CAP';
  coSanPhu?: boolean;
  coAnhSanPhu?: boolean;
  trieuChungDaNiemMac?: boolean;
  trieuChungDaGhiRo?: string;
  trieuChungHoHap?: boolean;
  trieuChungHoHapGhiRo?: string;
  trieuChungTuanHoan?: boolean;
  trieuChungTuanHoanGhiRo?: string;
  trieuChungTieuHoa?: boolean;
  trieuChungTieuHoaGhiRo?: string;
  soLanNon?: number;
  trieuChungKhac?: string;
};

export type ChronicExamFindings = {
  examId: string;
  loaiBenhAn: 'MAN';
  hienTaiCoSanPhu?: boolean;
  coAnhSanPhu?: boolean;
  uuTheNgauNhien?: boolean;
  thoiGianTonTaiSanPhu?: string;
  trongDotCoPhuMach?: boolean;
  hienTaiCoPhuMach?: boolean;
  coAnhPhuMach?: boolean;
  phuViTriMat?: boolean;
  phuViTriMoi?: boolean;
  phuViTriLuoi?: boolean;
  phuViTriThanhQuan?: boolean;
  phuViTriBanTayChan?: boolean;
  phuViTriBoPhanSinhDuc?: boolean;
  phuViTriKhac?: boolean;
  phuViTriKhacGhiRo?: string;
  thoiGianTonTaiPhuMach?: string;
  diemAas7?: number;
  chanDoanTaiKham?: string;
};

export type ExamFindingsRecord = AcuteExamFindings | ChronicExamFindings;

export type AcuteExamFindingsInput = {
  examId: string;
  coSanPhu: boolean;
  coAnhSanPhu: boolean;
  trieuChungDaNiemMac: boolean;
  trieuChungDaGhiRo: string;
  trieuChungHoHap: boolean;
  trieuChungHoHapGhiRo: string;
  trieuChungTuanHoan: boolean;
  trieuChungTuanHoanGhiRo: string;
  trieuChungTieuHoa: boolean;
  trieuChungTieuHoaGhiRo: string;
  soLanNon: string;
  trieuChungKhac: string;
};

export type ChronicExamFindingsInput = {
  examId: string;
  hienTaiCoSanPhu: boolean;
  coAnhSanPhu: boolean;
  uuTheNgauNhien: boolean;
  thoiGianTonTaiSanPhu: string;
  trongDotCoPhuMach: boolean;
  hienTaiCoPhuMach: boolean;
  coAnhPhuMach: boolean;
  phuViTriMat: boolean;
  phuViTriMoi: boolean;
  phuViTriLuoi: boolean;
  phuViTriThanhQuan: boolean;
  phuViTriBanTayChan: boolean;
  phuViTriBoPhanSinhDuc: boolean;
  phuViTriKhac: boolean;
  phuViTriKhacGhiRo: string;
  thoiGianTonTaiPhuMach: string;
  diemAas7: string;
  chanDoanTaiKham: string;
};

export type ExamFindingsDraft =
  | { subtype: 'CAP'; examId: string; input: AcuteExamFindingsInput; savedAt: number }
  | { subtype: 'MAN'; examId: string; input: ChronicExamFindingsInput; savedAt: number };

export type UpsertAcuteExamFindingsWireBody = {
  exam_id: string;
  co_san_phu?: boolean;
  co_anh_san_phu?: boolean;
  trieu_chung_da_niem_mac?: boolean;
  trieu_chung_da_ghi_ro?: string;
  trieu_chung_ho_hap?: boolean;
  trieu_chung_ho_hap_ghi_ro?: string;
  trieu_chung_tuan_hoan?: boolean;
  trieu_chung_tuan_hoan_ghi_ro?: string;
  trieu_chung_tieu_hoa?: boolean;
  trieu_chung_tieu_hoa_ghi_ro?: string;
  so_lan_non?: number;
  trieu_chung_khac?: string;
};

export type UpsertChronicExamFindingsWireBody = {
  exam_id: string;
  hien_tai_co_san_phu?: boolean;
  co_anh_san_phu?: boolean;
  uu_the_ngau_nhien?: boolean;
  thoi_gian_ton_tai_san_phu?: string;
  trong_dot_co_phu_mach?: boolean;
  hien_tai_co_phu_mach?: boolean;
  co_anh_phu_mach?: boolean;
  phu_vi_tri_mat?: boolean;
  phu_vi_tri_moi?: boolean;
  phu_vi_tri_luoi?: boolean;
  phu_vi_tri_thanh_quan?: boolean;
  phu_vi_tri_ban_tay_chan?: boolean;
  phu_vi_tri_bo_phan_sinh_duc?: boolean;
  phu_vi_tri_khac?: boolean;
  phu_vi_tri_khac_ghi_ro?: string;
  thoi_gian_ton_tai_phu_mach?: string;
  diem_aas7?: number;
  chan_doan_tai_kham?: string;
};

export type ExamFindingsScope = {
  accountId: string;
  role: string;
  environment: string;
  source: ExamFindingsSourceMode;
};

export type ExamFindingsAccess = {
  owner: { accountId: string; role: string };
  now(): number | undefined;
  invalidate(issue: 'expired' | 'storage' | 'clock'): void;
  authorize(send: (token: string) => Promise<Reply>, signal: AbortSignal): Promise<Reply>;
};

export interface ExamFindingsSource {
  upsertAcuteExamFindings(
    access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    body: UpsertAcuteExamFindingsWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertChronicExamFindings(
    access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    body: UpsertChronicExamFindingsWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  lookupExam?(
    access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply>;
}

export function emptyAcuteInput(examId: string): AcuteExamFindingsInput {
  return {
    examId,
    coSanPhu: false,
    coAnhSanPhu: false,
    trieuChungDaNiemMac: false,
    trieuChungDaGhiRo: '',
    trieuChungHoHap: false,
    trieuChungHoHapGhiRo: '',
    trieuChungTuanHoan: false,
    trieuChungTuanHoanGhiRo: '',
    trieuChungTieuHoa: false,
    trieuChungTieuHoaGhiRo: '',
    soLanNon: '',
    trieuChungKhac: '',
  };
}

export function emptyChronicInput(examId: string): ChronicExamFindingsInput {
  return {
    examId,
    hienTaiCoSanPhu: false,
    coAnhSanPhu: false,
    uuTheNgauNhien: false,
    thoiGianTonTaiSanPhu: '',
    trongDotCoPhuMach: false,
    hienTaiCoPhuMach: false,
    coAnhPhuMach: false,
    phuViTriMat: false,
    phuViTriMoi: false,
    phuViTriLuoi: false,
    phuViTriThanhQuan: false,
    phuViTriBanTayChan: false,
    phuViTriBoPhanSinhDuc: false,
    phuViTriKhac: false,
    phuViTriKhacGhiRo: '',
    thoiGianTonTaiPhuMach: '',
    diemAas7: '',
    chanDoanTaiKham: '',
  };
}

export function acuteRecordToInput(record: AcuteExamFindings): AcuteExamFindingsInput {
  return {
    examId: record.examId,
    coSanPhu: Boolean(record.coSanPhu),
    coAnhSanPhu: Boolean(record.coSanPhu && record.coAnhSanPhu),
    trieuChungDaNiemMac: Boolean(record.trieuChungDaNiemMac),
    trieuChungDaGhiRo: record.trieuChungDaNiemMac ? (record.trieuChungDaGhiRo ?? '') : '',
    trieuChungHoHap: Boolean(record.trieuChungHoHap),
    trieuChungHoHapGhiRo: record.trieuChungHoHap ? (record.trieuChungHoHapGhiRo ?? '') : '',
    trieuChungTuanHoan: Boolean(record.trieuChungTuanHoan),
    trieuChungTuanHoanGhiRo: record.trieuChungTuanHoan ? (record.trieuChungTuanHoanGhiRo ?? '') : '',
    trieuChungTieuHoa: Boolean(record.trieuChungTieuHoa),
    trieuChungTieuHoaGhiRo: record.trieuChungTieuHoa ? (record.trieuChungTieuHoaGhiRo ?? '') : '',
    soLanNon: record.soLanNon !== undefined ? String(record.soLanNon) : '',
    trieuChungKhac: record.trieuChungKhac ?? '',
  };
}

export function chronicRecordToInput(record: ChronicExamFindings): ChronicExamFindingsInput {
  const hasAngioedema = Boolean(record.trongDotCoPhuMach);
  const hasOtherLocation = Boolean(hasAngioedema && record.phuViTriKhac);
  return {
    examId: record.examId,
    hienTaiCoSanPhu: Boolean(record.hienTaiCoSanPhu),
    coAnhSanPhu: Boolean(record.hienTaiCoSanPhu && record.coAnhSanPhu),
    uuTheNgauNhien: Boolean(record.uuTheNgauNhien),
    thoiGianTonTaiSanPhu: record.thoiGianTonTaiSanPhu ?? '',
    trongDotCoPhuMach: hasAngioedema,
    hienTaiCoPhuMach: Boolean(hasAngioedema && record.hienTaiCoPhuMach),
    coAnhPhuMach: Boolean(hasAngioedema && record.coAnhPhuMach),
    phuViTriMat: Boolean(hasAngioedema && record.phuViTriMat),
    phuViTriMoi: Boolean(hasAngioedema && record.phuViTriMoi),
    phuViTriLuoi: Boolean(hasAngioedema && record.phuViTriLuoi),
    phuViTriThanhQuan: Boolean(hasAngioedema && record.phuViTriThanhQuan),
    phuViTriBanTayChan: Boolean(hasAngioedema && record.phuViTriBanTayChan),
    phuViTriBoPhanSinhDuc: Boolean(hasAngioedema && record.phuViTriBoPhanSinhDuc),
    phuViTriKhac: hasOtherLocation,
    phuViTriKhacGhiRo: hasOtherLocation ? (record.phuViTriKhacGhiRo ?? '') : '',
    thoiGianTonTaiPhuMach: hasAngioedema ? (record.thoiGianTonTaiPhuMach ?? '') : '',
    diemAas7: record.diemAas7 !== undefined ? String(record.diemAas7) : '',
    chanDoanTaiKham: record.chanDoanTaiKham ?? '',
  };
}

export function sanitizeAcuteInput(input: AcuteExamFindingsInput): AcuteExamFindingsInput {
  return {
    ...input,
    coAnhSanPhu: input.coSanPhu ? input.coAnhSanPhu : false,
    trieuChungDaGhiRo: input.trieuChungDaNiemMac ? input.trieuChungDaGhiRo : '',
    trieuChungHoHapGhiRo: input.trieuChungHoHap ? input.trieuChungHoHapGhiRo : '',
    trieuChungTuanHoanGhiRo: input.trieuChungTuanHoan ? input.trieuChungTuanHoanGhiRo : '',
    trieuChungTieuHoaGhiRo: input.trieuChungTieuHoa ? input.trieuChungTieuHoaGhiRo : '',
    soLanNon: input.trieuChungTieuHoa ? input.soLanNon : '',
  };
}

export function sanitizeChronicInput(input: ChronicExamFindingsInput): ChronicExamFindingsInput {
  const hasAngioedema = input.trongDotCoPhuMach;
  const hasOtherLocation = hasAngioedema && input.phuViTriKhac;
  return {
    ...input,
    coAnhSanPhu: input.hienTaiCoSanPhu ? input.coAnhSanPhu : false,
    hienTaiCoPhuMach: hasAngioedema ? input.hienTaiCoPhuMach : false,
    coAnhPhuMach: hasAngioedema ? input.coAnhPhuMach : false,
    phuViTriMat: hasAngioedema ? input.phuViTriMat : false,
    phuViTriMoi: hasAngioedema ? input.phuViTriMoi : false,
    phuViTriLuoi: hasAngioedema ? input.phuViTriLuoi : false,
    phuViTriThanhQuan: hasAngioedema ? input.phuViTriThanhQuan : false,
    phuViTriBanTayChan: hasAngioedema ? input.phuViTriBanTayChan : false,
    phuViTriBoPhanSinhDuc: hasAngioedema ? input.phuViTriBoPhanSinhDuc : false,
    phuViTriKhac: hasOtherLocation,
    phuViTriKhacGhiRo: hasOtherLocation ? input.phuViTriKhacGhiRo : '',
    thoiGianTonTaiPhuMach: hasAngioedema ? input.thoiGianTonTaiPhuMach : '',
  };
}

export function normalizeId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value.trim()) > 0) return value.trim();
  throw new ExamFindingsError('data');
}

export function normalizeExamIdInput(value: string): string {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new ExamFindingsError('validation', undefined, { examId: 'Mã phiên khám phải là số nguyên dương.' });
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new ExamFindingsError('validation', undefined, { examId: 'Mã phiên khám phải là số nguyên dương.' });
  }
  return String(parsed);
}

export function buildAcuteFindingsBody(rawInput: AcuteExamFindingsInput): UpsertAcuteExamFindingsWireBody {
  const input = sanitizeAcuteInput(rawInput);
  const errors: ExamFindingsFieldErrors = {};

  let examId = '';
  try {
    examId = normalizeExamIdInput(input.examId);
  } catch {
    errors.examId = 'Mã phiên khám phải là số nguyên dương.';
  }

  let soLanNon: number | undefined;
  const rawVomiting = input.soLanNon.trim();
  if (rawVomiting !== '') {
    if (!/^-?\d+$/.test(rawVomiting)) {
      errors.soLanNon = 'Số lần nôn phải là số nguyên không âm (≥ 0).';
    } else {
      const parsed = Number(rawVomiting);
      if (!Number.isSafeInteger(parsed) || parsed < 0) {
        errors.soLanNon = 'Số lần nôn phải là số nguyên không âm (≥ 0).';
      } else {
        soLanNon = parsed;
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new ExamFindingsError('validation', undefined, errors);
  }

  const body: UpsertAcuteExamFindingsWireBody = {
    exam_id: examId,
    co_san_phu: input.coSanPhu,
    co_anh_san_phu: input.coSanPhu ? input.coAnhSanPhu : false,
    trieu_chung_da_niem_mac: input.trieuChungDaNiemMac,
    trieu_chung_da_ghi_ro: input.trieuChungDaNiemMac ? input.trieuChungDaGhiRo.trim() : '',
    trieu_chung_ho_hap: input.trieuChungHoHap,
    trieu_chung_ho_hap_ghi_ro: input.trieuChungHoHap ? input.trieuChungHoHapGhiRo.trim() : '',
    trieu_chung_tuan_hoan: input.trieuChungTuanHoan,
    trieu_chung_tuan_hoan_ghi_ro: input.trieuChungTuanHoan ? input.trieuChungTuanHoanGhiRo.trim() : '',
    trieu_chung_tieu_hoa: input.trieuChungTieuHoa,
    trieu_chung_tieu_hoa_ghi_ro: input.trieuChungTieuHoa ? input.trieuChungTieuHoaGhiRo.trim() : '',
    trieu_chung_khac: input.trieuChungKhac.trim(),
  };

  if (soLanNon !== undefined) {
    body.so_lan_non = soLanNon;
  }

  return body;
}

export function buildChronicFindingsBody(rawInput: ChronicExamFindingsInput): UpsertChronicExamFindingsWireBody {
  const input = sanitizeChronicInput(rawInput);
  const errors: ExamFindingsFieldErrors = {};

  let examId = '';
  try {
    examId = normalizeExamIdInput(input.examId);
  } catch {
    errors.examId = 'Mã phiên khám phải là số nguyên dương.';
  }

  let diemAas7: number | undefined;
  const rawAas7 = input.diemAas7.trim();
  if (rawAas7 !== '') {
    if (!/^-?\d+$/.test(rawAas7)) {
      errors.diemAas7 = 'Điểm AAS7 phải là số nguyên trong khoảng 0–105.';
    } else {
      const parsed = Number(rawAas7);
      if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 105) {
        errors.diemAas7 = 'Điểm AAS7 phải nằm trong khoảng 0–105.';
      } else {
        diemAas7 = parsed;
      }
    }
  }

  const otherLocationDesc = input.phuViTriKhac ? input.phuViTriKhacGhiRo.trim() : '';
  if (input.phuViTriKhac && !otherLocationDesc) {
    errors.phuViTriKhacGhiRo = 'Bắt buộc ghi rõ vị trí phù khác khi được chọn.';
  }

  if (Object.keys(errors).length > 0) {
    throw new ExamFindingsError('validation', undefined, errors);
  }

  const body: UpsertChronicExamFindingsWireBody = {
    exam_id: examId,
    hien_tai_co_san_phu: input.hienTaiCoSanPhu,
    co_anh_san_phu: input.hienTaiCoSanPhu ? input.coAnhSanPhu : false,
    uu_the_ngau_nhien: input.uuTheNgauNhien,
    thoi_gian_ton_tai_san_phu: input.thoiGianTonTaiSanPhu.trim(),
    trong_dot_co_phu_mach: input.trongDotCoPhuMach,
    hien_tai_co_phu_mach: input.trongDotCoPhuMach ? input.hienTaiCoPhuMach : false,
    co_anh_phu_mach: input.trongDotCoPhuMach ? input.coAnhPhuMach : false,
    phu_vi_tri_mat: input.trongDotCoPhuMach ? input.phuViTriMat : false,
    phu_vi_tri_moi: input.trongDotCoPhuMach ? input.phuViTriMoi : false,
    phu_vi_tri_luoi: input.trongDotCoPhuMach ? input.phuViTriLuoi : false,
    phu_vi_tri_thanh_quan: input.trongDotCoPhuMach ? input.phuViTriThanhQuan : false,
    phu_vi_tri_ban_tay_chan: input.trongDotCoPhuMach ? input.phuViTriBanTayChan : false,
    phu_vi_tri_bo_phan_sinh_duc: input.trongDotCoPhuMach ? input.phuViTriBoPhanSinhDuc : false,
    phu_vi_tri_khac: input.phuViTriKhac,
    phu_vi_tri_khac_ghi_ro: otherLocationDesc,
    thoi_gian_ton_tai_phu_mach: input.trongDotCoPhuMach ? input.thoiGianTonTaiPhuMach.trim() : '',
    chan_doan_tai_kham: input.chanDoanTaiKham.trim(),
  };

  if (diemAas7 !== undefined) {
    body.diem_aas7 = diemAas7;
  }

  return body;
}
