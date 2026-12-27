import { describe, expect, it } from 'vitest';

import { allowedRecordStatusTransitions } from '@/shared/dates';

import {
  decodeResponse,
  describeError,
  isDoctorNotAssignedError,
  isSessionReplacedError,
  RequestError,
  SESSION_REPLACED_NOTICE,
} from './decode';

describe('decodeResponse & describeError', () => {
  it('accepts code 1000 with matching status and object payload', () => {
    const res = decodeResponse('A69', 200, { code: '1000', message: 'OK', data: { ok: true } }, d => d);
    expect(res).toEqual({ ok: true });
  });

  it('rejects non-1000 API codes with field errors', () => {
    expect(() =>
      decodeResponse(
        'A03',
        401,
        { code: '1007', message: 'Bad credentials', data: { field_errors: [{ field: 'password', reason: 'invalid' }] } },
        d => d,
      ),
    ).toThrow(RequestError);
  });

  it('maps DrMayDay API error codes to Vietnamese recovery text', () => {
    expect(describeError(new RequestError('api', 401, '1007'))).toContain('Thông tin đăng nhập chưa đúng');
    expect(describeError(new RequestError('api', 403, '1003'))).toContain('không có quyền');
    expect(describeError(new RequestError('network'))).toContain('Lỗi kết nối');
  });

  it('detects single-device session replacement errors (PR #47)', () => {
    const replaced = new RequestError(
      'api',
      401,
      '1002',
      [],
      undefined,
      'Phiên đăng nhập đã hết hiệu lực do tài khoản được đăng nhập trên thiết bị khác hoặc mật khẩu đã thay đổi',
    );
    expect(isSessionReplacedError(replaced)).toBe(true);
    expect(describeError(replaced)).toBe(SESSION_REPLACED_NOTICE);
    expect(isSessionReplacedError(new RequestError('api', 401, '1002', [], undefined, 'Token hết hạn'))).toBe(false);
  });

  it('detects doctor-not-assigned 403 even with generic English backend message and translates to Vietnamese', () => {
    const genericDenied = new RequestError('api', 403, '1003', [], undefined, 'Access is denied');
    expect(isDoctorNotAssignedError(genericDenied)).toBe(true);
    expect(describeError(genericDenied)).toContain('không có quyền chỉnh sửa');

    const notAssigned = new RequestError('api', 403, '1003', [], undefined, 'Bác sĩ chưa được phân công vào hồ sơ');
    expect(isDoctorNotAssignedError(notAssigned)).toBe(true);
    expect(describeError(notAssigned)).toBe('Bác sĩ chưa được phân công vào hồ sơ');

    const badTransition = new RequestError(
      'api',
      409,
      '1005',
      [],
      undefined,
      'Không thể chuyển hồ sơ bệnh án sang trạng thái này',
    );
    expect(describeError(badTransition)).toBe('Không thể chuyển hồ sơ bệnh án sang trạng thái này');
  });

  it('enforces medical record status flow per role (PR #48)', () => {
    expect(allowedRecordStatusTransitions('draft', 'DOCTOR')).toEqual(['draft', 'in_progress', 'cancelled']);
    expect(allowedRecordStatusTransitions('draft', 'ADMIN')).toEqual(['draft', 'pending', 'in_progress', 'cancelled']);
    expect(allowedRecordStatusTransitions('pending', 'DOCTOR')).toEqual(['pending', 'in_progress', 'cancelled']);
    expect(allowedRecordStatusTransitions('in_progress', 'DOCTOR')).toEqual(['in_progress', 'completed', 'cancelled']);
    expect(allowedRecordStatusTransitions('completed', 'DOCTOR')).toEqual(['completed']);
    expect(allowedRecordStatusTransitions('cancelled', 'DOCTOR')).toEqual(['cancelled']);
    expect(allowedRecordStatusTransitions('completed', 'ADMIN')).toEqual(['completed', 'in_progress', 'pending']);
    expect(allowedRecordStatusTransitions('cancelled', 'ADMIN')).toEqual(['cancelled', 'in_progress', 'pending']);
  });
});
