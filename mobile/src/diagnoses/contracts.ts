import type { Reply } from '../auth/contracts.ts';

export type DiagnosesSourceMode = 'mock' | 'remote';
export type DiagnosesConfigMode = DiagnosesSourceMode | 'off';
export type DiagnosisRecordType = 'CAP' | 'MAN';

export const freshness = 5 * 60 * 1000;
export const retention = 24 * 60 * 60 * 1000;
export const validationMessage = 'Kiểm tra loại hồ sơ và mô tả chẩn đoán.';

export const primaryDiagnosisValues = [
  'CSU',
  'CIndU',
  'CSU + CIndU',
  'Phu mach don thuan',
] as const;
export type PrimaryDiagnosis = typeof primaryDiagnosisValues[number];

export const primaryDiagnosisLabels: Record<PrimaryDiagnosis, string> = {
  CSU: 'Mày đay tự phát mạn tính (CSU)',
  CIndU: 'Mày đay cảm ứng mạn tính (CIndU)',
  'CSU + CIndU': 'CSU + CIndU',
  'Phu mach don thuan': 'Phù mạch đơn thuần',
};

export const csuSubtypeValues = [
  'CSU Type I',
  'CSU Type IIb',
  'Chong lap Type I + Type IIb',
  'Khong xac dinh',
] as const;
export type CsuSubtype = typeof csuSubtypeValues[number];

export const csuSubtypeLabels: Record<CsuSubtype, string> = {
  'CSU Type I': 'CSU Type I',
  'CSU Type IIb': 'CSU Type IIb',
  'Chong lap Type I + Type IIb': 'Chồng lấp CSU Type I + CSU Type IIb',
  'Khong xac dinh': 'Không xác định',
};

export const diseaseCourseValues = [
  'Chi san phu',
  'Chi phu mach',
  'San phu + phu mach',
] as const;
export type DiseaseCourse = typeof diseaseCourseValues[number];

export const diseaseCourseLabels: Record<DiseaseCourse, string> = {
  'Chi san phu': 'Chỉ sẩn phù',
  'Chi phu mach': 'Chỉ phù mạch',
  'San phu + phu mach': 'Sẩn phù + phù mạch',
};

export function resolveDiagnosesSource(
  authSource: DiagnosesSourceMode,
  override?: string,
): DiagnosesConfigMode {
  if (override === 'off' || override === 'mock' || override === 'remote') return override;
  return authSource;
}

export const canManageDiagnoses = (role: string) => role === 'bac_si' || role === 'admin';

export const isDiagnosisRecordType = (value: unknown): value is DiagnosisRecordType =>
  value === 'CAP' || value === 'MAN';

export const isPrimaryDiagnosis = (value: unknown): value is PrimaryDiagnosis =>
  primaryDiagnosisValues.some((item) => item === value);

export const isCsuSubtype = (value: unknown): value is CsuSubtype =>
  csuSubtypeValues.some((item) => item === value);

export const isDiseaseCourse = (value: unknown): value is DiseaseCourse =>
  diseaseCourseValues.some((item) => item === value);

export const hasCsuDiagnosis = (value?: string) => value === 'CSU' || value === 'CSU + CIndU';
export const hasCinduDiagnosis = (value?: string) => value === 'CIndU' || value === 'CSU + CIndU';

const isoDurationPattern = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

export function isValidIsoDuration(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'P' || trimmed === 'PT') return false;
  return isoDurationPattern.test(trimmed);
}

export type DiagnosesFieldKey =
  | 'recordId'
  | 'chanDoanChinh'
  | 'phanNhomCsu'
  | 'mayDayCamUngKhacGhiRo'
  | 'bieuHienQuaTrinhBenh'
  | 'tuoiLanDauBiBenh'
  | 'soLanMayDayCapTruoc'
  | 'thoiGianTiepXucDenKhoiPhat'
  | 'thoiGianKeoDaiTb'
  | 'dotGanNhatCach'
  | 'form';

export type DiagnosesFieldErrors = Partial<Record<DiagnosesFieldKey, string>>;

export type DiagnosesIssue =
  | 'validation'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'type-mismatch'
  | 'unsupported'
  | 'server'
  | 'uncertain'
  | 'storage'
  | 'timeout';

export class DiagnosesError extends Error {
  readonly issue: DiagnosesIssue;
  readonly code?: string;
  readonly fieldErrors?: DiagnosesFieldErrors;

  constructor(issue: DiagnosesIssue, code?: string, fieldErrors?: DiagnosesFieldErrors) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export type AcuteDiagnosis = {
  recordId: string;
  loaiBenhAn: 'CAP';
  nhapVien?: boolean;
  cdSocPhanVe?: boolean;
  cdPhanVe?: boolean;
  cdMayDayCapNang?: boolean;
  cdMayDayCapThongThuong?: boolean;
  tienSuBenhNenDa?: string;
  tienSuBenhNenHoHap?: string;
  tienSuBenhNenTuanHoan?: string;
  tienSuBenhTimMachGhiRo?: string;
  tienSuBenhTieuHoaManTinhGhiRo?: string;
  tienSuBenhNenTieuHoa?: string;
  nhomYeuToNghiNgo?: string;
  coNghiNgoDotNay?: boolean;
  tenYeuToNghiNgo?: string;
  loaiTienSu?: string;
  daTungPhanUngTruocDay?: boolean;
  thoiGianTiepXucDenKhoiPhat?: string;
  thoiGianKeoDaiTb?: string;
  dotGanNhatCach?: string;
  tienSuPhanVeGhiRo?: string;
  tienSuDiUngGhiRo?: string;
  daDieuTriBenhDotNay?: boolean;
  tuoiLanDauBiBenh?: number;
  soLanMayDayCapTruoc?: number;
  benhPhu?: string;
};

export type ChronicDiagnosis = {
  recordId: string;
  loaiBenhAn: 'MAN';
  chanDoanChinh?: PrimaryDiagnosis;
  phanNhomCsu?: CsuSubtype;
  chungDaVeNoi?: boolean;
  mayDayCholinergic?: boolean;
  mayDayDoLanh?: boolean;
  mayDayDoNong?: boolean;
  mayDayAdrenergic?: boolean;
  mayDayDoNuoc?: boolean;
  mayDayDoAnhSang?: boolean;
  mayDayCamUngKhac?: boolean;
  mayDayCamUngKhacGhiRo?: string;
  bieuHienQuaTrinhBenh?: DiseaseCourse;
};

export type DiagnosisRecord = AcuteDiagnosis | ChronicDiagnosis;

export type DecisionSupportResult = {
  examId: string;
  status: string;
  phanNhomCsu: string;
};

export type AcuteDiagnosisInput = {
  recordId: string;
  nhapVien: boolean;
  cdSocPhanVe: boolean;
  cdPhanVe: boolean;
  cdMayDayCapNang: boolean;
  cdMayDayCapThongThuong: boolean;
  tienSuBenhNenDa: string;
  tienSuBenhNenHoHap: string;
  tienSuBenhNenTuanHoan: string;
  tienSuBenhTimMachGhiRo: string;
  tienSuBenhTieuHoaManTinhGhiRo: string;
  tienSuBenhNenTieuHoa: string;
  nhomYeuToNghiNgo: string;
  coNghiNgoDotNay: boolean;
  tenYeuToNghiNgo: string;
  loaiTienSu: string;
  daTungPhanUngTruocDay: boolean;
  thoiGianTiepXucDenKhoiPhat: string;
  thoiGianKeoDaiTb: string;
  dotGanNhatCach: string;
  tienSuPhanVeGhiRo: string;
  tienSuDiUngGhiRo: string;
  daDieuTriBenhDotNay: boolean;
  tuoiLanDauBiBenh: string;
  soLanMayDayCapTruoc: string;
  benhPhu: string;
};

export type ChronicDiagnosisInput = {
  recordId: string;
  chanDoanChinh: string;
  phanNhomCsu: string;
  chungDaVeNoi: boolean;
  mayDayCholinergic: boolean;
  mayDayDoLanh: boolean;
  mayDayDoNong: boolean;
  mayDayAdrenergic: boolean;
  mayDayDoNuoc: boolean;
  mayDayDoAnhSang: boolean;
  mayDayCamUngKhac: boolean;
  mayDayCamUngKhacGhiRo: string;
  bieuHienQuaTrinhBenh: string;
};

export type DiagnosisDraft =
  | { loaiBenhAn: 'CAP'; recordId: string; input: AcuteDiagnosisInput; savedAt: number }
  | { loaiBenhAn: 'MAN'; recordId: string; input: ChronicDiagnosisInput; savedAt: number };

export type UpsertAcuteDiagnosisWireBody = {
  record_id: number;
  nhap_vien?: boolean;
  cd_soc_phan_ve?: boolean;
  cd_phan_ve?: boolean;
  cd_may_day_cap_nang?: boolean;
  cd_may_day_cap_thong_thuong?: boolean;
  tien_su_benh_nen_da?: string;
  tien_su_benh_nen_ho_hap?: string;
  tien_su_benh_nen_tuan_hoan?: string;
  tien_su_benh_tim_mach_ghi_ro?: string;
  tien_su_benh_tieu_hoa_man_tinh_ghi_ro?: string;
  tien_su_benh_nen_tieu_hoa?: string;
  nhom_yeu_to_nghi_ngo?: string;
  co_nghi_ngo_dot_nay?: boolean;
  ten_yeu_to_nghi_ngo?: string;
  loai_tien_su?: string;
  da_tung_phan_ung_truoc_day?: boolean;
  thoi_gian_tiep_xuc_den_khoi_phat?: string;
  thoi_gian_keo_dai_tb?: string;
  dot_gan_nhat_cach?: string;
  tien_su_phan_ve_ghi_ro?: string;
  tien_su_di_ung_ghi_ro?: string;
  da_dieu_tri_benh_dot_nay?: boolean;
  tuoi_lan_dau_bi_benh?: number;
  so_lan_may_day_cap_truoc?: number;
  benh_phu?: string;
};

export type UpsertChronicDiagnosisWireBody = {
  record_id: number;
  chan_doan_chinh?: PrimaryDiagnosis;
  phan_nhom_csu?: CsuSubtype;
  chung_da_ve_noi?: boolean;
  may_day_cholinergic?: boolean;
  may_day_do_lanh?: boolean;
  may_day_do_nong?: boolean;
  may_day_adrenergic?: boolean;
  may_day_do_nuoc?: boolean;
  may_day_do_anh_sang?: boolean;
  may_day_cam_ung_khac?: boolean;
  may_day_cam_ung_khac_ghi_ro?: string;
  bieu_hien_qua_trinh_benh?: DiseaseCourse;
};

export type DiagnosesScope = {
  accountId: string;
  role: string;
  environment: string;
  source: DiagnosesSourceMode;
};

export type DiagnosesAccess = {
  owner: { accountId: string; role: string };
  now(): number | undefined;
  invalidate(issue: 'expired' | 'storage' | 'clock'): void;
  authorize(send: (token: string) => Promise<Reply>, signal: AbortSignal): Promise<Reply>;
};

export interface DiagnosesSource {
  getRecordDetail(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertAcuteDiagnosis(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    body: UpsertAcuteDiagnosisWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertChronicDiagnosis(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    body: UpsertChronicDiagnosisWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  getDecisionSupport(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply>;
}

export function emptyAcuteInput(recordId = ''): AcuteDiagnosisInput {
  return {
    recordId,
    nhapVien: false,
    cdSocPhanVe: false,
    cdPhanVe: false,
    cdMayDayCapNang: false,
    cdMayDayCapThongThuong: false,
    tienSuBenhNenDa: '',
    tienSuBenhNenHoHap: '',
    tienSuBenhNenTuanHoan: '',
    tienSuBenhTimMachGhiRo: '',
    tienSuBenhTieuHoaManTinhGhiRo: '',
    tienSuBenhNenTieuHoa: '',
    nhomYeuToNghiNgo: '',
    coNghiNgoDotNay: false,
    tenYeuToNghiNgo: '',
    loaiTienSu: '',
    daTungPhanUngTruocDay: false,
    thoiGianTiepXucDenKhoiPhat: '',
    thoiGianKeoDaiTb: '',
    dotGanNhatCach: '',
    tienSuPhanVeGhiRo: '',
    tienSuDiUngGhiRo: '',
    daDieuTriBenhDotNay: false,
    tuoiLanDauBiBenh: '',
    soLanMayDayCapTruoc: '',
    benhPhu: '',
  };
}

export function emptyChronicInput(recordId = ''): ChronicDiagnosisInput {
  return {
    recordId,
    chanDoanChinh: '',
    phanNhomCsu: '',
    chungDaVeNoi: false,
    mayDayCholinergic: false,
    mayDayDoLanh: false,
    mayDayDoNong: false,
    mayDayAdrenergic: false,
    mayDayDoNuoc: false,
    mayDayDoAnhSang: false,
    mayDayCamUngKhac: false,
    mayDayCamUngKhacGhiRo: '',
    bieuHienQuaTrinhBenh: '',
  };
}

export function acuteInputFromRecord(record: AcuteDiagnosis): AcuteDiagnosisInput {
  return {
    recordId: record.recordId,
    nhapVien: Boolean(record.nhapVien),
    cdSocPhanVe: Boolean(record.cdSocPhanVe),
    cdPhanVe: Boolean(record.cdPhanVe),
    cdMayDayCapNang: Boolean(record.cdMayDayCapNang),
    cdMayDayCapThongThuong: Boolean(record.cdMayDayCapThongThuong),
    tienSuBenhNenDa: record.tienSuBenhNenDa ?? '',
    tienSuBenhNenHoHap: record.tienSuBenhNenHoHap ?? '',
    tienSuBenhNenTuanHoan: record.tienSuBenhNenTuanHoan ?? '',
    tienSuBenhTimMachGhiRo: record.tienSuBenhTimMachGhiRo ?? '',
    tienSuBenhTieuHoaManTinhGhiRo: record.tienSuBenhTieuHoaManTinhGhiRo ?? '',
    tienSuBenhNenTieuHoa: record.tienSuBenhNenTieuHoa ?? '',
    nhomYeuToNghiNgo: record.nhomYeuToNghiNgo ?? '',
    coNghiNgoDotNay: Boolean(record.coNghiNgoDotNay),
    tenYeuToNghiNgo: record.tenYeuToNghiNgo ?? '',
    loaiTienSu: record.loaiTienSu ?? '',
    daTungPhanUngTruocDay: Boolean(record.daTungPhanUngTruocDay),
    thoiGianTiepXucDenKhoiPhat: record.thoiGianTiepXucDenKhoiPhat ?? '',
    thoiGianKeoDaiTb: record.thoiGianKeoDaiTb ?? '',
    dotGanNhatCach: record.dotGanNhatCach ?? '',
    tienSuPhanVeGhiRo: record.tienSuPhanVeGhiRo ?? '',
    tienSuDiUngGhiRo: record.tienSuDiUngGhiRo ?? '',
    daDieuTriBenhDotNay: Boolean(record.daDieuTriBenhDotNay),
    tuoiLanDauBiBenh: record.tuoiLanDauBiBenh !== undefined ? String(record.tuoiLanDauBiBenh) : '',
    soLanMayDayCapTruoc: record.soLanMayDayCapTruoc !== undefined ? String(record.soLanMayDayCapTruoc) : '',
    benhPhu: record.benhPhu ?? '',
  };
}

export function chronicInputFromRecord(record: ChronicDiagnosis): ChronicDiagnosisInput {
  return {
    recordId: record.recordId,
    chanDoanChinh: record.chanDoanChinh ?? '',
    phanNhomCsu: record.phanNhomCsu ?? '',
    chungDaVeNoi: Boolean(record.chungDaVeNoi),
    mayDayCholinergic: Boolean(record.mayDayCholinergic),
    mayDayDoLanh: Boolean(record.mayDayDoLanh),
    mayDayDoNong: Boolean(record.mayDayDoNong),
    mayDayAdrenergic: Boolean(record.mayDayAdrenergic),
    mayDayDoNuoc: Boolean(record.mayDayDoNuoc),
    mayDayDoAnhSang: Boolean(record.mayDayDoAnhSang),
    mayDayCamUngKhac: Boolean(record.mayDayCamUngKhac),
    mayDayCamUngKhacGhiRo: record.mayDayCamUngKhac ? (record.mayDayCamUngKhacGhiRo ?? '') : '',
    bieuHienQuaTrinhBenh: record.bieuHienQuaTrinhBenh ?? '',
  };
}

export function normalizeRecordIdInput(value: string): string {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new DiagnosesError('validation', '2003', { recordId: 'Nhập mã hồ sơ hợp lệ.' });
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new DiagnosesError('validation', '2003', { recordId: 'Nhập mã hồ sơ hợp lệ.' });
  }
  return String(parsed);
}

export function parseSafeIntId(value: string): number {
  const normalized = normalizeRecordIdInput(value);
  return Number(normalized);
}

export function sanitizeChronicInput(input: ChronicDiagnosisInput): ChronicDiagnosisInput {
  const showCsu = hasCsuDiagnosis(input.chanDoanChinh);
  const showCindu = hasCinduDiagnosis(input.chanDoanChinh);
  return {
    ...input,
    phanNhomCsu: showCsu ? input.phanNhomCsu : '',
    chungDaVeNoi: showCindu ? input.chungDaVeNoi : false,
    mayDayCholinergic: showCindu ? input.mayDayCholinergic : false,
    mayDayDoLanh: showCindu ? input.mayDayDoLanh : false,
    mayDayDoNong: showCindu ? input.mayDayDoNong : false,
    mayDayAdrenergic: showCindu ? input.mayDayAdrenergic : false,
    mayDayDoNuoc: showCindu ? input.mayDayDoNuoc : false,
    mayDayDoAnhSang: showCindu ? input.mayDayDoAnhSang : false,
    mayDayCamUngKhac: showCindu ? input.mayDayCamUngKhac : false,
    mayDayCamUngKhacGhiRo: showCindu && input.mayDayCamUngKhac ? input.mayDayCamUngKhacGhiRo : '',
  };
}

function parseOptionalNonNegInt(
  raw: string,
  field: DiagnosesFieldKey,
  errors: DiagnosesFieldErrors,
  message: string,
): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!/^\d+$/.test(trimmed)) {
    errors[field] = message;
    return undefined;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    errors[field] = message;
    return undefined;
  }
  return parsed;
}

function parseOptionalDuration(
  raw: string,
  field: DiagnosesFieldKey,
  errors: DiagnosesFieldErrors,
): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!isValidIsoDuration(trimmed)) {
    errors[field] = 'Nhập định dạng thời lượng ISO-8601 (ví dụ: PT2H, PT30M, P2D).';
    return undefined;
  }
  return trimmed;
}

const optText = (raw: string) => {
  const trimmed = raw.trim();
  return trimmed ? trimmed : undefined;
};

export function buildAcuteDiagnosisBody(
  input: AcuteDiagnosisInput,
  expectedRecordType?: DiagnosisRecordType,
): UpsertAcuteDiagnosisWireBody {
  const errors: DiagnosesFieldErrors = {};
  let recordId = 0;
  try {
    recordId = parseSafeIntId(input.recordId);
  } catch {
    errors.recordId = 'Nhập mã hồ sơ hợp lệ.';
  }
  if (expectedRecordType && expectedRecordType !== 'CAP') {
    errors.recordId = validationMessage;
  }

  const tuoiLanDauBiBenh = parseOptionalNonNegInt(
    input.tuoiLanDauBiBenh,
    'tuoiLanDauBiBenh',
    errors,
    'Tuổi lần đầu bị bệnh phải là số nguyên không âm.',
  );
  const soLanMayDayCapTruoc = parseOptionalNonNegInt(
    input.soLanMayDayCapTruoc,
    'soLanMayDayCapTruoc',
    errors,
    'Số lần mày đay cấp trước phải là số nguyên không âm.',
  );
  const thoiGianTiepXucDenKhoiPhat = parseOptionalDuration(
    input.thoiGianTiepXucDenKhoiPhat,
    'thoiGianTiepXucDenKhoiPhat',
    errors,
  );
  const thoiGianKeoDaiTb = parseOptionalDuration(
    input.thoiGianKeoDaiTb,
    'thoiGianKeoDaiTb',
    errors,
  );
  const dotGanNhatCach = parseOptionalDuration(
    input.dotGanNhatCach,
    'dotGanNhatCach',
    errors,
  );

  if (Object.keys(errors).length > 0) {
    throw new DiagnosesError('validation', '2003', errors);
  }

  const body: UpsertAcuteDiagnosisWireBody = {
    record_id: recordId,
    nhap_vien: input.nhapVien,
    cd_soc_phan_ve: input.cdSocPhanVe,
    cd_phan_ve: input.cdPhanVe,
    cd_may_day_cap_nang: input.cdMayDayCapNang,
    cd_may_day_cap_thong_thuong: input.cdMayDayCapThongThuong,
    co_nghi_ngo_dot_nay: input.coNghiNgoDotNay,
    da_tung_phan_ung_truoc_day: input.daTungPhanUngTruocDay,
    da_dieu_tri_benh_dot_nay: input.daDieuTriBenhDotNay,
  };
  const assignStr = (key: keyof UpsertAcuteDiagnosisWireBody, raw: string) => {
    const val = optText(raw);
    if (val !== undefined) (body as Record<string, unknown>)[key] = val;
  };
  assignStr('tien_su_benh_nen_da', input.tienSuBenhNenDa);
  assignStr('tien_su_benh_nen_ho_hap', input.tienSuBenhNenHoHap);
  assignStr('tien_su_benh_nen_tuan_hoan', input.tienSuBenhNenTuanHoan);
  assignStr('tien_su_benh_tim_mach_ghi_ro', input.tienSuBenhTimMachGhiRo);
  assignStr('tien_su_benh_tieu_hoa_man_tinh_ghi_ro', input.tienSuBenhTieuHoaManTinhGhiRo);
  assignStr('tien_su_benh_nen_tieu_hoa', input.tienSuBenhNenTieuHoa);
  assignStr('nhom_yeu_to_nghi_ngo', input.nhomYeuToNghiNgo);
  assignStr('ten_yeu_to_nghi_ngo', input.tenYeuToNghiNgo);
  assignStr('loai_tien_su', input.loaiTienSu);
  assignStr('tien_su_phan_ve_ghi_ro', input.tienSuPhanVeGhiRo);
  assignStr('tien_su_di_ung_ghi_ro', input.tienSuDiUngGhiRo);
  assignStr('benh_phu', input.benhPhu);

  if (thoiGianTiepXucDenKhoiPhat !== undefined) body.thoi_gian_tiep_xuc_den_khoi_phat = thoiGianTiepXucDenKhoiPhat;
  if (thoiGianKeoDaiTb !== undefined) body.thoi_gian_keo_dai_tb = thoiGianKeoDaiTb;
  if (dotGanNhatCach !== undefined) body.dot_gan_nhat_cach = dotGanNhatCach;
  if (tuoiLanDauBiBenh !== undefined) body.tuoi_lan_dau_bi_benh = tuoiLanDauBiBenh;
  if (soLanMayDayCapTruoc !== undefined) body.so_lan_may_day_cap_truoc = soLanMayDayCapTruoc;
  return body;
}

export function buildChronicDiagnosisBody(
  rawInput: ChronicDiagnosisInput,
  expectedRecordType?: DiagnosisRecordType,
): UpsertChronicDiagnosisWireBody {
  const input = sanitizeChronicInput(rawInput);
  const errors: DiagnosesFieldErrors = {};
  let recordId = 0;
  try {
    recordId = parseSafeIntId(input.recordId);
  } catch {
    errors.recordId = 'Nhập mã hồ sơ hợp lệ.';
  }
  if (expectedRecordType && expectedRecordType !== 'MAN') {
    errors.recordId = validationMessage;
  }

  const primary = input.chanDoanChinh.trim();
  if (primary && !isPrimaryDiagnosis(primary)) {
    errors.chanDoanChinh = 'Chọn chẩn đoán chính hợp lệ.';
  }

  const showCsu = hasCsuDiagnosis(primary);
  const csuSubtype = input.phanNhomCsu.trim();
  if (showCsu && csuSubtype && !isCsuSubtype(csuSubtype)) {
    errors.phanNhomCsu = 'Chọn phân nhóm CSU hợp lệ.';
  }

  const showCindu = hasCinduDiagnosis(primary);
  const otherInducibleDesc = input.mayDayCamUngKhacGhiRo.trim();
  if (showCindu && input.mayDayCamUngKhac && !otherInducibleDesc) {
    errors.mayDayCamUngKhacGhiRo = 'Nhập mô tả mày đay cảm ứng khác.';
  }

  const course = input.bieuHienQuaTrinhBenh.trim();
  if (course && !isDiseaseCourse(course)) {
    errors.bieuHienQuaTrinhBenh = 'Chọn biểu hiện quá trình bệnh hợp lệ.';
  }

  if (Object.keys(errors).length > 0) {
    throw new DiagnosesError('validation', '2003', errors);
  }

  const body: UpsertChronicDiagnosisWireBody = {
    record_id: recordId,
    ...(primary ? { chan_doan_chinh: primary as PrimaryDiagnosis } : {}),
    ...(showCsu && csuSubtype ? { phan_nhom_csu: csuSubtype as CsuSubtype } : {}),
    chung_da_ve_noi: showCindu ? input.chungDaVeNoi : false,
    may_day_cholinergic: showCindu ? input.mayDayCholinergic : false,
    may_day_do_lanh: showCindu ? input.mayDayDoLanh : false,
    may_day_do_nong: showCindu ? input.mayDayDoNong : false,
    may_day_adrenergic: showCindu ? input.mayDayAdrenergic : false,
    may_day_do_nuoc: showCindu ? input.mayDayDoNuoc : false,
    may_day_do_anh_sang: showCindu ? input.mayDayDoAnhSang : false,
    may_day_cam_ung_khac: showCindu ? input.mayDayCamUngKhac : false,
    // Backend ChronicDiagnosisServiceImpl rejects non-null ghi_ro when may_day_cam_ung_khac !== true.
    ...(showCindu && input.mayDayCamUngKhac ? { may_day_cam_ung_khac_ghi_ro: otherInducibleDesc } : {}),
    ...(course ? { bieu_hien_qua_trinh_benh: course as DiseaseCourse } : {}),
  };
  return body;
}

export function toWireDiagnosis(record: DiagnosisRecord): Record<string, unknown> {
  if (record.loaiBenhAn === 'CAP') {
    const out: Record<string, unknown> = {
      record_id: Number(record.recordId),
      loai_benh_an: 'CAP',
    };
    if (record.nhapVien !== undefined) out.nhap_vien = record.nhapVien;
    if (record.cdSocPhanVe !== undefined) out.cd_soc_phan_ve = record.cdSocPhanVe;
    if (record.cdPhanVe !== undefined) out.cd_phan_ve = record.cdPhanVe;
    if (record.cdMayDayCapNang !== undefined) out.cd_may_day_cap_nang = record.cdMayDayCapNang;
    if (record.cdMayDayCapThongThuong !== undefined) out.cd_may_day_cap_thong_thuong = record.cdMayDayCapThongThuong;
    if (record.tienSuBenhNenDa !== undefined) out.tien_su_benh_nen_da = record.tienSuBenhNenDa;
    if (record.tienSuBenhNenHoHap !== undefined) out.tien_su_benh_nen_ho_hap = record.tienSuBenhNenHoHap;
    if (record.tienSuBenhNenTuanHoan !== undefined) out.tien_su_benh_nen_tuan_hoan = record.tienSuBenhNenTuanHoan;
    if (record.tienSuBenhTimMachGhiRo !== undefined) out.tien_su_benh_tim_mach_ghi_ro = record.tienSuBenhTimMachGhiRo;
    if (record.tienSuBenhTieuHoaManTinhGhiRo !== undefined) {
      out.tien_su_benh_tieu_hoa_man_tinh_ghi_ro = record.tienSuBenhTieuHoaManTinhGhiRo;
    }
    if (record.tienSuBenhNenTieuHoa !== undefined) out.tien_su_benh_nen_tieu_hoa = record.tienSuBenhNenTieuHoa;
    if (record.nhomYeuToNghiNgo !== undefined) out.nhom_yeu_to_nghi_ngo = record.nhomYeuToNghiNgo;
    if (record.coNghiNgoDotNay !== undefined) out.co_nghi_ngo_dot_nay = record.coNghiNgoDotNay;
    if (record.tenYeuToNghiNgo !== undefined) out.ten_yeu_to_nghi_ngo = record.tenYeuToNghiNgo;
    if (record.loaiTienSu !== undefined) out.loai_tien_su = record.loaiTienSu;
    if (record.daTungPhanUngTruocDay !== undefined) out.da_tung_phan_ung_truoc_day = record.daTungPhanUngTruocDay;
    if (record.thoiGianTiepXucDenKhoiPhat !== undefined) {
      out.thoi_gian_tiep_xuc_den_khoi_phat = record.thoiGianTiepXucDenKhoiPhat;
    }
    if (record.thoiGianKeoDaiTb !== undefined) out.thoi_gian_keo_dai_tb = record.thoiGianKeoDaiTb;
    if (record.dotGanNhatCach !== undefined) out.dot_gan_nhat_cach = record.dotGanNhatCach;
    if (record.tienSuPhanVeGhiRo !== undefined) out.tien_su_phan_ve_ghi_ro = record.tienSuPhanVeGhiRo;
    if (record.tienSuDiUngGhiRo !== undefined) out.tien_su_di_ung_ghi_ro = record.tienSuDiUngGhiRo;
    if (record.daDieuTriBenhDotNay !== undefined) out.da_dieu_tri_benh_dot_nay = record.daDieuTriBenhDotNay;
    if (record.tuoiLanDauBiBenh !== undefined) out.tuoi_lan_dau_bi_benh = record.tuoiLanDauBiBenh;
    if (record.soLanMayDayCapTruoc !== undefined) out.so_lan_may_day_cap_truoc = record.soLanMayDayCapTruoc;
    if (record.benhPhu !== undefined) out.benh_phu = record.benhPhu;
    return out;
  }

  const out: Record<string, unknown> = {
    record_id: Number(record.recordId),
    loai_benh_an: 'MAN',
  };
  if (record.chanDoanChinh !== undefined) out.chan_doan_chinh = record.chanDoanChinh;
  if (record.phanNhomCsu !== undefined) out.phan_nhom_csu = record.phanNhomCsu;
  if (record.chungDaVeNoi !== undefined) out.chung_da_ve_noi = record.chungDaVeNoi;
  if (record.mayDayCholinergic !== undefined) out.may_day_cholinergic = record.mayDayCholinergic;
  if (record.mayDayDoLanh !== undefined) out.may_day_do_lanh = record.mayDayDoLanh;
  if (record.mayDayDoNong !== undefined) out.may_day_do_nong = record.mayDayDoNong;
  if (record.mayDayAdrenergic !== undefined) out.may_day_adrenergic = record.mayDayAdrenergic;
  if (record.mayDayDoNuoc !== undefined) out.may_day_do_nuoc = record.mayDayDoNuoc;
  if (record.mayDayDoAnhSang !== undefined) out.may_day_do_anh_sang = record.mayDayDoAnhSang;
  if (record.mayDayCamUngKhac !== undefined) out.may_day_cam_ung_khac = record.mayDayCamUngKhac;
  if (record.mayDayCamUngKhac && record.mayDayCamUngKhacGhiRo !== undefined) {
    out.may_day_cam_ung_khac_ghi_ro = record.mayDayCamUngKhacGhiRo;
  }
  if (record.bieuHienQuaTrinhBenh !== undefined) out.bieu_hien_qua_trinh_benh = record.bieuHienQuaTrinhBenh;
  return out;
}

export function formatDiagnosisSummary(
  raw?: Record<string, unknown>,
  recordType?: DiagnosisRecordType,
): string[] {
  if (!raw || typeof raw !== 'object') return [];
  const type = raw.loai_benh_an === 'CAP' || raw.loai_benh_an === 'MAN'
    ? raw.loai_benh_an
    : recordType;
  const lines: string[] = [];

  if (type === 'CAP') {
    const flags: string[] = [];
    if (raw.cd_soc_phan_ve === true) flags.push('Sốc phản vệ');
    if (raw.cd_phan_ve === true) flags.push('Phản vệ');
    if (raw.cd_may_day_cap_nang === true) flags.push('Mày đay cấp nặng');
    if (raw.cd_may_day_cap_thong_thuong === true) flags.push('Mày đay cấp thông thường');
    if (flags.length > 0) lines.push(`Chẩn đoán cấp: ${flags.join(', ')}`);
    if (typeof raw.nhap_vien === 'boolean') {
      lines.push(`Nhập viện: ${raw.nhap_vien ? 'Có' : 'Không'}`);
    }
    if (typeof raw.benh_phu === 'string' && raw.benh_phu.trim()) {
      lines.push(`Bệnh phụ: ${raw.benh_phu.trim()}`);
    }
    return lines;
  }

  if (typeof raw.chan_doan_chinh === 'string' && raw.chan_doan_chinh.trim()) {
    const label = isPrimaryDiagnosis(raw.chan_doan_chinh)
      ? primaryDiagnosisLabels[raw.chan_doan_chinh]
      : raw.chan_doan_chinh;
    lines.push(`Chẩn đoán chính: ${label}`);
  }
  if (typeof raw.phan_nhom_csu === 'string' && raw.phan_nhom_csu.trim()) {
    const label = isCsuSubtype(raw.phan_nhom_csu)
      ? csuSubtypeLabels[raw.phan_nhom_csu]
      : raw.phan_nhom_csu;
    lines.push(`Phân nhóm CSU: ${label}`);
  }
  const cindu: string[] = [];
  if (raw.chung_da_ve_noi === true) cindu.push('Chứng da vẽ nổi');
  if (raw.may_day_cholinergic === true) cindu.push('Mày đay cholinergic');
  if (raw.may_day_do_lanh === true) cindu.push('Mày đay do lạnh');
  if (raw.may_day_do_nong === true) cindu.push('Mày đay do nóng');
  if (raw.may_day_adrenergic === true) cindu.push('Mày đay adrenergic');
  if (raw.may_day_do_nuoc === true) cindu.push('Mày đay do nước');
  if (raw.may_day_do_anh_sang === true) cindu.push('Mày đay do ánh sáng');
  if (raw.may_day_cam_ung_khac === true) {
    const extra = typeof raw.may_day_cam_ung_khac_ghi_ro === 'string' && raw.may_day_cam_ung_khac_ghi_ro.trim()
      ? ` (${raw.may_day_cam_ung_khac_ghi_ro.trim()})`
      : '';
    cindu.push(`Cảm ứng khác${extra}`);
  }
  if (cindu.length > 0) lines.push(`Phân nhóm CIndU: ${cindu.join(', ')}`);
  if (typeof raw.bieu_hien_qua_trinh_benh === 'string' && raw.bieu_hien_qua_trinh_benh.trim()) {
    const label = isDiseaseCourse(raw.bieu_hien_qua_trinh_benh)
      ? diseaseCourseLabels[raw.bieu_hien_qua_trinh_benh]
      : raw.bieu_hien_qua_trinh_benh;
    lines.push(`Biểu hiện: ${label}`);
  }
  return lines;
}
