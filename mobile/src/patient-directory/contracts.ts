import { phonePattern } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export const genders = ['male', 'female', 'other'] as const;
export type Gender = typeof genders[number];
export const optionalFields = {
  career: 'Nghề nghiệp', ethnic: 'Dân tộc', hamlet_address: 'Thôn / tổ', commune_address: 'Xã / phường',
  city_address: 'Tỉnh / thành phố', work_place: 'Nơi làm việc', health_insurance_number: 'Số BHYT',
  health_insurance_valid_until: 'BHYT có hạn đến (YYYY-MM-DD)', next_of_kin_name: 'Người liên hệ',
  next_of_kin_phone: 'Điện thoại người liên hệ',
} as const;
export type OptionalField = keyof typeof optionalFields;
export type Query = { keyword?: string; gender?: Gender; min_year?: number; max_year?: number; page: number; limit: number };
export type Form = { full_name: string; phone: string; password: string; year: string; gender?: Gender } &
  Partial<Record<OptionalField, string>>;
export type Create = Omit<Form, 'year'> & { year_of_birth?: number };
export type Patient = { userId: number; personId?: number; name: string; phone: string; year?: number; gender?: Gender };
export type Page = { rows: Patient[]; total: number };
export type DirectoryMode = 'mock' | 'remote';
export type Handoff = { userId: number; personId: number; source: DirectoryMode };
export type Scope = { accountId: string; role: string; environment: string; source: string; canCreate: boolean };

export interface DirectorySource {
  list(scope: Scope, query: Query, signal: AbortSignal, access?: ProfileAccess): Promise<Reply>;
  create(scope: Scope, body: Create, signal: AbortSignal, access?: ProfileAccess): Promise<Reply>;
  verifiedPersonId?(scope: Scope, userId: number): number | undefined;
}

export const firstPage: Query = { page: 1, limit: 20 };
export const freshness = 5 * 60 * 1000;
export const retention = 24 * 60 * 60 * 1000;
export const directoryEnabled = (auth: string, flag?: string) => auth === 'remote' || (auth === 'mock' && flag === '1');
export const canSearch = (role: string) => role === 'bac_si';
export const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export const isGender = (value: unknown): value is Gender => genders.some((gender) => value === gender);
export const fold = (value: string) => value.trim().toLocaleLowerCase('vi').normalize('NFD')
  .replace(/\p{M}/gu, '').replaceAll('đ', 'd');
export const normalizedPhone = (value: string) => value.trim().replace(/^\+84/, '0');

export function yearValue(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const year = Number(trimmed);
  if (!/^\d{4}$/.test(trimmed) || !positive(year)) throw new DirectoryError('validation');
  return year;
}

export function normalizeQuery(query: Query): Query {
  const min = query.min_year ?? query.max_year;
  const max = query.max_year ?? query.min_year;
  if (!positive(query.page) || !positive(query.limit) ||
      (query.gender !== undefined && !isGender(query.gender)) ||
      (min !== undefined && (!positive(min) || !positive(max) || min > max))) {
    throw new DirectoryError('validation');
  }
  const keyword = query.keyword?.trim();
  return { ...(keyword && { keyword }), ...(query.gender && { gender: query.gender }),
    ...(min !== undefined && { min_year: min, max_year: max }), page: query.page, limit: query.limit };
}

export function createBody(form: Form): Create {
  const { year, password, gender } = form;
  const full_name = form.full_name.trim();
  const phone = normalizedPhone(form.phone);
  if (!full_name || !phonePattern.test(phone) || !password.trim()) throw new DirectoryError('validation');
  const year_of_birth = yearValue(year);
  const optional: Partial<Record<OptionalField, string>> = {};
  for (const key of Object.keys(optionalFields) as OptionalField[]) {
    const value = form[key]?.trim();
    if (value) optional[key] = value;
  }
  const contact = optional.next_of_kin_phone;
  const date = optional.health_insurance_valid_until;
  if (contact && !phonePattern.test(contact)) throw new DirectoryError('validation');
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)) throw new DirectoryError('validation');
  return { full_name, phone, password, ...(gender && { gender }), ...(year_of_birth && { year_of_birth }), ...optional };
}

export type DirectoryIssue = 'validation' | 'data' | 'offline' | 'unsent' | 'offline-after' | 'expired' |
  'forbidden' | 'missing' | 'server' | 'duplicate' | 'uncertain' | 'mapping' | 'storage';

export class DirectoryError extends Error {
  readonly issue: DirectoryIssue;

  constructor(issue: DirectoryIssue) {
    super(issue);
    this.issue = issue;
  }
}
