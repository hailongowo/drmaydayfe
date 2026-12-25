import { object, RequestError } from '@/core/http/contracts/decode';
import { pickerDate } from '@/shared/forms/values';

export const OCCUPATIONS = [
  { id: 'Cong nhan', label: 'Công nhân' },
  { id: 'Nong dan', label: 'Nông dân' },
  { id: 'Hoc sinh - Sinh vien', label: 'Học sinh - Sinh viên' },
  { id: 'Can bo cong chuc', label: 'Cán bộ công chức' },
  { id: 'Khac', label: 'Khác' },
] as const;

export type Occupation = (typeof OCCUPATIONS)[number]['id'];

const occupationSet = new Set<string>(OCCUPATIONS.map(o => o.id));

const fields = {
  occupation: 'occupation',
  ethnicity: 'ethnicity',
  healthInsuranceNumber: 'health_insurance_number',
  healthInsuranceValidUntil: 'health_insurance_valid_until',
  emergencyContactNameAndAddress: 'emergency_contact_name_and_address',
  emergencyContactPhoneNumber: 'emergency_contact_phone_number',
} as const;

export type PatientField = keyof typeof fields;
type Wire = (typeof fields)[PatientField];
export type PatientDraft = Record<PatientField, string>;
export type PatientProblems = Partial<PatientDraft>;
export type PatientProfile = PatientDraft & { personId: number };
export type UpdatePatientPayload = { person_id: number } & Partial<Record<Wire, string>>;

const keys = Object.keys(fields) as PatientField[];

function optString(value: unknown, max: number): string {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max) throw new RequestError('malformed');
  return value.trim();
}

export function decodePatientProfile(owner: number) {
  return (data: unknown): PatientProfile => {
    if (!object(data) || !Number.isSafeInteger(owner) || owner <= 0 || data.person_id !== owner) {
      throw new RequestError('malformed');
    }
    const occupation = optString(data.occupation, 50);
    if (occupation && !occupationSet.has(occupation)) throw new RequestError('malformed');
    const validUntil = optString(data.health_insurance_valid_until, 10);
    if (validUntil && !pickerDate(validUntil, 'date')) throw new RequestError('malformed');
    const emergencyPhone = optString(data.emergency_contact_phone_number, 10);
    if (emergencyPhone && !/^\d{10}$/.test(emergencyPhone)) throw new RequestError('malformed');

    return {
      personId: owner,
      occupation,
      ethnicity: optString(data.ethnicity, 50),
      healthInsuranceNumber: optString(data.health_insurance_number, 30),
      healthInsuranceValidUntil: validUntil,
      emergencyContactNameAndAddress: optString(data.emergency_contact_name_and_address, 255),
      emergencyContactPhoneNumber: emergencyPhone,
    };
  };
}

export function initialPatientDraft(profile: PatientProfile): PatientDraft {
  return {
    occupation: profile.occupation,
    ethnicity: profile.ethnicity,
    healthInsuranceNumber: profile.healthInsuranceNumber,
    healthInsuranceValidUntil: profile.healthInsuranceValidUntil,
    emergencyContactNameAndAddress: profile.emergencyContactNameAndAddress,
    emergencyContactPhoneNumber: profile.emergencyContactPhoneNumber,
  };
}

const nonClearableFields = new Set<PatientField>([
  'occupation',
  'healthInsuranceNumber',
  'healthInsuranceValidUntil',
  'emergencyContactPhoneNumber',
]);

export function patientChanges(profile: PatientProfile, draft: PatientDraft) {
  const base = initialPatientDraft(profile);
  const body: UpdatePatientPayload = { person_id: profile.personId };
  const errors: PatientProblems = {};
  let changedCount = 0;

  for (const key of keys) {
    const value = draft[key].trim();
    if (value === base[key]) continue;
    changedCount++;

    if (!value && nonClearableFields.has(key)) {
      if (key === 'occupation') {
        errors[key] = 'Nghề nghiệp không được để trống sau khi đã lưu.';
      } else if (key === 'healthInsuranceNumber') {
        errors[key] = 'Số thẻ BHYT không được để trống sau khi đã lưu.';
      } else if (key === 'healthInsuranceValidUntil') {
        errors[key] = 'Không thể xóa trống hạn thẻ BHYT sau khi đã lưu.';
      } else if (key === 'emergencyContactPhoneNumber') {
        errors[key] = 'Số điện thoại khẩn cấp không được để trống sau khi đã lưu (cần đủ 10 chữ số).';
      }
      continue;
    }

    body[fields[key]] = value;

    if (key === 'occupation' && value && !occupationSet.has(value)) {
      errors[key] = 'Chọn nghề nghiệp trong danh sách.';
    }
    if (key === 'ethnicity' && value.length > 50) {
      errors[key] = 'Nhập tối đa 50 ký tự.';
    }
    if (key === 'healthInsuranceNumber' && value.length > 30) {
      errors[key] = 'Nhập tối đa 30 ký tự.';
    }
    if (key === 'healthInsuranceValidUntil' && value && !pickerDate(value, 'date')) {
      errors[key] = 'Chọn ngày hết hạn hợp lệ.';
    }
    if (key === 'emergencyContactNameAndAddress' && value.length > 255) {
      errors[key] = 'Nhập tối đa 255 ký tự.';
    }
    if (key === 'emergencyContactPhoneNumber' && value && !/^\d{10}$/.test(value)) {
      errors[key] = 'Nhập đủ 10 chữ số.';
    }
  }

  const dirty = keys.some(key => draft[key] !== base[key]);
  const valid = changedCount > 0 && Object.keys(errors).length === 0;
  return { body, errors, dirty, valid };
}

export function patientFieldProblems(error: RequestError): PatientProblems {
  const errors: PatientProblems = {};
  for (const { field, reason } of error.fieldErrors) {
    const key = keys.find(k => fields[k] === field);
    if (key) {
      errors[key] = reason === 'required'
        ? 'Vui lòng điền thông tin.'
        : reason === 'too_long'
          ? 'Thông tin quá dài.'
          : 'Kiểm tra lại giá trị này.';
    }
  }
  return errors;
}

export function occupationLabel(value: string): string {
  return OCCUPATIONS.find(item => item.id === value)?.label ?? value;
}
