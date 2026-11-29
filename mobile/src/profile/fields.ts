import { profileSection, retention } from './contracts.ts';
import type { Fields, Section } from './contracts.ts';

export const occupations = {
  'Cong nhan': 'Công nhân',
  'Nong dan': 'Nông dân',
  'Hoc sinh - Sinh vien': 'Học sinh - Sinh viên',
  'Can bo cong chuc': 'Cán bộ công chức',
  Khac: 'Khác',
};
export const genders = { Nam: 'Nam', Nu: 'Nữ' };

export type Field = {
  key: string;
  label: string;
  limit?: number;
  day?: boolean;
  phone?: boolean;
  options?: Record<string, string>;
  required?: boolean;
  readOnly?: boolean;
};

export const fields: Record<Section, readonly Field[]> = {
  person: [
    { key: 'full_name', label: 'Họ và tên', limit: 150, required: true },
    { key: 'date_of_birth', label: 'Ngày sinh', day: true },
    { key: 'year_of_birth', label: 'Năm sinh', readOnly: true },
    { key: 'gender', label: 'Giới', options: genders },
    { key: 'phone_number', label: 'Số điện thoại đăng nhập', phone: true },
    { key: 'province_city', label: 'Tỉnh/thành phố', limit: 100 },
    { key: 'ward_commune', label: 'Xã/phường', limit: 100 },
    { key: 'address_line', label: 'Số nhà, thôn/phố', limit: 255 },
    { key: 'created_at', label: 'Ngày tạo', readOnly: true },
    { key: 'updated_at', label: 'Cập nhật lúc', readOnly: true },
  ],
  patient: [
    { key: 'his_code', label: 'Mã HIS', readOnly: true },
    { key: 'occupation', label: 'Nghề nghiệp', options: occupations },
    { key: 'ethnicity', label: 'Dân tộc', limit: 50 },
    { key: 'workplace', label: 'Nơi làm việc', readOnly: true },
    { key: 'health_insurance_number', label: 'Số thẻ BHYT', limit: 30, required: true },
    { key: 'health_insurance_valid_until', label: 'BHYT có giá trị đến', day: true },
    { key: 'emergency_contact_name_address', label: 'Họ tên, địa chỉ người nhà' },
    { key: 'emergency_contact_phone', label: 'Số điện thoại người nhà', phone: true },
  ],
  employee: [{ key: 'branch_id', label: 'Mã chi nhánh', readOnly: true }],
};

export function editableFields(section: Section, role: string, extension?: Fields): readonly Field[] {
  const kind = profileSection(role);
  if (!kind || (section !== 'person' && section !== kind) ||
      (kind === 'patient' && (!extension || extension.his_code))) return [];
  return fields[section].filter((field) => !field.readOnly && field.key !== 'phone_number');
}

export function calendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function localDate(now: number): string {
  const date = new Date(now);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function validateChanges(changes: Fields, allowed: readonly Field[], now: number): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(changes)) {
    const field = allowed.find((item) => item.key === key);
    if (!field || value === null) {
      errors[key] = 'Trường này không thể sửa.';
      continue;
    }
    if (field.required && !value) errors[key] = 'Nhập giá trị.';
    if (field.limit && value.length > field.limit) errors[key] = 'Tối đa ' + field.limit + ' ký tự.';
    if (field.phone && !/^[0-9]{10}$/.test(value)) errors[key] = 'Nhập đúng 10 chữ số.';
    if (field.day && !calendarDate(value)) errors[key] = 'Nhập ngày theo dạng YYYY-MM-DD.';
    if (key === 'date_of_birth' && value > localDate(now)) errors[key] = 'Ngày sinh không được ở tương lai.';
    if (field.options && !Object.hasOwn(field.options, value)) errors[key] = 'Chọn một giá trị hợp lệ.';
  }
  return errors;
}

export function recent(at: number, now: number): boolean {
  return Number.isSafeInteger(at) && at > 0 && at <= now && now - at < retention;
}
