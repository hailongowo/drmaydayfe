import { isRecord } from '@/core/http/decode';

export type WebRole = 'DOCTOR' | 'ADMIN';

export type DoctorUser = {
  userId: number;
  personId: number;
  username: string;
  fullName: string;
  phoneNumber: string;
  roleName: WebRole;
  isActive: boolean;
};

export type DoctorSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  refreshExpiresAt: number;
  user: DoctorUser;
};

const STORAGE_KEY = 'drmayday.doctor.session.v1';

export function normalizeRole(raw: unknown): 'DOCTOR' | 'ADMIN' | 'PATIENT' | 'OTHER' {
  if (typeof raw !== 'string') return 'OTHER';
  const upper = raw.trim().toUpperCase().replace(/^ROLE_/, '');
  if (upper === 'DOCTOR' || upper === 'BAC_SI') return 'DOCTOR';
  if (upper === 'ADMIN' || upper === 'QUAN_TRI' || upper === 'ADMINISTRATOR') return 'ADMIN';
  if (upper === 'PATIENT' || upper === 'BENH_NHAN') return 'PATIENT';
  return 'OTHER';
}

export class RoleRejectedError extends Error {
  override name = 'RoleRejectedError';
  constructor(readonly role: 'PATIENT' | 'OTHER') {
    super(
      role === 'PATIENT'
        ? 'Tài khoản bệnh nhân vui lòng sử dụng ứng dụng di động DrMayDay.'
        : 'Tài khoản này không có quyền truy cập Cổng Bác sĩ & Quản trị.',
    );
  }
}

export function decodeDoctorSession(data: unknown): DoctorSession {
  if (!isRecord(data)) throw new Error('Invalid session payload');
  const accessToken = typeof data.access_token === 'string' ? data.access_token : '';
  const refreshToken = typeof data.refresh_token === 'string' ? data.refresh_token : '';
  const expiresIn = typeof data.expires_in === 'number' ? data.expires_in : 3600;
  const refreshExpiresIn = typeof data.refresh_expires_in === 'number' ? data.refresh_expires_in : 604800;
  const userObj = isRecord(data.user) ? data.user : null;
  if (!accessToken || !refreshToken || !userObj) throw new Error('Missing auth tokens');

  const role = normalizeRole(userObj.role_name);
  if (role !== 'DOCTOR' && role !== 'ADMIN') {
    throw new RoleRejectedError(role);
  }
  if (userObj.is_active !== true) {
    throw new Error('Tài khoản hiện không hoạt động.');
  }

  const userId = Number(userObj.user_id);
  const personId = Number(userObj.person_id);
  if (!Number.isFinite(userId) || !Number.isFinite(personId)) {
    throw new Error('Invalid user identifiers');
  }

  const now = Date.now();
  return {
    accessToken,
    refreshToken,
    expiresAt: now + expiresIn * 1000,
    refreshExpiresAt: now + refreshExpiresIn * 1000,
    user: {
      userId,
      personId,
      username: typeof userObj.username === 'string' ? userObj.username : '',
      fullName: typeof userObj.full_name === 'string' ? userObj.full_name : role === 'ADMIN' ? 'Quản trị viên' : 'Bác sĩ',
      phoneNumber: typeof userObj.phone_number === 'string' ? userObj.phone_number : '',
      roleName: role,
      isActive: true,
    },
  };
}

export function loadStoredSession(): DoctorSession | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DoctorSession;
    if (
      !parsed?.accessToken ||
      !parsed?.refreshToken ||
      (parsed?.user?.roleName !== 'DOCTOR' && parsed?.user?.roleName !== 'ADMIN')
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: DoctorSession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAllDoctorLocalData(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
    // Remove any cached local drafts scoped to this browser session
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith('drmayday.doctor.')) keys.push(k);
    }
    keys.forEach(k => window.sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}
