import { object, RequestError } from '../http/contracts/decode';

function positive(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
}

function token(s: unknown): s is string {
  return typeof s === 'string' && /^[\x21-\x7e]+$/.test(s);
}

export class DoctorWebOnlyError extends RequestError {
  override name = 'DoctorWebOnlyError';
  constructor() {
    super('api', 403, 'DOCTOR_WEB_ONLY');
    this.message = 'Tài khoản bác sĩ vui lòng sử dụng ứng dụng Web dành cho bác sĩ.';
  }
}

export function decodeCredentials(data: unknown, started: number) {
  if (!object(data) || !object(data.user)) throw new RequestError('malformed');
  const { user, access_token, refresh_token, expires_in, refresh_expires_in } = data;
  const role = user.role_name === 'bac_si' ? 'DOCTOR' :
    user.role_name === 'benh_nhan' ? 'PATIENT' : user.role_name;
  if (role === 'DOCTOR') throw new DoctorWebOnlyError();
  if (data.token_type !== 'Bearer' || !token(access_token) || !token(refresh_token) || access_token === refresh_token ||
    !positive(started) || !positive(expires_in) || !positive(refresh_expires_in) ||
    !positive(started + expires_in * 1000) || !positive(started + refresh_expires_in * 1000) ||
    !positive(user.user_id) || !positive(user.person_id) || user.is_active !== true ||
    role !== 'PATIENT') throw new RequestError('malformed');
  return {
    started, access_token, refresh_token, expires_in, refresh_expires_in, token_type: 'Bearer',
    user: { user_id: user.user_id, person_id: user.person_id, is_active: true, role_name: 'PATIENT' as const }
  };
}

export type Credentials = ReturnType<typeof decodeCredentials>;
export type StoredSession = Credentials & { screeningAttached?: true };
export type Vault = { read(): Promise<unknown>; save(value: StoredSession): Promise<void>; clear(): Promise<void> };
