export type Credentials = { phone: string; password: string };

export type UserInfo = {
  accountId: number;
  fullName: string;
  phone?: string;
  username?: string;
  roleId: number;
};

export type Profile = { personId: number; fullName: string };
export type LoginResult = { refreshToken?: string; token: string; user: UserInfo };
export type Reply = { status: number; body: unknown };

export interface AuthDataSource {
  readonly supportsUsername?: boolean;
  login(credentials: Credentials, signal: AbortSignal): Promise<Reply>;
  refresh?(refreshToken: string, signal: AbortSignal): Promise<Reply>;
  logout(token: string, refreshToken?: string): Promise<Reply>;
  profile(token: string, signal: AbortSignal): Promise<Reply>;
}

export const phonePattern = /^(0|\+84)[0-9]{9}$/;
export const roles = {
  admin: 'Quản trị viên',
  bac_si: 'Bác sĩ',
  dieu_duong: 'Điều dưỡng',
  benh_nhan: 'Bệnh nhân',
} as const;

export type KnownRole = keyof typeof roles;

export function knownRole(role: string): role is KnownRole {
  return Object.prototype.hasOwnProperty.call(roles, role);
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
