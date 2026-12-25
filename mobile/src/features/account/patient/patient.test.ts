import { RequestError } from '@/core/http/contracts/decode';

import {
  decodePatientProfile,
  initialPatientDraft,
  occupationLabel,
  patientChanges,
  patientFieldProblems,
} from './patient';

describe('patient administrative profile', () => {
  const wire = {
    person_id: 42,
    occupation: 'Cong nhan',
    ethnicity: 'Kinh',
    health_insurance_number: 'DN4012345678901',
    health_insurance_valid_until: '2027-12-31',
    emergency_contact_name_and_address: 'Nguyễn Thị B - Hà Nội',
    emergency_contact_phone_number: '0912345678',
  };

  test('decodes valid patient profile and rejects wrong owner', () => {
    const profile = decodePatientProfile(42)(wire);
    expect(profile.personId).toBe(42);
    expect(profile.occupation).toBe('Cong nhan');
    expect(occupationLabel(profile.occupation)).toBe('Công nhân');
    expect(() => decodePatientProfile(99)(wire)).toThrow(RequestError);
    expect(() => decodePatientProfile(42)({ ...wire, occupation: 'Invalid' })).toThrow(RequestError);
  });

  test('computes minimal diff with required person_id and validates fields', () => {
    const profile = decodePatientProfile(42)(wire);
    const draft = initialPatientDraft(profile);
    expect(patientChanges(profile, draft).dirty).toBe(false);

    const updated = patientChanges(profile, { ...draft, occupation: 'Nong dan' });
    expect(updated.dirty).toBe(true);
    expect(updated.valid).toBe(true);
    expect(updated.body).toEqual({ person_id: 42, occupation: 'Nong dan' });

    const badPhone = patientChanges(profile, { ...draft, emergencyContactPhoneNumber: '12345' });
    expect(badPhone.valid).toBe(false);
    expect(badPhone.errors.emergencyContactPhoneNumber).toBeTruthy();

    expect(
      patientFieldProblems(new RequestError('api', 400, '1001', [{ field: 'occupation', reason: 'invalid' }])),
    ).toEqual({ occupation: 'Kiểm tra lại giá trị này.' });
  });

  test('blocks clearing non-clearable BE fields to empty string while allowing ethnicity/contact clear', () => {
    const profile = decodePatientProfile(42)(wire);
    const draft = initialPatientDraft(profile);

    const cleared = patientChanges(profile, {
      ...draft,
      occupation: '',
      healthInsuranceNumber: '   ',
      healthInsuranceValidUntil: '',
      emergencyContactPhoneNumber: '',
    });
    expect(cleared.valid).toBe(false);
    expect(cleared.body).toEqual({ person_id: 42 });
    expect(cleared.errors.occupation).toBeTruthy();
    expect(cleared.errors.healthInsuranceNumber).toBeTruthy();
    expect(cleared.errors.healthInsuranceValidUntil).toBeTruthy();
    expect(cleared.errors.emergencyContactPhoneNumber).toBeTruthy();

    const clearable = patientChanges(profile, {
      ...draft,
      ethnicity: '',
      emergencyContactNameAndAddress: '',
    });
    expect(clearable.valid).toBe(true);
    expect(clearable.body).toEqual({
      person_id: 42,
      ethnicity: '',
      emergency_contact_name_and_address: '',
    });
  });
});
