import { RequestError } from '@/core/http/contracts/decode';

import {
  decodeRegister,
  emptyRegisterDraft,
  registerErrorMessage,
  registerFieldProblems,
  validateRegister,
} from './register';

describe('register validation & decoder', () => {
  const validDraft = {
    ...emptyRegisterDraft,
    fullName: '  Nguyễn Văn A  ',
    phoneNumber: '0912345678',
    username: '  nguyenvana  ',
    password: 'Password123',
    confirmPassword: 'Password123',
  };

  test('accepts minimal required fields and omits empty optional fields', () => {
    const result = validateRegister(validDraft, '2026-12-14');
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
    expect(result.payload).toEqual({
      full_name: 'Nguyễn Văn A',
      phone_number: '0912345678',
      username: 'nguyenvana',
      password: 'Password123',
      confirm_password: 'Password123',
    });
  });

  test('includes valid optional fields in snake_case', () => {
    const result = validateRegister({
      ...validDraft,
      birthDate: '1995-05-20',
      gender: 'Nu',
      provinceCity: 'Hà Nội',
      wardCommune: 'Đống Đa',
      streetAddress: '123 Tây Sơn',
    }, '2026-12-14');
    expect(result.valid).toBe(true);
    expect(result.payload).toMatchObject({
      date_of_birth: '1995-05-20',
      gender: 'Nu',
      province_city: 'Hà Nội',
      ward_commune: 'Đống Đa',
      street_address: '123 Tây Sơn',
    });
  });

  test('blocks mismatched confirm password, short password, invalid phone, future date, invalid gender', () => {
    const result = validateRegister({
      ...emptyRegisterDraft,
      fullName: 'A\nB',
      phoneNumber: '09123',
      username: 'a b',
      password: '123',
      confirmPassword: '456',
      birthDate: '2027-01-01',
      gender: 'Khac',
    }, '2026-12-14');
    expect(result.valid).toBe(false);
    expect(result.payload).toBeUndefined();
    expect(result.errors.fullName).toBeTruthy();
    expect(result.errors.phoneNumber).toBeTruthy();
    expect(result.errors.username).toBeTruthy();
    expect(result.errors.password).toBeTruthy();
    expect(result.errors.confirmPassword).toBeTruthy();
    expect(result.errors.birthDate).toBeTruthy();
    expect(result.errors.gender).toBeTruthy();
  });

  test('decodes PATIENT and benh_nhan roles and rejects non-patient or malformed payloads', () => {
    const base = {
      user_id: 101,
      person_id: 202,
      username: 'nguyenvana',
      full_name: 'Nguyễn Văn A',
      phone_number: '0912345678',
      role_name: 'benh_nhan',
      is_active: true,
      created_at: '2026-12-14T10:00:00Z',
    };
    expect(decodeRegister(base)).toEqual({
      userId: 101,
      personId: 202,
      username: 'nguyenvana',
      fullName: 'Nguyễn Văn A',
      phoneNumber: '0912345678',
      role: 'PATIENT',
      isActive: true,
      createdAt: '2026-12-14T10:00:00Z',
    });
    expect(decodeRegister({ ...base, role_name: 'PATIENT' }).role).toBe('PATIENT');
    expect(() => decodeRegister({ ...base, role_name: 'DOCTOR' })).toThrow(RequestError);
    expect(() => decodeRegister({ ...base, user_id: 0 })).toThrow(RequestError);
    expect(() => decodeRegister({ ...base, person_id: Number.MAX_SAFE_INTEGER + 1 })).toThrow(RequestError);
    expect(() => decodeRegister(null)).toThrow(RequestError);
  });

  test('maps field_errors and error codes safely', () => {
    const err1001 = new RequestError('api', 400, '1001', [
      { field: 'phone_number', reason: 'invalid' },
      { field: 'username', reason: 'required' },
    ]);
    expect(registerFieldProblems(err1001)).toEqual({
      phoneNumber: 'Kiểm tra lại giá trị này.',
      username: 'Vui lòng điền thông tin.',
    });
    expect(registerErrorMessage(new RequestError('api', 409, '1005'))).toMatch(/đã được sử dụng/);
    expect(registerErrorMessage(new RequestError('timeout'))).toMatch(/mạng/);
  });
});
