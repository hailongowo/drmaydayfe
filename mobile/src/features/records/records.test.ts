import { RequestError } from '@/core/http/contracts/decode';

import {
  buildRecordQuery,
  decodeMedicalRecord,
  decodeMedicalRecordPage,
  validateFamilyHistoryUpdate,
  validateReferralUpdate,
} from './records';

describe('medical records (P610-P612)', () => {
  const wireRecord = {
    record_id: 50,
    patient_id: 12,
    record_type: 'MAN',
    status: 'DANG_DIEU_TRI',
    full_name: 'Trần Văn B',
    referral_diagnosis: 'Mày đay mạn',
    initial_clinic_diagnosis: null,
    onset_duration_weeks: 8,
    first_examination_at: '2026-12-01T08:00:00Z',
    outpatient_treatment_start_date: '2026-12-01',
    outpatient_treatment_end_date: null,
    insurance_treatment_outcome: null,
    family_history: 'Co',
    family_history_details: 'Mẹ bị dị ứng',
    treated_before_first_visit: true,
  };

  test('G22: builds A71 query without page_size and omits empty filters', () => {
    expect(buildRecordQuery({ patientId: ' 12 ', recordType: 'MAN', status: '' }, 1)).toEqual({
      page: 1,
      patient_id: '12',
      record_type: 'MAN',
    });
    expect(buildRecordQuery({ patientId: '', recordType: '', status: '' }, 2)).toEqual({ page: 2 });
  });

  test('decodes MedicalRecordPageResponse and rejects malformed items', () => {
    const page = decodeMedicalRecordPage({
      content: [wireRecord],
      number: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    expect(page.content).toHaveLength(1);
    expect(page.content[0].recordId).toBe(50);
    expect(() => decodeMedicalRecord({ record_id: 0 })).toThrow(RequestError);
  });

  test('G23: referral update only sends changed non-empty fields and blocks clearing saved values', () => {
    const rec = decodeMedicalRecord(wireRecord);
    expect(validateReferralUpdate(rec, 'Mày đay mạn', 'Chẩn đoán mới')).toEqual({
      body: { chan_doan_ban_dau_phong_kham: 'Chẩn đoán mới' },
      dirty: true,
      valid: true,
      clearingBlocked: false,
    });
    expect(validateReferralUpdate(rec, '', '').clearingBlocked).toBe(true);
    expect(validateReferralUpdate(rec, '', '').valid).toBe(false);
  });

  test('G39/KT7: family history requires details when Co and blocks clearing existing details', () => {
    const recWithDetails = decodeMedicalRecord(wireRecord);
    expect(validateFamilyHistoryUpdate(recWithDetails, 'Khong', '').valid).toBe(false);
    expect(validateFamilyHistoryUpdate(recWithDetails, 'Co', '').valid).toBe(false);
    expect(validateFamilyHistoryUpdate(recWithDetails, 'Co', 'Mẹ và anh trai bị dị ứng')).toEqual({
      dirty: true,
      valid: true,
      body: { tien_su_gia_dinh_ghi_ro: 'Mẹ và anh trai bị dị ứng' },
    });

    const recWithoutDetails = decodeMedicalRecord({
      ...wireRecord,
      family_history: null,
      family_history_details: null,
    });
    expect(validateFamilyHistoryUpdate(recWithoutDetails, 'Khong ro', '')).toEqual({
      dirty: true,
      valid: true,
      body: { tien_su_gia_dinh: 'Khong ro' },
    });
  });

  test('accepts additive template_id from backend 7455608', () => {
    expect(decodeMedicalRecord({ ...wireRecord, template_id: 'CAP_TU_KHAI' }).recordId).toBe(50);
    expect(decodeMedicalRecord({ ...wireRecord, template_id: null }).recordId).toBe(50);
  });
});
