import type { Reply } from '../auth/contracts.ts';

export type ForgotPasswordRequest = { phone: string };
export type NewPassword = { new_password: string; confirm_password: string };
export type ResetPasswordRequest = ForgotPasswordRequest & NewPassword & { reset_token: string };
export type ChangePasswordRequest = NewPassword & { current_password: string };
export const genders = ['male', 'female', 'other'] as const;
export type Gender = typeof genders[number];
export type SignupRequest = {
  full_name: string;
  phone: string;
  password: string;
  username?: string;
  confirm_password?: string;
  year_of_birth?: number;
  gender?: Gender;
};

export type SignupReceipt = {
  user_id: number;
  full_name: string;
  phone: string;
  gender: Gender | null;
  role_id?: number;
  username?: string;
  person_id?: number;
  created_at: string;
  is_active: 1;
};

export interface RecoverySource {
  forgot(input: ForgotPasswordRequest, signal: AbortSignal): Promise<Reply>;
  reset(input: ResetPasswordRequest, signal: AbortSignal): Promise<Reply>;
  change(input: ChangePasswordRequest, token: string, signal: AbortSignal): Promise<Reply>;
  signup?(input: SignupRequest, signal: AbortSignal): Promise<Reply>;
}

export const otpPattern = /^[0-9]{6}$/;
export const signupPhone = (phone: string) => phone.startsWith('+84') ? '0' + phone.slice(3) : phone;
export const isGender = (value: unknown): value is Gender =>
  genders.some((gender) => gender === value);

export function utf8Length(value: string): number {
  let bytes = 0;
  for (const character of value) {
    const point = character.codePointAt(0)!;
    if (point < 0x80) bytes += 1;
    else if (point < 0x800) bytes += 2;
    else bytes += character.length === 2 ? 4 : 3;
  }
  return bytes;
}
