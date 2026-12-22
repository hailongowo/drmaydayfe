import { describe, expect, it } from 'vitest';

import { decodeResponse, describeError, RequestError } from './decode';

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
});
