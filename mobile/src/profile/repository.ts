import { isId, isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { ProfileError } from './contracts.ts';
import type { Fields, HisProfile, ProfileAccess, ProfileData, ProfileSource, Section } from './contracts.ts';
import { calendarDate, fields } from './fields.ts';

export function idString(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9][0-9]*$/.test(value) && isId(Number(value));
}

export function readData(reply: Reply): unknown {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (reply.status !== 200) throw new ProfileError('http', reply.status, code);
  if (code !== '1000' || !isObject(reply.body) || typeof reply.body.message !== 'string') {
    throw new ProfileError('data');
  }
  return reply.body.data;
}

export function readProfile(section: Section, data: unknown, saved = false): ProfileData {
  if (!isObject(data) || !(saved ? idString(data.person_id) : isId(data.person_id))) {
    throw new ProfileError('data');
  }
  const values: Fields = {};
  for (const field of fields[section]) {
    const value = data[field.key];
    if (field.key === 'branch_id') {
      if (!(saved ? idString(value) : isId(value))) throw new ProfileError('data');
      values[field.key] = String(value);
      continue;
    }
    if (value === null || value === undefined) {
      if (field.key === 'full_name') throw new ProfileError('data');
      values[field.key] = null;
      continue;
    }
    if (typeof value !== 'string' ||
        (field.key === 'full_name' && !value.trim()) ||
        (field.options && !Object.hasOwn(field.options, value)) ||
        (field.day && !calendarDate(value)) ||
        (field.key.endsWith('_at') && (!/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))))) {
      throw new ProfileError('data');
    }
    values[field.key] = value;
  }
  return { personId: String(data.person_id), fields: values };
}

export function readHis(data: unknown): HisProfile {
  if (!isObject(data)) throw new ProfileError('data');
  const { ma_benh_nhan, ho_ten, ngay_sinh, gioi_tinh, noi_lam_viec } = data;
  if (typeof ma_benh_nhan !== 'string' || typeof ho_ten !== 'string' ||
      typeof ngay_sinh !== 'string' || !calendarDate(ngay_sinh) ||
      typeof gioi_tinh !== 'string' || typeof noi_lam_viec !== 'string') throw new ProfileError('data');
  return { ma_benh_nhan, ho_ten, ngay_sinh, gioi_tinh, noi_lam_viec };
}

export class ProfileRepository {
  private readonly source: ProfileSource;

  constructor(source: ProfileSource) {
    this.source = source;
  }

  async get(access: ProfileAccess, section: Section, signal: AbortSignal) {
    return readProfile(section, readData(await this.source.request(access, { section }, signal)));
  }

  async put(access: ProfileAccess, section: Section, personId: string,
            changes: Readonly<Record<string, string>>, signal: AbortSignal) {
    if (!idString(personId) || !Object.keys(changes).length) throw new ProfileError('data');
    const body: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(changes)) {
      if (!fields[section].some((field) => field.key === key) || key === 'his_code' || key.endsWith('_at')) {
        throw new ProfileError('data');
      }
      if (key === 'branch_id' && !idString(value)) throw new ProfileError('data');
      body[key] = key === 'branch_id' ? Number(value) : value;
    }
    if (section !== 'person') body.person_id = Number(personId);
    const result = readProfile(section, readData(await this.source.request(access, { section, body }, signal)));
    if (result.personId !== personId) throw new ProfileError('data');
    return result;
  }
}
