import type { Reply } from '../auth/contracts.ts';

export type Section = 'person' | 'patient' | 'employee';
export type Source = 'remote' | 'mock';
export type Fields = Record<string, string | null>;
export type ProfileData = { personId: string; fields: Fields };
export type Confirmed = ProfileData & { fetchedAt: number };
export type Owner = { accountId: string; role: string };
export type ProfileRequest = { section: Section; body?: Record<string, string | number> };
export const hisKeys = ['ma_benh_nhan', 'ho_ten', 'ngay_sinh', 'gioi_tinh', 'noi_lam_viec'] as const;
export type HisProfile = {
  ma_benh_nhan: string;
  ho_ten: string;
  ngay_sinh: string | null;
  gioi_tinh: string | null;
  noi_lam_viec: string | null;
};

export interface ProfileAccess {
  owner: Owner;
  now(): number | undefined;
  invalidate(issue: 'expired' | 'storage'): void;
  authorize(send: (token: string) => Promise<Reply>, signal: AbortSignal): Promise<Reply>;
}

export interface ProfileSource {
  request(access: ProfileAccess, request: ProfileRequest, signal: AbortSignal): Promise<Reply>;
  requestHis?(access: ProfileAccess, patientId: string, signal: AbortSignal): Promise<Reply>;
}

export class ProfileError extends Error {
  readonly kind: 'data' | 'network' | 'timeout' | 'offline' | 'scope' | 'storage' | 'http';
  readonly status?: number;
  readonly code?: string;

  constructor(kind: ProfileError['kind'], status?: number, code?: string) {
    super(kind);
    this.kind = kind;
    this.status = status;
    this.code = code;
  }
}

export function profileSection(role: string): Exclude<Section, 'person'> | undefined {
  if (role === 'benh_nhan') return 'patient';
  if (role === 'bac_si' || role === 'dieu_duong') return 'employee';
}

export const freshness = 5 * 60_000;
export const retention = 24 * 60 * 60_000;
