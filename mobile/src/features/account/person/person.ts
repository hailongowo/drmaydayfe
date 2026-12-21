import { object, RequestError } from '@/core/http/contracts/decode';
import { calendarDay, pickerDate } from '@/shared/forms/values';

const fields = {
  fullName: 'full_name', phoneNumber: 'phone_number', provinceCity: 'province_city',
  wardCommune: 'ward_commune', streetAddress: 'street_address', gender: 'gender', birthDate: 'date_of_birth',
} as const;
type Field = keyof typeof fields;
type Wire = typeof fields[Field];
export type UpdatePerson = Partial<Record<Wire, string>>;
export type Draft = Record<Field, string>;
export type Problems = Partial<Draft>;
export type Person = Omit<Draft, 'birthDate'> & { birthYear: number | null; avatarUrl?: string | null };
type PersonResponse = {
  person_id: number; full_name: string; phone_number: string; date_of_birth: number | null;
  gender: 'Nam' | 'Nu' | null; province_city: string | null; ward_commune: string | null;
  street_address: string | null; avatar_url: string | null;
};

function address(value: unknown, max: number) {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > max) throw new RequestError('malformed');
  return value;
}

function response(data: unknown, owner: number): PersonResponse {
  if (!object(data) || !Number.isSafeInteger(owner) || owner <= 0 || data.person_id !== owner ||
    typeof data.full_name !== 'string' || !data.full_name.trim() || data.full_name.length > 150 ||
    typeof data.phone_number !== 'string' || !/^\d{10}$/.test(data.phone_number)) throw new RequestError('malformed');
  const year = data.date_of_birth ?? null;
  const gender = data.gender ?? null;
  if (year !== null && (typeof year !== 'number' || !Number.isInteger(year) || year < 1 || year > new Date().getFullYear()) ||
    gender !== null && gender !== 'Nam' && gender !== 'Nu') throw new RequestError('malformed');
  const rawAvatar = data.avatar_url ?? null;
  const avatarUrl = typeof rawAvatar === 'string' && /^https?:\/\//i.test(rawAvatar.trim()) ? rawAvatar.trim() : null;
  return {
    person_id: owner, full_name: data.full_name, phone_number: data.phone_number,
    date_of_birth: year, gender, province_city: address(data.province_city, 100),
    ward_commune: address(data.ward_commune, 100), street_address: address(data.street_address, 255),
    avatar_url: avatarUrl,
  };
}

export function decodeAvatarResponse(data: unknown): string {
  if (!object(data) || typeof data.avatar_url !== 'string' || !/^https?:\/\//i.test(data.avatar_url.trim())) {
    throw new RequestError('malformed');
  }
  return data.avatar_url.trim();
}

export function decodePerson(owner: number) {
  return (data: unknown): Person => {
    const dto = response(data, owner);
    return {
      fullName: dto.full_name.trim(), phoneNumber: dto.phone_number, birthYear: dto.date_of_birth,
      gender: dto.gender ?? '', provinceCity: dto.province_city?.trim() ?? '',
      wardCommune: dto.ward_commune?.trim() ?? '', streetAddress: dto.street_address?.trim() ?? '',
      avatarUrl: dto.avatar_url,
    };
  };
}

export function initialDraft(person: Person): Draft {
  const { fullName, phoneNumber, gender, provinceCity, wardCommune, streetAddress } = person;
  return { fullName, phoneNumber, gender, provinceCity, wardCommune, streetAddress, birthDate: '' };
}

const keys = Object.keys(fields) as Field[];
const limits = { fullName: 150, provinceCity: 100, wardCommune: 100, streetAddress: 255, phoneNumber: 10, gender: 3, birthDate: 10 };

// Only the year can be checked after a date edit. Never derive a full day from it.
export function matchesUpdate(before: Person, body: UpdatePerson, after: Person) {
  const year = body.date_of_birth ? Number(body.date_of_birth.slice(0, 4)) : before.birthYear;
  return after.birthYear === year && keys.every(key => {
    const value = body[fields[key]];
    return key === 'birthDate' || value === undefined || value === after[key];
  });
}

export function changes(person: Person, draft: Draft) {
  const base = initialDraft(person);
  const body: UpdatePerson = {};
  const errors: Problems = {};
  for (const key of keys) {
    const value = draft[key].trim();
    if (value === base[key]) continue;
    body[fields[key]] = value;
    if (key === 'fullName' && (!value || /[\r\n\u0085\u2028\u2029]/.test(value))) errors[key] = 'Nhập họ và tên trên một dòng.';
    if (key === 'phoneNumber' && !/^\d{10}$/.test(value)) errors[key] = 'Nhập đủ 10 chữ số.';
    if (key === 'gender' && value !== 'Nam' && value !== 'Nu') errors[key] = 'Chọn Nam hoặc Nữ.';
    if (key === 'birthDate' && (!pickerDate(value, 'date') || value > calendarDay(new Date()))) errors[key] = 'Chọn ngày sinh hợp lệ, không sau hôm nay.';
    const limit = limits[key];
    if (value.length > limit) errors[key] = 'Nhập tối đa ' + limit + ' ký tự.';
  }
  const dirty = keys.some(key => draft[key] !== base[key]);
  const valid = Object.keys(body).length > 0 && !Object.keys(errors).length;
  return { body, errors, dirty, valid };
}

export function fieldProblems(error: RequestError) {
  const errors: Problems = {};
  for (const { field, reason } of error.fieldErrors) {
    const key = keys.find(k => fields[k] === field);
    if (key) errors[key] = reason === 'required' ? 'Vui lòng điền thông tin.' :
      reason === 'too_long' ? 'Thông tin quá dài.' : 'Kiểm tra lại giá trị này.';
  }
  return errors;
}
