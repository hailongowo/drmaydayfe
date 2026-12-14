import { RequestError } from '@/core/http/contracts/decode';

import {
  decodeReset,
  forgotErrorMessage,
  resetErrorMessage,
  validateRecoveryPhone,
  validateResetForm,
} from './recovery';

describe('recovery validation & decoder', () => {
  test('validates 10-digit phone starting with 0', () => {
    expect(validateRecoveryPhone('0912345678')).toEqual({
      valid: true,
      payload: { phone_number: '0912345678' },
    });
    expect(validateRecoveryPhone('1912345678').valid).toBe(false);
    expect(validateRecoveryPhone('091234567').valid).toBe(false);
  });

  test('preserves leading zeros in reset_token and validates passwords', () => {
    const ok = validateResetForm('0912345678', '001234', 'NewPass123', 'NewPass123');
    expect(ok.valid).toBe(true);
    expect(ok.payload).toEqual({
      phone_number: '0912345678',
      reset_token: '001234',
      new_password: 'NewPass123',
      confirm_password: 'NewPass123',
    });

    const bad = validateResetForm('0912345678', '   ', 'short', 'other');
    expect(bad.valid).toBe(false);
    expect(bad.errors.resetToken).toBeTruthy();
    expect(bad.errors.newPassword).toBeTruthy();
    expect(bad.errors.confirmPassword).toBeTruthy();
  });

  test('decodes reset object and maps 1006 / 1008 errors', () => {
    expect(decodeReset({ status: 'ok' })).toEqual({ status: 'ok' });
    expect(() => decodeReset(null)).toThrow(RequestError);

    expect(forgotErrorMessage(new RequestError('api', 429, '1006'))).toEqual({
      message: expect.stringMatching(/giới hạn 5 lần/),
      rateLimited: true,
    });
    expect(resetErrorMessage(new RequestError('api', 401, '1008'))).toMatch(/không đúng hoặc đã hết hạn/);
  });
});
