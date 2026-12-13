import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export const freshness = 5 * 60_000;
export const retention = 24 * 60 * 60_000;
export const validationMessage = 'Kiểm tra điểm và ngày đã ghi.';
export const enabled = (auth: string, records: string, flag?: string) =>
  auth === 'remote' && records === 'remote' || auth === 'mock' && records === 'mock' && flag === '1';
export const canOpen = (role: string) => role === 'benh_nhan' || role === 'bac_si';

export const statuses = ['DANG_THEO_DOI', 'HOAN_THANH', 'HUY'] as const;
export type Status = typeof statuses[number];
export type Eligibility = {
  eligible: boolean; recordId: string | null; cycleId: string | null; day: number | null;
  scored: boolean; scoreId: string | null;
};
export type Cycle = { id: string; patientId: string; start: string; end: string; status: Status; validDays?: number; createdAt?: string; updatedAt?: string };
export type Uas = {
  id: string; recordId: string | null; cycleId: string; date: string; day: number;
  hss: number; iss: number; total: number; status: string; medicine: string | null; createdAt?: string;
};
export type Aas = {
  id: string; patientId: string; recordId: string | null; date: string; episode: boolean;
  time: string | null; parts: (number | null)[]; total: number; updatedAt: string;
};
export type Detail = Cycle & { logs: Uas[] };
export type ScoreInput = { scoreId?: string; recordId: string; date: string; hss: number; iss: number; medicine?: string };
export type Draft = { scoreId?: string; recordId: string; cycleId: string; date: string; hss?: number; iss?: number };
export const aasKeys = ['muc_kho_chiu', 'han_che_hoat_dong', 'anh_huong_ngoai_hinh', 'do_nang_tong_the'] as const;
export type AasBody = Partial<Record<typeof aasKeys[number], number>> & { co_dot_sung_phu?: boolean; thoi_diem_xuat_hien?: string };
export type Query = { from_date?: string; to_date?: string; cycle_id?: string };
export type Operation =
  | { kind: 'eligibility' }
  | { kind: 'score'; scoreId?: string; body: { record_id: string; date?: string; hss_score: number; iss_score: number; trang_thai_dung_thuoc?: string } }
  | { kind: 'history'; patientId: string; query: Query }
  | { kind: 'start'; patientId: string; body: { ngay_bat_dau: string } }
  | { kind: 'cycles'; patientId: string }
  | { kind: 'detail'; id: string }
  | { kind: 'status'; id: string; body: { trang_thai_chu_ky: Status } }
  | { kind: 'aasCreate'; body: AasBody & { co_dot_sung_phu: boolean; record_id?: string; date?: string } }
  | { kind: 'aasUpdate'; id: string; body: AasBody }
  | { kind: 'aasFixture'; patientId: string };

export interface DataSource {
  request(access: ProfileAccess, operation: Operation, signal: AbortSignal, recordId?: string): Promise<Reply>;
}
export type RecordProof = { recordId: string; patientId: string; trangThai: string };
export type Grant = { activeRecordId?: string | null; personId?: string; records: RecordProof[] };
export type Verify = (access: ProfileAccess, signal: AbortSignal, recordId?: string) => Promise<Grant>;
export type Issue = 'validation' | 'expired' | 'forbidden' | 'missing' | 'data' | 'offline' | 'server' | 'unsupported' | 'scope' | 'conflict';
export class DailyError extends Error {
  readonly issue: Issue;
  readonly code?: string;
  constructor(issue: Issue, code?: string) {
    super(issue);
    this.issue = issue;
    this.code = code;
  }
}

export function localDate(ms: number): string {
  const date = new Date(ms);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n, index) =>
    String(n).padStart(index === 0 ? 4 : 2, '0')).join('-');
}
export function calendar(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function plusDays(value: string, days: number) {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export const dayNumber = (date: string, start: string) =>
  (Date.parse(date) - Date.parse(start)) / 86_400_000 + 1;
export const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

export function timeline(detail: Detail) {
  const byDate = new Map(detail.logs.map((log) => [log.date, log]));
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = plusDays(detail.start, index);
    const log = byDate.get(date);
    return { date, log, valid: log?.status === 'HOP_LE' };
  });
  const validDays = days.filter((day) => day.valid).length;
  return { days, validDays, total: validDays === 7 ? days.reduce((sum, day) => sum + day.log!.total, 0) : null };
}

export function eligibleRecord(grant: Grant) {
  const records = grant.records.filter((record) =>
    record.patientId === grant.personId && record.trangThai === 'in_progress');
  return records.length === 1 ? records[0] : undefined;
}

export function draftIssue(draft: Draft, eligibility: Eligibility | undefined, detail: Detail | undefined, today: string) {
  return !eligibility?.eligible || !detail || detail.status !== 'DANG_THEO_DOI' ||
    draft.recordId !== eligibility.recordId || draft.cycleId !== detail.id ||
    !calendar(draft.date) || draft.date > today || draft.date < detail.start || draft.date > detail.end ||
    !integer(draft.hss, 0, 3) || !integer(draft.iss, 0, 3) ? validationMessage : undefined;
}
