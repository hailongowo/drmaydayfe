import { object, RequestError } from '@/core/http/contracts/decode';
import { calendarDay, pickerDate } from '@/shared/forms/values';

const fields = {
  fullName: 'full_name',
  phoneNumber: 'phone_number',
  username: 'username',
  password: 'password',
  confirmPassword: 'confirm_password',
  birthDate: 'date_of_birth',
  gender: 'gender',
  provinceCity: 'province_city',
  wardCommune: 'ward_commune',
  streetAddress: 'street_address',
  hisCode: 'his_code',
} as const;

export type RegisterField = keyof typeof fields;
type Wire = (typeof fields)[RegisterField];
export type RegisterDraft = Record<RegisterField, string>;
export type RegisterProblems = Partial<RegisterDraft>;
export type RegisterPayload = {
  full_name: string;
  phone_number: string;
  username: string;
  password: string;
  confirm_password: string;
  date_of_birth?: string;
  gender?: 'Nam' | 'Nu';
  province_city?: string;
  ward_commune?: string;
  street_address?: string;
  his_code?: string;
};

export type RegisteredPatient = {
  userId: number;
  personId: number;
  username: string;
  fullName: string;
  phoneNumber: string;
  role: 'PATIENT';
  isActive: boolean;
  createdAt: string;
};

export const emptyRegisterDraft: RegisterDraft = {
  fullName: '',
  phoneNumber: '',
  username: '',
  password: '',
  confirmPassword: '',
  birthDate: '',
  gender: '',
  provinceCity: '',
  wardCommune: '',
  streetAddress: '',
  hisCode: '',
};

const keys = Object.keys(fields) as RegisterField[];

export function validateRegister(draft: RegisterDraft, today = calendarDay(new Date())) {
  const errors: RegisterProblems = {};
  const fullName = draft.fullName.trim();
  const phoneNumber = draft.phoneNumber.trim();
  const username = draft.username.trim();
  const password = draft.password;
  const confirmPassword = draft.confirmPassword;
  const birthDate = draft.birthDate.trim();
  const gender = draft.gender.trim();
  const provinceCity = draft.provinceCity.trim();
  const wardCommune = draft.wardCommune.trim();
  const streetAddress = draft.streetAddress.trim();
  const hisCode = (draft.hisCode ?? '').trim();

  if (!fullName || /[\r\n\u0085\u2028\u2029]/.test(fullName)) {
    errors.fullName = 'Nhập họ và tên trên một dòng.';
  } else if (fullName.length > 150) {
    errors.fullName = 'Nhập tối đa 150 ký tự.';
  }

  if (!/^\d{10}$/.test(phoneNumber)) {
    errors.phoneNumber = 'Nhập đủ 10 chữ số.';
  }

  if (!username || /\s/.test(username)) {
    errors.username = 'Nhập tên đăng nhập không chứa khoảng trắng.';
  } else if (username.length > 100) {
    errors.username = 'Nhập tối đa 100 ký tự.';
  }

  if (!password.trim() || password.length < 8 || password.length > 72) {
    errors.password = 'Mật khẩu phải từ 8 đến 72 ký tự.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Vui lòng nhập lại mật khẩu.';
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
  }

  if (birthDate && (!pickerDate(birthDate, 'date') || birthDate > today)) {
    errors.birthDate = 'Chọn ngày sinh hợp lệ, không sau hôm nay.';
  }

  if (gender && gender !== 'Nam' && gender !== 'Nu') {
    errors.gender = 'Chọn Nam hoặc Nữ.';
  }

  if (provinceCity.length > 100) errors.provinceCity = 'Nhập tối đa 100 ký tự.';
  if (wardCommune.length > 100) errors.wardCommune = 'Nhập tối đa 100 ký tự.';
  if (streetAddress.length > 255) errors.streetAddress = 'Nhập tối đa 255 ký tự.';
  if (hisCode.length > 50) errors.hisCode = 'Mã bệnh nhân HIS tối đa 50 ký tự.';

  const valid = Object.keys(errors).length === 0;
  const payload: RegisterPayload | undefined = valid
    ? {
      full_name: fullName,
      phone_number: phoneNumber,
      username,
      password,
      confirm_password: confirmPassword,
      ...(birthDate ? { date_of_birth: birthDate } : {}),
      ...(gender === 'Nam' || gender === 'Nu' ? { gender } : {}),
      ...(provinceCity ? { province_city: provinceCity } : {}),
      ...(wardCommune ? { ward_commune: wardCommune } : {}),
      ...(streetAddress ? { street_address: streetAddress } : {}),
      ...(hisCode ? { his_code: hisCode } : {}),
    }
    : undefined;

  return { errors, valid, payload };
}

function patientRole(value: unknown): 'PATIENT' {
  if (typeof value !== 'string') throw new RequestError('malformed');
  const normalized = value.trim().toLowerCase();
  if (normalized === 'patient' || normalized === 'benh_nhan') return 'PATIENT';
  throw new RequestError('malformed');
}

function positiveId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new RequestError('malformed');
  }
  return value;
}

export function decodeRegister(data: unknown): RegisteredPatient {
  if (!object(data)) throw new RequestError('malformed');
  const userId = positiveId(data.user_id);
  const personId = positiveId(data.person_id);
  const role = patientRole(data.role_name);
  if (
    typeof data.username !== 'string' || !data.username.trim() ||
    typeof data.full_name !== 'string' || !data.full_name.trim() ||
    typeof data.phone_number !== 'string' || !/^\d{10}$/.test(data.phone_number) ||
    typeof data.is_active !== 'boolean' ||
    typeof data.created_at !== 'string' || !data.created_at.trim()
  ) {
    throw new RequestError('malformed');
  }
  return {
    userId,
    personId,
    username: data.username,
    fullName: data.full_name.trim(),
    phoneNumber: data.phone_number,
    role,
    isActive: data.is_active,
    createdAt: data.created_at,
  };
}

export function registerFieldProblems(error: RequestError): RegisterProblems {
  const errors: RegisterProblems = {};
  for (const { field, reason } of error.fieldErrors) {
    const key = keys.find(k => fields[k] === (field as Wire));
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

export function registerErrorMessage(error: unknown): string {
  if (error instanceof RequestError) {
    if (error.code === '1005' || error.status === 409) {
      return 'Số điện thoại hoặc tên đăng nhập đã được sử dụng. Vui lòng kiểm tra lại.';
    }
    if (error.code === '1001' || error.status === 400) {
      return 'Vui lòng kiểm tra lại thông tin đăng ký.';
    }
    if (error.code === '1006' || error.status === 429) {
      return 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.';
    }
    if (error.kind === 'network' || error.kind === 'timeout') {
      return 'Không thể kết nối. Vui lòng kiểm tra mạng và thử lại.';
    }
    if (error.kind === 'malformed') {
      return 'Không thể xác nhận kết quả đăng ký. Vui lòng thử lại.';
    }
  }
  return 'Không thể tạo tài khoản lúc này. Vui lòng thử lại.';
}
