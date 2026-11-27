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
  year_of_birth?: number;
  gender?: Gender;
};

export type SignupReceipt = {
  user_id: number;
  full_name: string;
  phone: string;
  gender: Gender | null;
  role_id: 4;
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
export const isGender = (value: unknown): value is Gender =>
  genders.some((gender) => gender === value);
