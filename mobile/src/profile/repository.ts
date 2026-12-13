import { isId, isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { ProfileError } from './contracts.ts';
import type { Fields, ProfileAccess, ProfileData, ProfileSource, Section } from './contracts.ts';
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
  const dobIsYear = !saved && section === 'person' && typeof data.date_of_birth === 'number';
  const profileFields = {
    ...data,
    ...(dobIsYear ? { date_of_birth: null, year_of_birth: data.date_of_birth } : {}),
    address_line: data.street_address ?? data.address_line,
    emergency_contact_name_address: data.emergency_contact_name_and_address ?? data.emergency_contact_name_address,
    emergency_contact_phone: data.emergency_contact_phone_number ?? data.emergency_contact_phone,
  } as Record<string, unknown>;
  for (const field of fields[section]) {
    const value = profileFields[field.key];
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
    if (field.key === 'year_of_birth') {
      const year = saved && typeof value === 'string' && /^[1-9][0-9]{0,3}$/.test(value) ? Number(value) : value;
      if (!(saved ? typeof value === 'string' : typeof value === 'number') ||
          typeof year !== 'number' || !Number.isInteger(year) || year < 1 || year > 9999) {
        throw new ProfileError('data');
      }
      values[field.key] = String(year);
      continue;
    }
    if (typeof value !== 'string' ||
        (field.key === 'full_name' && !value.trim()) ||
        (field.options && !Object.hasOwn(field.options, value) && !(field.key === 'gender' && value === 'Khac')) ||
        (field.day && !calendarDate(value)) ||
        (field.key.endsWith('_at') && (!/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))))) {
      throw new ProfileError('data');
    }
    values[field.key] = value;
  }
  return { personId: String(data.person_id), fields: values };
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
      const field = fields[section].find((item) => item.key === key);
      if (!field || (field.readOnly && key !== 'branch_id')) {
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
