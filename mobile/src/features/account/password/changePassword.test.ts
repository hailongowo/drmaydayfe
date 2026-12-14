import { RequestError } from '@/core/http/contracts/decode';

import {
  changePasswordErrorMessage,
  emptyChangePasswordDraft,
  validateChangePassword,
} from './changePassword';

describe('changePassword validation & errors', () => {
  test('validates passwords and builds snake_case payload', () => {
    const ok = validateChangePassword({
      currentPassword: 'OldPassword1',
      newPassword: 'NewPassword1',
      confirmPassword: 'NewPassword1',
    });
    expect(ok.valid).toBe(true);
    expect(ok.dirty).toBe(true);
    expect(ok.payload).toEqual({
      current_password: 'OldPassword1',
      new_password: 'NewPassword1',
      confirm_password: 'NewPassword1',
    });
  });

  test('rejects blank, short, same-as-current, and mismatched confirm', () => {
    expect(validateChangePassword(emptyChangePasswordDraft).dirty).toBe(false);
    const same = validateChangePassword({
      currentPassword: 'Password123',
      newPassword: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(same.valid).toBe(false);
    expect(same.errors.newPassword).toMatch(/khác/);

    const mismatch = validateChangePassword({
      currentPassword: 'Password123',
      newPassword: 'NewPassword1',
      confirmPassword: 'OtherPassword1',
    });
    expect(mismatch.valid).toBe(false);
    expect(mismatch.errors.confirmPassword).toMatch(/không khớp/);
  });

  test('maps 1007 specifically to wrong current password', () => {
    expect(changePasswordErrorMessage(new RequestError('api', 401, '1007'))).toBe('Mật khẩu hiện tại không đúng.');
    expect(changePasswordErrorMessage(new RequestError('network'))).toMatch(/mạng/);
  });
});
