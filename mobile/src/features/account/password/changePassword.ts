import { RequestError } from '@/core/http/contracts/decode';

export type ChangePasswordDraft = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export type ChangePasswordProblems = Partial<ChangePasswordDraft>;

export type ChangePasswordPayload = {
  current_password: string;
  new_password: string;
  confirm_password: string;
};

export const emptyChangePasswordDraft: ChangePasswordDraft = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

export function validateChangePassword(draft: ChangePasswordDraft) {
  const errors: ChangePasswordProblems = {};

  if (!draft.currentPassword.trim()) {
    errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.';
  }
  if (!draft.newPassword.trim() || draft.newPassword.length < 8 || draft.newPassword.length > 72) {
    errors.newPassword = 'Mật khẩu mới phải từ 8 đến 72 ký tự.';
  } else if (draft.newPassword === draft.currentPassword) {
    errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }
  if (!draft.confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
  } else if (draft.confirmPassword !== draft.newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
  }

  const dirty = Boolean(draft.currentPassword || draft.newPassword || draft.confirmPassword);
  const valid = Object.keys(errors).length === 0;
  const payload: ChangePasswordPayload | undefined = valid
    ? {
      current_password: draft.currentPassword,
      new_password: draft.newPassword,
      confirm_password: draft.confirmPassword,
    }
    : undefined;

  return { errors, dirty, valid, payload };
}

export function decodeChangePassword(_data: unknown): undefined {
  return undefined;
}

export function changePasswordErrorMessage(error: unknown): string {
  if (error instanceof RequestError) {
    if (error.code === '1007') {
      return 'Mật khẩu hiện tại không đúng.';
    }
    if (error.code === '1001' || error.status === 400) {
      return 'Vui lòng kiểm tra lại thông tin mật khẩu.';
    }
    if (error.code === '1002' || error.status === 401 || error.kind === 'session') {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
    if (error.code === '1006' || error.status === 429) {
      return 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.';
    }
    if (error.kind === 'network' || error.kind === 'timeout') {
      return 'Không thể kết nối. Vui lòng kiểm tra mạng và thử lại.';
    }
  }
  return 'Không thể đổi mật khẩu lúc này. Vui lòng thử lại.';
}
