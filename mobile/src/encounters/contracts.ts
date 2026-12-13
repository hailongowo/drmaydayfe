import type { Reply } from '../auth/contracts.ts';
import type { SessionAccess } from '../auth/session.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export const recordTypes = ['CAP', 'MAN'] as const;
export type RecordType = typeof recordTypes[number];

export const examTypes = ['Kham lan dau', 'Tai kham'] as const;
export type ExamType = typeof examTypes[number];
export const examTypeLabels: ReadonlyMap<string, string> = new Map<ExamType, string>([
  ['Kham lan dau', 'Khám lần đầu'],
  ['Tai kham', 'Tái khám'],
]);

export const doctorTabs = ['A', 'B', 'C', 'D'] as const;
export type DoctorTab = typeof doctorTabs[number];

export type EncountersSourceMode = 'mock' | 'remote';

export const freshness = 5 * 60 * 1000;
export const retention = 24 * 60 * 60 * 1000;

export function encountersEnabled(authSource: 'mock' | 'remote', flag?: string): boolean {
  return authSource === 'remote' || (authSource === 'mock' && flag === '1');
}

export const canViewEncounters = (role: string) =>
  role === 'bac_si' || role === 'admin' || role === 'benh_nhan';
export const canManageEncounters = (role: string) =>
  role === 'bac_si' || role === 'admin';

export const isRecordType = (value: unknown): value is RecordType =>
  recordTypes.some((item) => item === value);
export const isExamType = (value: unknown): value is ExamType =>
  examTypes.some((item) => item === value);

export type ExamActor = {
  maBacSi: string;
  hoTen: string;
};

export type ExamRoom = {
  maPhongKham: string;
  tenPhongKham: string;
};

export type ExamListItem = {
  examId: string;
  recordId: string;
  lanKhamThu: number;
  ngayKham: string;
  loaiPhienKham?: ExamType;
  bacSi: ExamActor;
  phongKham?: ExamRoom;
  luuHuyetThanh: boolean;
  sot: boolean;
  sotNhietDoC?: number;
  ngayHenTaiKham?: string;
  tomTatBuoiKham?: string;
};

export type ExamDetail = {
  examId: string;
  recordId: string;
  loaiBenhAn: RecordType;
  lanKhamThu: number;
  ngayKham: string;
  loaiPhienKham?: ExamType;
  bacSi: ExamActor;
  phongKham?: ExamRoom;
  luuHuyetThanh: boolean;
  sot: boolean;
  sotNhietDoC?: number;
  ngayHenTaiKham?: string;
  tomTatBuoiKham?: string;
  huongXuTriLanSau?: string;
  danDo?: string;
  chiTietLamSang?: Record<string, unknown>;
};

export type CreateExamInput = {
  recordId: string;
  maPhongKham?: string;
  ngayKham?: string;
  lanKhamThu?: string;
  loaiPhienKham?: string;
  luuHuyetThanh?: boolean;
  sot?: boolean;
  sotNhietDoC?: string;
  ngayHenTaiKham?: string;
  tomTatBuoiKham?: string;
  huongXuTriLanSau?: string;
  danDo?: string;
};

export type UpdateExamInput = Omit<CreateExamInput, 'recordId' | 'lanKhamThu'>;

export type CreateExamWireBody = {
  record_id: string;
  ma_phong_kham?: string;
  ngay_kham?: string;
  lan_kham_thu?: number;
  loai_phien_kham?: ExamType;
  luu_huyet_thanh?: boolean;
  sot?: boolean;
  sot_nhiet_do_c?: number;
  ngay_hen_tai_kham?: string;
  tom_tat_buoi_kham?: string;
  huong_xu_tri_lan_sau?: string;
  dan_do?: string;
};

export type UpdateExamWireBody = Omit<CreateExamWireBody, 'record_id' | 'lan_kham_thu'>;

export type ExamDraft = {
  kind: 'exam';
  recordId: string;
  examId?: string;
  maPhongKham: string;
  ngayKham: string;
  lanKhamThu: string;
  loaiPhienKham?: ExamType;
  luuHuyetThanh: boolean;
  sot: boolean;
  sotNhietDoC: string;
  ngayHenTaiKham: string;
  tomTatBuoiKham: string;
  huongXuTriLanSau: string;
  danDo: string;
  savedAt: number;
};

export type LocalDraft = ExamDraft;

export type EncountersScope = {
  accountId: string;
  role: string;
  environment: string;
  source: EncountersSourceMode;
  authorize?: ProfileAccess['authorize'];
};

export type EncountersAccess = SessionAccess & Partial<Pick<ProfileAccess, 'authorize'>>;

export interface EncountersSource {
  createExam(scope: EncountersScope, body: CreateExamWireBody, signal: AbortSignal): Promise<Reply>;
  listExams(scope: EncountersScope, recordId: string, signal: AbortSignal): Promise<Reply>;
  getExamDetail(scope: EncountersScope, examId: string, signal: AbortSignal): Promise<Reply>;
  updateExam(scope: EncountersScope, examId: string, body: UpdateExamWireBody, signal: AbortSignal): Promise<Reply>;
}

export type EncounterIssue =
  | 'validation'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'server'
  | 'duplicate-sequence'
  | 'uncertain'
  | 'storage'
  | 'timeout';

export class EncounterError extends Error {
  readonly issue: EncounterIssue;
  readonly code?: string;

  constructor(issue: EncounterIssue, code?: string) {
    super(issue);
    this.issue = issue;
    this.code = code;
  }
}

export function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export function normalizeId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value.trim()) > 0) return value.trim();
  throw new EncounterError('data');
}

export function todayIsoDate(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function sanitizeListItemForRole(item: ExamListItem, role: string): ExamListItem {
  if (canManageEncounters(role)) return { ...item };
  const { tomTatBuoiKham: _omitted, ...patientView } = item;
  return patientView;
}

export function sanitizeExamDetailForRole(detail: ExamDetail, role: string): ExamDetail {
  if (canManageEncounters(role)) return { ...detail };
  const {
    tomTatBuoiKham: _omittedSummary,
    huongXuTriLanSau: _omittedPlan,
    ...patientView
  } = detail;
  return patientView;
}

function buildSharedExamFields(
  input: UpdateExamInput,
  fallbackNgayKham: string,
): UpdateExamWireBody {
  const body: UpdateExamWireBody = {};
  if (input.maPhongKham?.trim()) {
    const clinicId = input.maPhongKham.trim();
    if (!/^\d+$/.test(clinicId) || !Number.isSafeInteger(Number(clinicId)) || Number(clinicId) <= 0) {
      throw new EncounterError('validation');
    }
    body.ma_phong_kham = clinicId;
  }

  let effectiveNgayKham = fallbackNgayKham;
  if (input.ngayKham?.trim()) {
    const date = input.ngayKham.trim();
    if (!validIsoDate(date)) throw new EncounterError('validation');
    body.ngay_kham = date;
    effectiveNgayKham = date;
  }

  if (input.loaiPhienKham?.trim()) {
    const type = input.loaiPhienKham.trim();
    if (!isExamType(type)) throw new EncounterError('validation');
    body.loai_phien_kham = type;
  }

  if (typeof input.luuHuyetThanh === 'boolean') {
    body.luu_huyet_thanh = input.luuHuyetThanh;
  }

  if (typeof input.sot === 'boolean') {
    body.sot = input.sot;
    if (input.sot) {
      const rawTemp = input.sotNhietDoC?.trim() ?? '';
      if (!rawTemp) throw new EncounterError('validation');
      const temp = Number(rawTemp);
      if (!Number.isFinite(temp) || temp <= 0) throw new EncounterError('validation');
      body.sot_nhiet_do_c = temp;
    }
    // When sot === false, omit sot_nhiet_do_c from request body per F08 acceptance criteria.
  }

  if (input.ngayHenTaiKham?.trim()) {
    const followUp = input.ngayHenTaiKham.trim();
    if (!validIsoDate(followUp) || followUp < effectiveNgayKham) {
      throw new EncounterError('validation');
    }
    body.ngay_hen_tai_kham = followUp;
  }

  if (input.tomTatBuoiKham !== undefined && input.tomTatBuoiKham.trim() !== '') {
    body.tom_tat_buoi_kham = input.tomTatBuoiKham.trim();
  }
  if (input.huongXuTriLanSau !== undefined && input.huongXuTriLanSau.trim() !== '') {
    body.huong_xu_tri_lan_sau = input.huongXuTriLanSau.trim();
  }
  if (input.danDo !== undefined && input.danDo.trim() !== '') {
    body.dan_do = input.danDo.trim();
  }

  return body;
}

export function buildCreateExamBody(input: CreateExamInput, nowMs = Date.now()): CreateExamWireBody {
  const recordId = input.recordId.trim();
  if (!/^\d+$/.test(recordId) || Number(recordId) <= 0) throw new EncounterError('validation');

  const fallbackNgayKham = todayIsoDate(nowMs);
  const shared = buildSharedExamFields(input, fallbackNgayKham);

  let lan_kham_thu: number | undefined;
  if (input.lanKhamThu !== undefined && input.lanKhamThu.trim() !== '') {
    const parsed = Number(input.lanKhamThu.trim());
    if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new EncounterError('validation');
    lan_kham_thu = parsed;
  }

  return {
    record_id: recordId,
    ...(lan_kham_thu !== undefined ? { lan_kham_thu } : {}),
    ...shared,
  };
}

export function buildUpdateExamBody(input: UpdateExamInput, currentNgayKham: string): UpdateExamWireBody {
  const body = buildSharedExamFields(input, currentNgayKham);
  if (Object.keys(body).length === 0) throw new EncounterError('validation');
  return body;
}
