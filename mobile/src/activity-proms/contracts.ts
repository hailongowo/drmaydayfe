import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export const canWrite = (role: string) => role === 'bac_si' || role === 'admin';
export const canRead = (role: string) => canWrite(role) || role === 'benh_nhan';
export const validId = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]*$/.test(value);
export const groups = [
  ['khong_dung_thuoc', 'Không dùng thuốc'],
  ['dung_thuoc_deu', 'Dùng thuốc đều'],
  ['dung_thuoc_khong_deu', 'Dùng thuốc không đều'],
] as const;
export const scales = [
  ['uas7_tong', 'UAS7', 42], ['hss7_san_phu', 'HSS7 – sẩn phù', 21], ['iss7_ngua', 'ISS7 – ngứa', 21],
] as const;
export const activityFields = scales.flatMap(([prefix, , max]) => groups.map(([group]) =>
  [`${prefix}_${group}`, max] as const));
export const promsFields = [
  ['uct_diem', 16], ['aect_diem', 16], ['act_diem_legacy', 16], ['dlqi_diem', 30], ['cu_q2ol_diem', 999.99],
] as const;
export type ActivityField = typeof activityFields[number][0];
export type PromsField = typeof promsFields[number][0];
export type Kind = 'activity' | 'proms';
export type Target = { examId: string; recordId: string };
export type Proof = Target & { patientId: string; personId: string; examDate: string; assignment?: string };
export type Activity = { id: string; at: string; assessor: string | null; complete: boolean | null; notes: string | null;
  scores: Record<ActivityField, number | null> };
export type Proms = { id: string; at: string; scores: Record<PromsField, number | null> };
export type Result = Activity | Proms;
export type Fields = Partial<Record<ActivityField | PromsField, number>>;
export type Patch = Fields & { du_du_lieu_7_ngay?: boolean; ghi_chu?: string; ma_nguoi_danh_gia?: string };
export type Operation = { kind: Kind; examId: string; put?: Patch & { record_id?: string }; expected?: Proof };
export interface DataSource {
  request(access: ProfileAccess, operation: Operation, signal: AbortSignal): Promise<Reply>;
}
export type Verify = (access: ProfileAccess, target: { examId: string; recordId?: string }, signal: AbortSignal) => Promise<Proof>;
export type Issue = 'validation' | 'expired' | 'forbidden' | 'missing' | 'data' | 'offline' | 'server' | 'unsupported' | 'scope';
export class ActivityError extends Error {
  readonly issue: Issue;
  readonly code?: string;
  constructor(issue: Issue, code?: string) { super(issue); this.issue = issue; this.code = code; }
}

export function validScore(field: string, value: unknown, max: number): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) return false;
  return field === 'cu_q2ol_diem' ? Number(value.toFixed(2)) === value : Number.isInteger(value);
}

export function validPatch(kind: Kind, patch: Patch) {
  const fields = kind === 'activity' ? activityFields : promsFields;
  return Object.entries(patch).every(([key, value]) => {
    const bounds = fields.find(([field]) => field === key);
    if (bounds) return validScore(key, value, bounds[1]);
    return kind === 'activity' && (
      (key === 'ghi_chu' && typeof value === 'string') ||
      (key === 'du_du_lieu_7_ngay' && typeof value === 'boolean') ||
      (key === 'ma_nguoi_danh_gia' && validId(value)));
  });
}
