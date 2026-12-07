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

export const adherenceOptions = [
  'Dung deu',
  'Khong deu',
  'Tu dung thuoc',
  'Khong duoc ke don',
] as const;
export type AdherenceOption = typeof adherenceOptions[number];

export const nonAdherenceReasons = [
  'Quen uong',
  'Thay do nen tu dung',
  'Tac dung phu',
  'Khong do',
  'Khong mua duoc thuoc',
  'Ly do khac',
] as const;

export const responseOptions = [
  'Het han trieu chung',
  'Do nhieu',
  'Do mot phan',
  'Khong do',
  'Nang hon truoc',
] as const;
export type ResponseOption = typeof responseOptions[number];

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
export const canSubmitPatientFollowUp = (role: string) =>
  role === 'benh_nhan';

export const isRecordType = (value: unknown): value is RecordType =>
  recordTypes.some((item) => item === value);
export const isExamType = (value: unknown): value is ExamType =>
  examTypes.some((item) => item === value);
export const isAdherenceOption = (value: unknown): value is AdherenceOption =>
  adherenceOptions.some((item) => item === value);
export const isResponseOption = (value: unknown): value is ResponseOption =>
  responseOptions.some((item) => item === value);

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

export type PatientFollowUp = {
  examId: string;
  tuanThu: AdherenceOption;
  lyDo: string[];
  tacDungPhu: string | null;
  dapUng: ResponseOption;
  cauHoi: string;
  attachmentIds: string[];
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

export type PatientFollowUpInput = {
  tuanThu: string;
  lyDo: string[];
  hasTacDungPhu: boolean;
  tacDungPhu: string;
  dapUng: string;
  cauHoi: string;
  attachmentIds: string[];
};

export type PatientFollowUpWireBody = {
  tuan_thu: AdherenceOption;
  ly_do: string[];
  tac_dung_phu: string | null;
  dap_ung: ResponseOption;
  cau_hoi: string;
  attachment_ids: string[];
};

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

export type FollowUpDraft = {
  kind: 'follow-up';
  examId: string;
  tuanThu: string;
  lyDo: string[];
  hasTacDungPhu: boolean;
  tacDungPhu: string;
  dapUng: string;
  cauHoi: string;
  attachmentIds: string[];
  savedAt: number;
};

export type LocalDraft = ExamDraft | FollowUpDraft;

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
  getPatientFollowUp(scope: EncountersScope, examId: string, signal: AbortSignal): Promise<Reply>;
  upsertPatientFollowUp(scope: EncountersScope, examId: string, body: PatientFollowUpWireBody, signal: AbortSignal): Promise<Reply>;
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
  if (input.maPhongKham?.trim()) body.ma_phong_kham = input.maPhongKham.trim();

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

export function buildPatientFollowUpBody(input: PatientFollowUpInput): PatientFollowUpWireBody {
  const tuanThu = input.tuanThu.trim();
  if (!isAdherenceOption(tuanThu)) throw new EncounterError('validation');
  const dapUng = input.dapUng.trim();
  if (!isResponseOption(dapUng)) throw new EncounterError('validation');

  const needsReason = tuanThu === 'Khong deu' || tuanThu === 'Tu dung thuoc';
  const lyDo = needsReason
    ? [...new Set(input.lyDo.map((item) => item.trim()).filter(Boolean))]
    : [];
  if (needsReason && lyDo.length === 0) throw new EncounterError('validation');

  let tacDungPhu: string | null = null;
  if (input.hasTacDungPhu) {
    const detail = input.tacDungPhu.trim();
    if (!detail) throw new EncounterError('validation');
    tacDungPhu = detail;
  }

  const attachmentIds = [...new Set(input.attachmentIds.map((id) => id.trim()).filter(Boolean))];
  return {
    tuan_thu: tuanThu,
    ly_do: lyDo,
    tac_dung_phu: tacDungPhu,
    dap_ung: dapUng,
    cau_hoi: input.cauHoi.trim(),
    attachment_ids: attachmentIds,
  };
}
