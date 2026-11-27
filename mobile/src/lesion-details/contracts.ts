import type { Reply } from '../auth/contracts.ts';

export type LesionDetailsSourceMode = 'mock' | 'remote';
export type LesionDetailsConfigMode = LesionDetailsSourceMode | 'off';

export const tableFreshness = 5 * 60 * 1000;
export const tableRetention = 24 * 60 * 60 * 1000;
export const catalogFreshness = 24 * 60 * 60 * 1000;
export const catalogRetention = 7 * 24 * 60 * 60 * 1000;
export const draftRetention = 24 * 60 * 60 * 1000;
export const validationMessage = 'Kiểm tra dòng tổn thương và loại bệnh án.';

export type LesionSubtype = 'CAP' | 'MAN';

export function resolveLesionDetailsSource(
  authSource: LesionDetailsSourceMode,
  override?: string,
): LesionDetailsConfigMode {
  if (override === 'off' || override === 'mock' || override === 'remote') return override;
  return authSource;
}

export const canViewLesionDetails = (role: string) =>
  role === 'bac_si' || role === 'admin' || role === 'benh_nhan';
export const canEditLesionDetails = (role: string) => role === 'bac_si' || role === 'admin';
export const canManageWhealCatalog = (role: string) => role === 'admin';

export type LesionRowFieldKey =
  | 'viTriTonThuong'
  | 'kichThuocMm'
  | 'thoiGianTonTaiGio'
  | 'maDacDiemSanPhu'
  | 'giaTriGhiNhan';

export type LesionRowFieldErrors = Partial<Record<LesionRowFieldKey, string>>;

export type LesionDetailsFieldErrors = {
  examId?: string;
  loaiBenhAn?: string;
  items?: string;
  rows?: Record<number, LesionRowFieldErrors>;
  tenDacDiem?: string;
};

export type LesionDetailsIssue =
  | 'validation'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'conflict'
  | 'server'
  | 'uncertain'
  | 'storage'
  | 'timeout'
  | 'unsupported';

export class LesionDetailsError extends Error {
  readonly issue: LesionDetailsIssue;
  readonly code?: string;
  readonly fieldErrors?: LesionDetailsFieldErrors;

  constructor(issue: LesionDetailsIssue, code?: string, fieldErrors?: LesionDetailsFieldErrors) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export type LesionDetailEntry = {
  lesionDetailId: string;
  examId: string;
  loaiBenhAn: LesionSubtype;
  // CAP fields
  viTriTonThuong?: string;
  loaiTonThuong?: string;
  kichThuocMm?: number;
  mauSac?: string;
  thoiGianTonTaiGio?: number;
  moTaChiTiet?: string;
  // MAN fields
  maDacDiemSanPhu?: string;
  tenDacDiem?: string;
  giaTriGhiNhan?: string;
  viTriGhiNhan?: string;
  ghiChu?: string;
};

export type WhealCharacteristic = {
  maDacDiemSanPhu: string;
  tenDacDiem: string;
  moTa?: string;
};

export type LesionDetailRowInput = {
  // CAP fields
  viTriTonThuong?: string;
  loaiTonThuong?: string;
  kichThuocMm?: string;
  mauSac?: string;
  thoiGianTonTaiGio?: string;
  moTaChiTiet?: string;
  // MAN fields
  maDacDiemSanPhu?: string;
  giaTriGhiNhan?: string;
  viTriGhiNhan?: string;
  ghiChu?: string;
};

export type WhealCharacteristicInput = {
  tenDacDiem: string;
  moTa?: string;
};

export type LesionDetailItemWire = {
  // CAP fields
  vi_tri_ton_thuong?: string;
  loai_ton_thuong?: string;
  kich_thuoc_mm?: number;
  mau_sac?: string;
  thoi_gian_ton_tai_gio?: number;
  mo_ta_chi_tiet?: string;
  // MAN fields
  ma_dac_diem_san_phu?: string;
  gia_tri_ghi_nhan?: string;
  vi_tri_ghi_nhan?: string;
  ghi_chu?: string;
};

export type AddLesionDetailsBulkWireBody = {
  exam_id: string;
  items: LesionDetailItemWire[];
};

export type WhealCharacteristicWireBody = {
  ten_dac_diem: string;
  mo_ta?: string;
};

export type LesionDetailsScope = {
  accountId: string;
  role: string;
  environment: string;
  source: LesionDetailsSourceMode;
  personId?: string;
};

export type LesionDetailsAccess = {
  owner: { accountId: string; role: string };
  now(): number | undefined;
  invalidate(issue: 'expired' | 'storage' | 'clock'): void;
  authorize(send: (token: string) => Promise<Reply>, signal: AbortSignal): Promise<Reply>;
};

export interface LesionDetailsSource {
  getListLesionDetails(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply>;
  addLesionDetailsBulk(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    body: AddLesionDetailsBulkWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  updateLesionDetail(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    loaiBenhAn: LesionSubtype,
    body: LesionDetailItemWire,
    signal: AbortSignal,
  ): Promise<Reply>;
  deleteLesionDetail(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    loaiBenhAn: LesionSubtype,
    signal: AbortSignal,
  ): Promise<Reply>;
  listWhealCharacteristics(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    signal: AbortSignal,
  ): Promise<Reply>;
  createWhealCharacteristic(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    body: WhealCharacteristicWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  updateWhealCharacteristic(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    body: WhealCharacteristicWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  deleteWhealCharacteristic(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Reply>;
}

const positiveIntPattern = /^[1-9]\d*$/;

export function normalizeExamIdInput(raw: string): string {
  const trimmed = raw.trim();
  if (!positiveIntPattern.test(trimmed)) {
    throw new LesionDetailsError('validation', '2001', { examId: 'Nhập mã phiên khám hợp lệ.' });
  }
  return trimmed;
}

export function normalizeSubtype(raw: string | undefined): LesionSubtype {
  const upper = raw?.trim().toUpperCase();
  if (upper === 'CAP' || upper === 'MAN') return upper;
  throw new LesionDetailsError('validation', '2003', { loaiBenhAn: 'Loại bệnh án phải là CAP hoặc MAN.' });
}

function parseOptionalNumber(raw: string | undefined): { value?: number; invalid: boolean } {
  if (raw === undefined) return { invalid: false };
  const trimmed = raw.trim();
  if (!trimmed) return { invalid: false };
  const normalized = trimmed.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return { invalid: true };
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return { invalid: true };
  return { value: parsed, invalid: false };
}

export function emptyRowInput(subtype: LesionSubtype): LesionDetailRowInput {
  if (subtype === 'CAP') {
    return {
      viTriTonThuong: '',
      loaiTonThuong: '',
      kichThuocMm: '',
      mauSac: '',
      thoiGianTonTaiGio: '',
      moTaChiTiet: '',
    };
  }
  return {
    maDacDiemSanPhu: '',
    giaTriGhiNhan: '',
    viTriGhiNhan: '',
    ghiChu: '',
  };
}

export function entryToRowInput(entry: LesionDetailEntry): LesionDetailRowInput {
  if (entry.loaiBenhAn === 'CAP') {
    return {
      viTriTonThuong: entry.viTriTonThuong ?? '',
      loaiTonThuong: entry.loaiTonThuong ?? '',
      kichThuocMm: entry.kichThuocMm !== undefined ? String(entry.kichThuocMm) : '',
      mauSac: entry.mauSac ?? '',
      thoiGianTonTaiGio: entry.thoiGianTonTaiGio !== undefined ? String(entry.thoiGianTonTaiGio) : '',
      moTaChiTiet: entry.moTaChiTiet ?? '',
    };
  }
  return {
    maDacDiemSanPhu: entry.maDacDiemSanPhu ?? '',
    giaTriGhiNhan: entry.giaTriGhiNhan ?? '',
    viTriGhiNhan: entry.viTriGhiNhan ?? '',
    ghiChu: entry.ghiChu ?? '',
  };
}

function validateAndBuildRow(
  subtype: LesionSubtype,
  row: LesionDetailRowInput,
  knownWhealIds?: ReadonlySet<string>,
): { wire?: LesionDetailItemWire; errors: LesionRowFieldErrors } {
  const errors: LesionRowFieldErrors = {};

  if (subtype === 'CAP') {
    const viTri = row.viTriTonThuong?.trim() ?? '';
    if (!viTri) errors.viTriTonThuong = 'Nhập vị trí tổn thương.';

    const size = parseOptionalNumber(row.kichThuocMm);
    if (size.invalid || (size.value !== undefined && size.value <= 0)) {
      errors.kichThuocMm = 'Kích thước (mm) phải lớn hơn 0.';
    }

    const duration = parseOptionalNumber(row.thoiGianTonTaiGio);
    if (duration.invalid || (duration.value !== undefined && duration.value < 0)) {
      errors.thoiGianTonTaiGio = 'Thời gian tồn tại (giờ) phải ≥ 0.';
    }

    if (Object.keys(errors).length > 0) return { errors };

    const loai = row.loaiTonThuong?.trim();
    const mauSac = row.mauSac?.trim();
    const moTa = row.moTaChiTiet?.trim();

    return {
      errors,
      wire: {
        vi_tri_ton_thuong: viTri,
        ...(loai ? { loai_ton_thuong: loai } : {}),
        ...(size.value !== undefined ? { kich_thuoc_mm: size.value } : {}),
        ...(mauSac ? { mau_sac: mauSac } : {}),
        ...(duration.value !== undefined ? { thoi_gian_ton_tai_gio: duration.value } : {}),
        ...(moTa ? { mo_ta_chi_tiet: moTa } : {}),
      },
    };
  }

  // MAN
  const maDacDiem = row.maDacDiemSanPhu?.trim() ?? '';
  if (!maDacDiem || !positiveIntPattern.test(maDacDiem)) {
    errors.maDacDiemSanPhu = 'Chọn hoặc nhập mã đặc điểm sẩn phù hợp lệ.';
  } else if (knownWhealIds && knownWhealIds.size > 0 && !knownWhealIds.has(maDacDiem)) {
    errors.maDacDiemSanPhu = 'Đặc điểm sẩn phù không tồn tại trong danh mục.';
  }

  const giaTri = row.giaTriGhiNhan?.trim() ?? '';
  if (!giaTri) errors.giaTriGhiNhan = 'Nhập giá trị ghi nhận.';

  if (Object.keys(errors).length > 0) return { errors };

  const viTriGhiNhan = row.viTriGhiNhan?.trim();
  const ghiChu = row.ghiChu?.trim();

  return {
    errors,
    wire: {
      ma_dac_diem_san_phu: maDacDiem,
      gia_tri_ghi_nhan: giaTri,
      ...(viTriGhiNhan ? { vi_tri_ghi_nhan: viTriGhiNhan } : {}),
      ...(ghiChu ? { ghi_chu: ghiChu } : {}),
    },
  };
}

export function buildAddLesionDetailsBulkBody(
  examIdRaw: string,
  subtypeRaw: string | undefined,
  rows: LesionDetailRowInput[],
  knownWhealIds?: ReadonlySet<string>,
): AddLesionDetailsBulkWireBody {
  const fieldErrors: LesionDetailsFieldErrors = {};

  const examId = examIdRaw.trim();
  if (!positiveIntPattern.test(examId)) {
    fieldErrors.examId = 'Nhập mã phiên khám hợp lệ.';
  }

  let subtype: LesionSubtype | undefined;
  const upper = subtypeRaw?.trim().toUpperCase();
  if (upper === 'CAP' || upper === 'MAN') {
    subtype = upper;
  } else {
    fieldErrors.loaiBenhAn = 'Loại bệnh án phải là CAP hoặc MAN.';
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    fieldErrors.items = 'Cần ít nhất một dòng tổn thương.';
  }

  const wireItems: LesionDetailItemWire[] = [];
  if (subtype && Array.isArray(rows) && rows.length > 0) {
    const rowErrors: Record<number, LesionRowFieldErrors> = {};
    rows.forEach((row, index) => {
      const checked = validateAndBuildRow(subtype, row, knownWhealIds);
      if (Object.keys(checked.errors).length > 0) {
        rowErrors[index] = checked.errors;
      } else if (checked.wire) {
        wireItems.push(checked.wire);
      }
    });
    if (Object.keys(rowErrors).length > 0) {
      fieldErrors.rows = rowErrors;
    }
  }

  if (fieldErrors.examId || fieldErrors.loaiBenhAn || fieldErrors.items || fieldErrors.rows) {
    throw new LesionDetailsError('validation', fieldErrors.items || fieldErrors.examId ? '2001' : '2003', fieldErrors);
  }

  return { exam_id: examId, items: wireItems };
}

export function buildUpdateLesionDetailBody(
  subtypeRaw: string | undefined,
  row: LesionDetailRowInput,
  knownWhealIds?: ReadonlySet<string>,
): LesionDetailItemWire {
  const subtype = normalizeSubtype(subtypeRaw);
  const checked = validateAndBuildRow(subtype, row, knownWhealIds);
  if (Object.keys(checked.errors).length > 0 || !checked.wire) {
    throw new LesionDetailsError('validation', '2003', { rows: { 0: checked.errors } });
  }
  return checked.wire;
}

export function buildWhealCharacteristicBody(input: WhealCharacteristicInput): WhealCharacteristicWireBody {
  const ten = input.tenDacDiem.trim();
  if (!ten) {
    throw new LesionDetailsError('validation', '2001', { tenDacDiem: 'Nhập tên đặc điểm sẩn phù.' });
  }
  if (ten.length > 150) {
    throw new LesionDetailsError('validation', '2003', { tenDacDiem: 'Tên đặc điểm tối đa 150 ký tự.' });
  }
  const moTa = input.moTa?.trim();
  return {
    ten_dac_diem: ten,
    ...(moTa ? { mo_ta: moTa } : {}),
  };
}
