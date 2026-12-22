import { describe, expect, it } from 'vitest';

import { decodeDoctorSession, normalizeRole, RoleRejectedError } from './auth';

describe('doctor web auth decoder', () => {
  const basePayload = {
    access_token: 'access-123',
    refresh_token: 'refresh-456',
    expires_in: 3600,
    refresh_expires_in: 86400,
    user: {
      user_id: 10,
      person_id: 20,
      username: 'bs_anh',
      full_name: 'BS. Lê Minh Anh',
      phone_number: '0912345678',
      role_name: 'BAC_SI',
      is_active: true,
    },
  };

  it('normalizes Vietnamese and English doctor roles', () => {
    expect(normalizeRole('BAC_SI')).toBe('DOCTOR');
    expect(normalizeRole('ROLE_DOCTOR')).toBe('DOCTOR');
    expect(normalizeRole('BENH_NHAN')).toBe('PATIENT');
  });

  it('decodes active doctor session', () => {
    const session = decodeDoctorSession(basePayload);
    expect(session.user.roleName).toBe('DOCTOR');
    expect(session.user.personId).toBe(20);
  });

  it('rejects patient accounts on Doctor Web App', () => {
    const patientPayload = {
      ...basePayload,
      user: { ...basePayload.user, role_name: 'BENH_NHAN' },
    };
    expect(() => decodeDoctorSession(patientPayload)).toThrow(RoleRejectedError);
  });
});
