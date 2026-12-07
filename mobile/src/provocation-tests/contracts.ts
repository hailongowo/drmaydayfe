import { isObject } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { Reply } from '../auth/contracts.ts';

export const enabled = (source: string, flag?: string) => source === 'remote' || source === 'mock' && flag === '1';
export const canReadCatalog = (role: string) => role === 'admin' || role === 'bac_si';
export const validationMessage = 'Kiểm tra điểm hoặc thời gian ngừng thuốc.';
export const resultFreshness = 5 * 60_000;
export const resultRetention = 24 * 60 * 60_000;
export const catalogFreshness = resultRetention;
export const catalogRetention = 7 * resultRetention;

export type Target = { examId: string; recordId: string };
export type Scope = { accountId: string; role: string; authorize?: ProfileAccess['authorize'] };
export type TypeWrite = { ten_nghiem_phap: string; phuong_phap_thuc_hien: string; thoi_gian_chuan: number };
export type TypeDto = Omit<TypeWrite, 'thoi_gian_chuan'> & { ma_nghiem_phap: number; thoi_gian_chuan: number | null };
export type Unit = 'diem' | 'phut' | 'degC' | 'kg' | 'nm';
export type Result = {
  resultId?: string;
  loai_nghiem_phap: number;
  ket_qua: 'Duong tinh' | 'Am tinh';
  diem_ngua_nrs: number;
  diem_dau_nrs: number;
  diem_bong_rat_nrs: number;
  nguong_gia_tri_so?: number;
  nguong_gia_tri_chu?: string;
  don_vi_do?: Unit;
  can_nguyen_khac_ten?: string;
};
export type SessionWrite = {
  phien_kham_id: string;
  ngung_khang_histamine: boolean;
  ngung_corticoid: boolean;
  thoi_gian_ngung_histamine: number | null;
  thoi_gian_ngung_corticoid: number | null;
  results: Result[];
};
export type SessionDto = SessionWrite & { ma_phien_nghiem_phap: number };
export type Operation =
  | { kind: 'listTypes' }
  | { kind: 'getType' | 'deleteType'; id: string }
  | { kind: 'createType'; body: TypeWrite }
  | { kind: 'updateType'; id: string; body: TypeWrite }
  | { kind: 'listSessions'; target: Target }
  | { kind: 'getSession' | 'deleteSession'; target: Target; id: string }
  | { kind: 'createSession'; target: Target; body: SessionWrite }
  | { kind: 'updateSession'; target: Target; id: string; body: SessionWrite; previousResultIds?: string[] };
export type Mutation = Extract<Operation, { body: unknown }> |
  { kind: 'deleteType'; id: string } | { kind: 'deleteSession'; target: Target; id: string };
export interface DataSource { request(scope: Scope, op: Operation, signal: AbortSignal): Promise<Reply> }
export type Issue = 'unsupported' | 'validation' | 'data' | 'offline' | 'offline-after' | 'timeout'
  | 'expired' | 'forbidden' | 'missing' | 'conflict' | 'server' | 'storage';
export class ProvocationError extends Error {
  readonly issue: Issue;
  constructor(issue: Issue) {
    super(issue);
    this.issue = issue;
  }
}
export type VerifyExam = (scope: Scope, target: Target, signal: AbortSignal) => Promise<void>;

type Measure = { field: string; label: string; unit: Unit; kind: 'number' | 'text' };
export const unitLabels: Record<Unit, string> = { diem: 'điểm', phut: 'phút', degC: '°C', kg: 'kg', nm: 'nm' };
export const measures: Readonly<Partial<Record<number, Measure>>> = {
  1: { field: 'fric_score', label: 'Fric score', unit: 'diem', kind: 'number' },
  2: { field: 'thoi_gian_xuat_hien_ton_thuong', label: 'Thời gian xuất hiện', unit: 'phut', kind: 'number' },
  3: { field: 'nguong_nhiet_do_nong', label: 'Ngưỡng nhiệt độ', unit: 'degC', kind: 'number' },
  4: { field: 'vung_nhiet_do_duong_tinh', label: 'Vùng nhiệt độ dương tính', unit: 'degC', kind: 'number' },
  5: { field: 'nguong_thoi_gian', label: 'Ngưỡng thời gian', unit: 'phut', kind: 'number' },
  6: { field: 'nguong_ap_luc', label: 'Ngưỡng áp lực', unit: 'kg', kind: 'number' },
  7: { field: 'buoc_song_duong_tinh', label: 'Bước sóng dương tính', unit: 'nm', kind: 'text' },
  8: { field: 'thoi_gian_xuat_hien_nuoc', label: 'Thời gian xuất hiện', unit: 'phut', kind: 'number' },
};
export const otherType = 9;
export const sameTarget = (a: Target, b: Target) => a.examId === b.examId && a.recordId === b.recordId;
export const validId = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]*$/.test(value);
const positiveId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const invalid = (): never => { throw new ProvocationError('data'); };
function object(value: unknown): Record<string, unknown> {
  return isObject(value) && !Array.isArray(value) ? value : invalid();
}
function isDecimal(value: unknown, digits: number, scale: number, signed = false): value is number {
  return typeof value === 'number' && Number.isFinite(value) && (signed || value >= 0) &&
    Math.abs(value) < 10 ** (digits - scale) && value === Number(value.toFixed(scale));
}
function decimal(value: unknown, digits: number, scale: number, signed = false): number {
  return isDecimal(value, digits, scale, signed) ? value : invalid();
}
function nonblank(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim() : invalid();
}

export function readTypeWrite(raw: unknown): TypeWrite {
  const data = object(raw);
  const ten_nghiem_phap = nonblank(data.ten_nghiem_phap);
  if (ten_nghiem_phap.length > 150 || typeof data.phuong_phap_thuc_hien !== 'string' ||
      !Number.isSafeInteger(data.thoi_gian_chuan)) return invalid();
  return {
    ten_nghiem_phap, phuong_phap_thuc_hien: data.phuong_phap_thuc_hien.trim(),
    thoi_gian_chuan: decimal(data.thoi_gian_chuan, 10, 2),
  };
}
export function readType(raw: unknown): TypeDto {
  const data = object(raw);
  if (!positiveId(data.ma_nghiem_phap) || (data.phuong_phap_thuc_hien != null &&
      typeof data.phuong_phap_thuc_hien !== 'string')) return invalid();
  const name = nonblank(data.ten_nghiem_phap);
  if (name.length > 150) return invalid();
  return {
    ma_nghiem_phap: data.ma_nghiem_phap,
    ten_nghiem_phap: name,
    phuong_phap_thuc_hien: typeof data.phuong_phap_thuc_hien === 'string' ? data.phuong_phap_thuc_hien.trim() : '',
    thoi_gian_chuan: data.thoi_gian_chuan == null ? null : decimal(data.thoi_gian_chuan, 10, 2),
  };
}

function isNrs(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10;
}
function nrs(value: unknown): number {
  return isNrs(value) ? value : invalid();
}
function readResult(raw: unknown): Result {
  const data = object(raw);
  const { loai_nghiem_phap, ket_qua, nguong_gia_tri_so, nguong_gia_tri_chu, don_vi_do, can_nguyen_khac_ten } = data;
  if (!positiveId(loai_nghiem_phap) || (ket_qua !== 'Duong tinh' && ket_qua !== 'Am tinh')) return invalid();
  const output: Result = {
    loai_nghiem_phap, ket_qua, diem_ngua_nrs: nrs(data.diem_ngua_nrs),
    diem_dau_nrs: nrs(data.diem_dau_nrs), diem_bong_rat_nrs: nrs(data.diem_bong_rat_nrs),
  };
  if (validId(data.resultId)) output.resultId = data.resultId;
  const measure = measures[loai_nghiem_phap];
  if (nguong_gia_tri_so != null) {
    if (measure?.kind !== 'number' || don_vi_do !== measure.unit || nguong_gia_tri_chu != null) return invalid();
    output.nguong_gia_tri_so = decimal(nguong_gia_tri_so, 12, 4, measure.unit === 'degC');
    output.don_vi_do = measure.unit;
  } else if (nguong_gia_tri_chu != null) {
    if (measure?.kind !== 'text' || don_vi_do !== measure.unit) return invalid();
    output.nguong_gia_tri_chu = nonblank(nguong_gia_tri_chu);
    output.don_vi_do = measure.unit;
  } else if (don_vi_do != null) return invalid();
  if (loai_nghiem_phap === otherType) output.can_nguyen_khac_ten = nonblank(can_nguyen_khac_ten);
  else if (can_nguyen_khac_ten != null) return invalid();
  return output;
}
function days(flag: boolean, value: unknown): number | null {
  if (value == null) return null;
  return flag ? decimal(value, 8, 2) : invalid();
}
export function readSessionWrite(raw: unknown, examId: string): SessionWrite {
  const data = object(raw);
  const { phien_kham_id, ngung_khang_histamine, ngung_corticoid, results } = data;
  if (!validId(phien_kham_id) || phien_kham_id !== examId || typeof ngung_khang_histamine !== 'boolean' ||
      typeof ngung_corticoid !== 'boolean' || !Array.isArray(results)) return invalid();
  return {
    phien_kham_id, ngung_khang_histamine, ngung_corticoid,
    thoi_gian_ngung_histamine: days(ngung_khang_histamine, data.thoi_gian_ngung_histamine),
    thoi_gian_ngung_corticoid: days(ngung_corticoid, data.thoi_gian_ngung_corticoid),
    results: results.map(readResult),
  };
}
export function readSession(raw: unknown, examId: string): SessionDto {
  const data = object(raw);
  if (!positiveId(data.ma_phien_nghiem_phap)) return invalid();
  return { ma_phien_nghiem_phap: data.ma_phien_nghiem_phap, ...readSessionWrite(data, examId) };
}

export type RowInput = {
  resultId?: string;
  type: number; result: string; measure: string; other: string; itch: string; pain: string; burning: string;
};
export type Form = {
  histamine: boolean; histamineDays: string; corticoid: boolean; corticoidDays: string; rows: RowInput[];
};
export function newRow(type: number): RowInput {
  return { type, result: '', measure: '', other: '', itch: '', pain: '', burning: '' };
}
export function changeType(row: RowInput, type: number): RowInput {
  return row.type === type ? row : { ...newRow(type), ...(row.resultId ? { resultId: row.resultId } : {}) };
}
export function changeFlag(form: Form, field: 'histamine' | 'corticoid', flag: boolean): Form {
  return flag ? { ...form, [field]: true } : { ...form, [field]: false, [`${field}Days`]: '' };
}
export function formFrom(value?: SessionDto): Form {
  return {
    histamine: value?.ngung_khang_histamine ?? false,
    histamineDays: String(value?.thoi_gian_ngung_histamine ?? ''),
    corticoid: value?.ngung_corticoid ?? false,
    corticoidDays: String(value?.thoi_gian_ngung_corticoid ?? ''),
    rows: value?.results.map((row) => ({
      ...(row.resultId ? { resultId: row.resultId } : {}),
      type: row.loai_nghiem_phap, result: row.ket_qua,
      measure: String(row.nguong_gia_tri_so ?? row.nguong_gia_tri_chu ?? ''),
      other: row.can_nguyen_khac_ten ?? '',
      itch: String(row.diem_ngua_nrs), pain: String(row.diem_dau_nrs), burning: String(row.diem_bong_rat_nrs),
    })) ?? [],
  };
}
function numberField(value: string): number {
  const normalized = value.trim().replace(',', '.');
  return /^-?\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}
export const validNrsInput = (value: string) => isNrs(numberField(value));
export const validDaysInput = (value: string) => !value.trim() || isDecimal(numberField(value), 8, 2);
export function typeFromForm(name: string, method: string, duration: string): TypeWrite {
  return readTypeWrite({
    ten_nghiem_phap: name, phuong_phap_thuc_hien: method, thoi_gian_chuan: numberField(duration),
  });
}
export function sessionFromForm(form: Form, examId: string): SessionWrite {
  return readSessionWrite({
    phien_kham_id: examId, results: form.rows.map((row) => {
      const measure = measures[row.type];
      const threshold = row.measure.trim();
      return {
        resultId: row.resultId,
        loai_nghiem_phap: row.type, ket_qua: row.result,
        diem_ngua_nrs: numberField(row.itch), diem_dau_nrs: numberField(row.pain), diem_bong_rat_nrs: numberField(row.burning),
        ...(measure && threshold && {
          don_vi_do: measure.unit,
          [measure.kind === 'number' ? 'nguong_gia_tri_so' : 'nguong_gia_tri_chu']:
            measure.kind === 'number' ? numberField(threshold) : threshold,
        }),
        ...(row.type === otherType && { can_nguyen_khac_ten: row.other }),
      };
    }),
    ngung_khang_histamine: form.histamine, ngung_corticoid: form.corticoid,
    thoi_gian_ngung_histamine: form.histamine && form.histamineDays.trim() ? numberField(form.histamineDays) : null,
    thoi_gian_ngung_corticoid: form.corticoid && form.corticoidDays.trim() ? numberField(form.corticoidDays) : null,
  }, examId);
}
