import { object, RequestError } from '@/core/http/contracts/decode';

export type ForgotPayload = {
  phone_number: string;
};

export type ResetPayload = {
  phone_number: string;
  reset_token: string;
  new_password: string;
  confirm_password: string;
};

export type RecoveryProblems = {
  phoneNumber?: string;
  resetToken?: string;
  newPassword?: string;
  confirmPassword?: string;
};

export function validateRecoveryPhone(phone: string) {
  const trimmed = phone.trim();
  if (!/^0\d{9}$/.test(trimmed)) {
    return {
      valid: false as const,
      error: 'Nhập số điện thoại 10 chữ số bắt đầu bằng 0.',
    };
  }
  return {
    valid: true as const,
    payload: { phone_number: trimmed } satisfies ForgotPayload,
  };
}

export function validateResetForm(
  phone: string,
  resetToken: string,
  newPassword: string,
  confirmPassword: string,
) {
  const errors: RecoveryProblems = {};
  const trimmedPhone = phone.trim();
  const trimmedToken = resetToken.trim();

  if (!/^0\d{9}$/.test(trimmedPhone)) {
    errors.phoneNumber = 'Số điện thoại không hợp lệ.';
  }
  if (!trimmedToken) {
    errors.resetToken = 'Vui lòng nhập mã khôi phục.';
  }
  if (!newPassword.trim() || newPassword.length < 8 || newPassword.length > 72) {
    errors.newPassword = 'Mật khẩu mới phải từ 8 đến 72 ký tự.';
  }
  if (!confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
  } else if (confirmPassword !== newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
  }

  const valid = Object.keys(errors).length === 0;
  const payload: ResetPayload | undefined = valid
    ? {
      phone_number: trimmedPhone,
      reset_token: trimmedToken,
      new_password: newPassword,
      confirm_password: confirmPassword,
    }
    : undefined;

  return { valid, errors, payload };
}

export function decodeVoid(_data: unknown): undefined {
  return undefined;
}

export function decodeReset(data: unknown): Record<string, unknown> {
  if (!object(data)) throw new RequestError('malformed');
  return data;
}

export function forgotErrorMessage(error: unknown): { message: string; rateLimited: boolean } {
  if (error instanceof RequestError) {
    if (error.code === '1006' || error.status === 429) {
      return {
        message: 'Bạn đã vượt quá giới hạn 5 lần yêu cầu trong 15 phút. Vui lòng thử lại sau.',
        rateLimited: true,
      };
    }
    if (error.code === '1001' || error.status === 400) {
      return { message: 'Số điện thoại không hợp lệ.', rateLimited: false };
    }
    if (error.kind === 'network' || error.kind === 'timeout') {
      return { message: 'Không thể kết nối. Vui lòng kiểm tra mạng.', rateLimited: false };
    }
  }
  return { message: 'Không thể gửi yêu cầu khôi phục lúc này.', rateLimited: false };
}

export function resetErrorMessage(error: unknown): string {
  if (error instanceof RequestError) {
    if (error.code === '1008' || error.status === 401) {
      return 'Mã khôi phục không đúng hoặc đã hết hạn. Vui lòng nhập lại mã hoặc yêu cầu gửi lại.';
    }
    if (error.code === '1001' || error.status === 400) {
      return 'Vui lòng kiểm tra lại mã khôi phục và mật khẩu mới.';
    }
    if (error.code === '1006' || error.status === 429) {
      return 'Quá nhiều yêu cầu. Vui lòng thử lại sau.';
    }
    if (error.kind === 'network' || error.kind === 'timeout') {
      return 'Không thể kết nối. Vui lòng kiểm tra mạng.';
    }
  }
  return 'Không thể đặt lại mật khẩu lúc này. Vui lòng thử lại.';
}
