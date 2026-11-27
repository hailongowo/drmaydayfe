import type { Reply } from '../auth/contracts.ts';

export const recordTypes = ['CAP', 'MAN'] as const;
export type RecordType = typeof recordTypes[number];

export const recordStatuses = ['draft', 'pending', 'in_progress', 'completed', 'cancelled'] as const;
export type RecordStatus = typeof recordStatuses[number];

export const familyHistoryValues = ['Co', 'Khong', 'Khong ro'] as const;
export type FamilyHistory = typeof familyHistoryValues[number];

export const treatmentOutcomes = ['Khoi benh', 'Do', 'Khong do', 'Nang hon', 'Chet', 'Bien chung'] as const;
export type TreatmentOutcome = typeof treatmentOutcomes[number];

export type MedicalRecordsSourceMode = 'mock' | 'remote';
export type MedicalRecordsConfigMode = MedicalRecordsSourceMode | 'off';

export type MedicalRecord = {
  recordId: string;
  patientId: string;
  loaiBenhAn: RecordType;
  trangThai: RecordStatus;
  hoTen?: string;
  chanDoanTuyenTruoc?: string;
  chanDoanBanDauPhongKham?: string;
  thoiGianKhoiPhatTuan?: number;
  thoiDiemKhamLanDau?: string;
  ngayBatDauDieuTriNgoaiTru?: string;
  ngayKetThucDieuTriNgoaiTru?: string;
  ketQuaDieuTriBaoHiem?: TreatmentOutcome;
  tienSuGiaDinh?: FamilyHistory;
  tienSuGiaDinhGhiRo?: string;
  daDieuTriTruocKham?: boolean;
  assignedDoctorId?: string;
  completedAt?: string;
  instructions?: string;
};

export type MedicalRecordDetail = {
  record: MedicalRecord;
  diagnosis?: Record<string, unknown>;
  selfHistory?: Record<string, unknown>;
  allergyContext?: Record<string, unknown>;
  previousEpisodes?: Record<string, unknown>;
  infectionStatus?: Record<string, unknown>;
};

export type ExamHistoryItem = {
  recordId: string;
  loaiBenhAn: RecordType;
  examId: string;
  lanKhamThu: number;
  ngayKham?: string;
  maBacSi?: string;
  loaiPhienKham?: string;
  ngayHenTaiKham?: string;
};

export type RecordPage = {
  rows: MedicalRecord[];
  page: number;
  totalElements: number;
  totalPages: number;
};

export type RecordQuery = {
  patientId?: string;
  loaiBenhAn?: RecordType;
  trangThai?: RecordStatus;
  page: number;
  size: number;
};

export type CreateRecordInput = {
  patientId: string;
  loaiBenhAn: string;
  trangThai?: string;
  chanDoanTuyenTruoc?: string;
  chanDoanBanDauPhongKham?: string;
  thoiGianKhoiPhatTuan?: string;
  thoiDiemKhamLanDau?: string;
  ngayBatDauDieuTriNgoaiTru?: string;
  ngayKetThucDieuTriNgoaiTru?: string;
  ketQuaDieuTriBaoHiem?: string;
  tienSuGiaDinh?: string;
  tienSuGiaDinhGhiRo?: string;
  daDieuTriTruocKham?: boolean;
};

export type UpdateRecordInput = Omit<CreateRecordInput, 'patientId' | 'loaiBenhAn'>;

export type CreateRecordWireBody = {
  patient_id: number;
  loai_benh_an: RecordType;
  trang_thai?: RecordStatus;
  chan_doan_tuyen_truoc?: string;
  chan_doan_ban_dau_phong_kham?: string;
  thoi_gian_khoi_phat_tuan?: number;
  thoi_diem_kham_lan_dau?: string;
  ngay_bat_dau_dieu_tri_ngoai_tru?: string;
  ngay_ket_thuc_dieu_tri_ngoai_tru?: string;
  ket_qua_dieu_tri_bao_hiem?: TreatmentOutcome;
  tien_su_gia_dinh?: FamilyHistory;
  tien_su_gia_dinh_ghi_ro?: string;
  da_dieu_tri_truoc_kham?: boolean;
};

export type UpdateRecordWireBody = Omit<CreateRecordWireBody, 'patient_id' | 'loai_benh_an'>;

export type ClassifyOption = { id: number; optionText: string; optionValue: string };
export type ClassifyQuestion = { questionId: string; questionText: string; typeQuestion: string; options: ClassifyOption[] };
export type ClassifyAnswer = { question_id: string; option_value: string };
export type ClassifyResult = { templateId: string; templateName: string };
export type RecordSummary = { medicalRecordId: string; status: string; patientName: string; createdAt: string };
export type AcceptResult = { recordId: string; assignedDoctorId: string; trangThai: RecordStatus };
export type CompletionResult = { recordId: string; trangThai: RecordStatus; completedAt: string; instructions: string };

export type MedicalRecordsScope = {
  accountId: string;
  role: string;
  environment: string;
  source: MedicalRecordsSourceMode;
  personId?: string;
};

export type MedicalRecordsAccess = {
  owner: { accountId: string; role: string };
  now(): number | undefined;
  invalidate(issue: 'expired' | 'storage' | 'clock'): void;
  authorize(send: (token: string) => Promise<Reply>, signal: AbortSignal): Promise<Reply>;
};

export interface MedicalRecordsSource {
  list(access: MedicalRecordsAccess, scope: MedicalRecordsScope, query: RecordQuery, signal: AbortSignal): Promise<Reply>;
  getDetail(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<Reply>;
  create(access: MedicalRecordsAccess, scope: MedicalRecordsScope, body: CreateRecordWireBody, signal: AbortSignal): Promise<Reply>;
  update(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, body: UpdateRecordWireBody, signal: AbortSignal): Promise<Reply>;
  remove(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<Reply>;
  history(access: MedicalRecordsAccess, scope: MedicalRecordsScope, patientId: string, signal: AbortSignal): Promise<Reply>;
  classifyQuestions(access: MedicalRecordsAccess, scope: MedicalRecordsScope, signal: AbortSignal): Promise<Reply>;
  classify(access: MedicalRecordsAccess, scope: MedicalRecordsScope, answers: ClassifyAnswer[], signal: AbortSignal): Promise<Reply>;
  summary(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<Reply>;
  accept(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<Reply>;
  complete(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, instructions: string, signal: AbortSignal): Promise<Reply>;
}

export const firstRecordQuery: RecordQuery = { page: 1, size: 20 };
export const freshness = 5 * 60 * 1000;
export const retention = 24 * 60 * 60 * 1000;

export function resolveMedicalRecordsSource(
  authSource: MedicalRecordsSourceMode,
  override?: string,
): MedicalRecordsConfigMode {
  if (override === 'off' || override === 'mock' || override === 'remote') return override;
  return authSource;
}

export const canViewMedicalRecords = (role: string) =>
  role === 'bac_si' || role === 'admin' || role === 'benh_nhan';
export const canListRecords = (role: string) => role === 'bac_si' || role === 'admin';
export const canCreateOrEditRecord = (role: string) => role === 'bac_si' || role === 'admin';
export const canDeleteRecord = (role: string) => role === 'admin';
export const canAcceptRecord = (role: string, source: MedicalRecordsSourceMode) =>
  source === 'mock' && role === 'bac_si';
export const canCompleteRecord = (role: string, source: MedicalRecordsSourceMode) =>
  source === 'mock' && (role === 'bac_si' || role === 'admin');
export const canClassifyRecord = (role: string, source: MedicalRecordsSourceMode) =>
  source === 'mock' && canViewMedicalRecords(role);

export const isRecordType = (value: unknown): value is RecordType =>
  recordTypes.some((item) => item === value);
export const isRecordStatus = (value: unknown): value is RecordStatus =>
  recordStatuses.some((item) => item === value);
export const isFamilyHistory = (value: unknown): value is FamilyHistory =>
  familyHistoryValues.some((item) => item === value);
export const isTreatmentOutcome = (value: unknown): value is TreatmentOutcome =>
  treatmentOutcomes.some((item) => item === value);

export function parseSafeIntId(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) throw new MedicalRecordError('validation');
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new MedicalRecordError('validation');
  return parsed;
}

export function normalizeId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value.trim()) > 0) return value.trim();
  throw new MedicalRecordError('data');
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

function validIsoDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export function normalizeRecordQuery(query: RecordQuery): RecordQuery {
  if (!Number.isSafeInteger(query.page) || query.page < 1 ||
      !Number.isSafeInteger(query.size) || query.size < 1) {
    throw new MedicalRecordError('validation');
  }
  const patientId = query.patientId?.trim();
  if (patientId) parseSafeIntId(patientId);
  if (query.loaiBenhAn !== undefined && !isRecordType(query.loaiBenhAn)) {
    throw new MedicalRecordError('validation');
  }
  if (query.trangThai !== undefined && !isRecordStatus(query.trangThai)) {
    throw new MedicalRecordError('validation');
  }
  return {
    ...(patientId && { patientId }),
    ...(query.loaiBenhAn && { loaiBenhAn: query.loaiBenhAn }),
    ...(query.trangThai && { trangThai: query.trangThai }),
    page: query.page,
    size: query.size,
  };
}

function buildOptionalFields(input: UpdateRecordInput): UpdateRecordWireBody {
  const body: UpdateRecordWireBody = {};
  if (input.trangThai !== undefined && input.trangThai.trim() !== '') {
    const status = input.trangThai.trim();
    if (!isRecordStatus(status)) throw new MedicalRecordError('validation');
    body.trang_thai = status;
  }
  if (input.chanDoanTuyenTruoc?.trim()) body.chan_doan_tuyen_truoc = input.chanDoanTuyenTruoc.trim();
  if (input.chanDoanBanDauPhongKham?.trim()) body.chan_doan_ban_dau_phong_kham = input.chanDoanBanDauPhongKham.trim();
  if (input.thoiGianKhoiPhatTuan !== undefined && input.thoiGianKhoiPhatTuan.trim() !== '') {
    const weeks = Number(input.thoiGianKhoiPhatTuan.trim());
    if (!Number.isFinite(weeks) || weeks < 0) throw new MedicalRecordError('validation');
    body.thoi_gian_khoi_phat_tuan = weeks;
  }
  if (input.thoiDiemKhamLanDau?.trim()) {
    const dt = input.thoiDiemKhamLanDau.trim();
    if (!validIsoDateTime(dt)) throw new MedicalRecordError('validation');
    body.thoi_diem_kham_lan_dau = dt;
  }
  if (input.ngayBatDauDieuTriNgoaiTru?.trim()) {
    const date = input.ngayBatDauDieuTriNgoaiTru.trim();
    if (!validIsoDate(date)) throw new MedicalRecordError('validation');
    body.ngay_bat_dau_dieu_tri_ngoai_tru = date;
  }
  if (input.ngayKetThucDieuTriNgoaiTru?.trim()) {
    const date = input.ngayKetThucDieuTriNgoaiTru.trim();
    if (!validIsoDate(date)) throw new MedicalRecordError('validation');
    body.ngay_ket_thuc_dieu_tri_ngoai_tru = date;
  }
  if (input.ketQuaDieuTriBaoHiem !== undefined && input.ketQuaDieuTriBaoHiem.trim() !== '') {
    const outcome = input.ketQuaDieuTriBaoHiem.trim();
    if (!isTreatmentOutcome(outcome)) throw new MedicalRecordError('validation');
    body.ket_qua_dieu_tri_bao_hiem = outcome;
  }
  const family = input.tienSuGiaDinh?.trim();
  const familyDetail = input.tienSuGiaDinhGhiRo?.trim();
  if (family) {
    if (!isFamilyHistory(family)) throw new MedicalRecordError('validation');
    if (family === 'Co' && !familyDetail) throw new MedicalRecordError('validation');
    if (family !== 'Co' && familyDetail) throw new MedicalRecordError('validation');
    body.tien_su_gia_dinh = family;
    if (familyDetail) body.tien_su_gia_dinh_ghi_ro = familyDetail;
  } else if (familyDetail) {
    throw new MedicalRecordError('validation');
  }
  if (typeof input.daDieuTriTruocKham === 'boolean') {
    body.da_dieu_tri_truoc_kham = input.daDieuTriTruocKham;
  }
  return body;
}

export function buildCreateRecordBody(input: CreateRecordInput): CreateRecordWireBody {
  const patient_id = parseSafeIntId(input.patientId);
  const type = input.loaiBenhAn.trim();
  if (!isRecordType(type)) throw new MedicalRecordError('validation');
  return { patient_id, loai_benh_an: type, ...buildOptionalFields(input) };
}

export function buildUpdateRecordBody(input: UpdateRecordInput): UpdateRecordWireBody {
  const body = buildOptionalFields(input);
  if (Object.keys(body).length === 0) throw new MedicalRecordError('validation');
  return body;
}

export type MedicalRecordIssue =
  | 'validation'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'server'
  | 'active-conflict'
  | 'child-conflict'
  | 'accept-conflict'
  | 'already-completed'
  | 'uncertain'
  | 'unsupported'
  | 'storage'
  | 'timeout';

export class MedicalRecordError extends Error {
  readonly issue: MedicalRecordIssue;
  readonly code?: string;

  constructor(issue: MedicalRecordIssue, code?: string) {
    super(issue);
    this.issue = issue;
    this.code = code;
  }
}
