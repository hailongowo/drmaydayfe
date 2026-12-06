import { toIsoDateTimeInput } from '../ui/vietnameseDate.ts';
import type { Reply } from '../auth/contracts.ts';

export type VitalSignsSourceMode = 'mock' | 'remote';
export type VitalSignsConfigMode = VitalSignsSourceMode | 'off';

export const freshness = 5 * 60 * 1000;
export const retention = 24 * 60 * 60 * 1000;
export const validationMessage = 'Kiểm tra giá trị và đơn vị của lần đo.';

export function resolveVitalSignsSource(
  authSource: VitalSignsSourceMode,
  override?: string,
): VitalSignsConfigMode {
  if (override === 'off' || override === 'mock' || override === 'remote') return override;
  return authSource;
}

export const canViewVitalSigns = (role: string) =>
  role === 'bac_si' || role === 'admin' || role === 'benh_nhan';
export const canAddVitalSigns = (role: string) => role === 'bac_si' || role === 'admin';

export type VitalSignFieldKey =
  | 'examId'
  | 'thoiDiemDo'
  | 'machLanPhut'
  | 'huyetApTamThu'
  | 'huyetApTamTruong'
  | 'nhipThoLanPhut'
  | 'spo2PhanTram'
  | 'batThuongCoQuanGhiRo'
  | 'form';

export type VitalSignFieldErrors = Partial<Record<VitalSignFieldKey, string>>;

export type VitalSignsIssue =
  | 'validation'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'server'
  | 'uncertain'
  | 'storage'
  | 'timeout';

export class VitalSignsError extends Error {
  readonly issue: VitalSignsIssue;
  readonly code?: string;
  readonly fieldErrors?: VitalSignFieldErrors;

  constructor(issue: VitalSignsIssue, code?: string, fieldErrors?: VitalSignFieldErrors) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export type ExamFeverContext = {
  sot: boolean;
  sotNhietDoC?: number;
};

export type VitalSignEntry = {
  vitalSignId: string;
  examId: string;
  thoiDiemDo: string;
  machLanPhut?: number;
  huyetApTamThu?: number;
  huyetApTamTruong?: number;
  nhipThoLanPhut?: number;
  spo2PhanTram?: number;
  coBatThuongCoQuan?: boolean;
  batThuongCoQuanGhiRo?: string;
};

export type AddVitalSignInput = {
  examId: string;
  thoiDiemDo?: string;
  machLanPhut?: string;
  huyetApTamThu?: string;
  huyetApTamTruong?: string;
  nhipThoLanPhut?: string;
  spo2PhanTram?: string;
  coBatThuongCoQuan?: boolean;
  batThuongCoQuanGhiRo?: string;
};

export type AddVitalSignsWireBody = {
  exam_id: string;
  thoi_diem_do?: string;
  mach_lan_phut?: number;
  huyet_ap_tam_thu?: number;
  huyet_ap_tam_truong?: number;
  nhip_tho_lan_phut?: number;
  spo2_phan_tram?: number;
  co_bat_thuong_co_quan?: boolean;
  bat_thuong_co_quan_ghi_ro?: string;
};

export type VitalSignsScope = {
  accountId: string;
  role: string;
  environment: string;
  source: VitalSignsSourceMode;
  personId?: string;
};

export type VitalSignsAccess = {
  owner: { accountId: string; role: string };
  now(): number | undefined;
  invalidate(issue: 'expired' | 'storage' | 'clock'): void;
  authorize(send: (token: string) => Promise<Reply>, signal: AbortSignal): Promise<Reply>;
};

export interface VitalSignsSource {
  getListVitalSigns(
    access: VitalSignsAccess,
    scope: VitalSignsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply>;
  addVitalSigns(
    access: VitalSignsAccess,
    scope: VitalSignsScope,
    body: AddVitalSignsWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
}

const isoOffsetDateTimePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

export function isValidIsoOffsetDateTime(value: string): boolean {
  return isoOffsetDateTimePattern.test(value) && Number.isFinite(Date.parse(value));
}

export function normalizeId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value.trim()) > 0) return value.trim();
  throw new VitalSignsError('data');
}

export function normalizeExamIdInput(value: string): string {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new VitalSignsError('validation', undefined, { examId: 'Mã phiên khám phải là số nguyên dương.' });
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new VitalSignsError('validation', undefined, { examId: 'Mã phiên khám phải là số nguyên dương.' });
  }
  return String(parsed);
}

function parsePositiveInt(
  raw: string | undefined,
  field: VitalSignFieldKey,
  label: string,
  errors: VitalSignFieldErrors,
): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    errors[field] = `${label} phải là số nguyên dương (> 0).`;
    return undefined;
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num <= 0) {
    errors[field] = `${label} phải lớn hơn 0.`;
    return undefined;
  }
  return num;
}

function parseSpo2(raw: string | undefined, errors: VitalSignFieldErrors): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const trimmed = raw.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    errors.spo2PhanTram = 'SpO₂ phải là số trong khoảng 0–100%.';
    return undefined;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    errors.spo2PhanTram = 'SpO₂ phải nằm trong khoảng 0–100%.';
    return undefined;
  }
  return num;
}

export function buildAddVitalSignsBody(input: AddVitalSignInput): AddVitalSignsWireBody {
  const errors: VitalSignFieldErrors = {};

  let examId = '';
  try {
    examId = normalizeExamIdInput(input.examId);
  } catch {
    errors.examId = 'Mã phiên khám phải là số nguyên dương.';
  }

  let thoiDiemDo: string | undefined;
  if (input.thoiDiemDo !== undefined && input.thoiDiemDo.trim() !== '') {
    const trimmed = toIsoDateTimeInput(input.thoiDiemDo.trim());
    if (!isValidIsoOffsetDateTime(trimmed)) {
      errors.thoiDiemDo = 'Nhập thời điểm đo theo dạng DD/MM/YYYY HH:mm (giờ Việt Nam).';
    } else {
      thoiDiemDo = trimmed;
    }
  }

  const mach = parsePositiveInt(input.machLanPhut, 'machLanPhut', 'Mạch (lần/phút)', errors);
  const tamThu = parsePositiveInt(input.huyetApTamThu, 'huyetApTamThu', 'Huyết áp tâm thu (mmHg)', errors);
  const tamTruong = parsePositiveInt(input.huyetApTamTruong, 'huyetApTamTruong', 'Huyết áp tâm trương (mmHg)', errors);
  const nhipTho = parsePositiveInt(input.nhipThoLanPhut, 'nhipThoLanPhut', 'Nhịp thở (lần/phút)', errors);
  const spo2 = parseSpo2(input.spo2PhanTram, errors);

  if (tamThu !== undefined && tamTruong !== undefined && tamTruong >= tamThu) {
    errors.huyetApTamTruong = 'Huyết áp tâm trương phải thấp hơn huyết áp tâm thu.';
  }

  let ghiRo: string | undefined;
  if (input.coBatThuongCoQuan === true) {
    const trimmed = input.batThuongCoQuanGhiRo?.trim();
    if (!trimmed) {
      errors.batThuongCoQuanGhiRo = 'Bắt buộc ghi rõ khi có bất thường cơ quan khác.';
    } else {
      ghiRo = trimmed;
    }
  }

  const hasAnyMeasurement =
    mach !== undefined ||
    tamThu !== undefined ||
    tamTruong !== undefined ||
    nhipTho !== undefined ||
    spo2 !== undefined ||
    input.coBatThuongCoQuan !== undefined;

  if (!hasAnyMeasurement && Object.keys(errors).length === 0) {
    errors.form = 'Nhập ít nhất một chỉ số sinh hiệu hoặc trạng thái bất thường cơ quan.';
  }

  if (Object.keys(errors).length > 0) {
    throw new VitalSignsError('validation', undefined, errors);
  }

  const body: AddVitalSignsWireBody = { exam_id: examId };
  if (thoiDiemDo !== undefined) body.thoi_diem_do = thoiDiemDo;
  if (mach !== undefined) body.mach_lan_phut = mach;
  if (tamThu !== undefined) body.huyet_ap_tam_thu = tamThu;
  if (tamTruong !== undefined) body.huyet_ap_tam_truong = tamTruong;
  if (nhipTho !== undefined) body.nhip_tho_lan_phut = nhipTho;
  if (spo2 !== undefined) body.spo2_phan_tram = spo2;
  if (typeof input.coBatThuongCoQuan === 'boolean') {
    body.co_bat_thuong_co_quan = input.coBatThuongCoQuan;
    if (input.coBatThuongCoQuan && ghiRo !== undefined) {
      body.bat_thuong_co_quan_ghi_ro = ghiRo;
    }
  }
  return body;
}
