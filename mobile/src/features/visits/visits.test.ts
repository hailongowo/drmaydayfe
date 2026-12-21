import { RequestError } from '@/core/http/contracts/decode';

import {
  decodeExamDetail,
  decodeExamHistoryList,
  parseDecimalNumber,
  validateVisitCreate,
  validateVisitUpdate,
} from './visits';

describe('visits decoders & validation (P614-P617)', () => {
  const historyWire = [
    {
      record_id: 10,
      record_type: 'MAN',
      exam_id: 101,
      visit_number: 1,
      exam_date: '2026-12-10',
      doctor_id: 5,
      follow_up_date: '2026-12-20',
    },
    {
      record_id: 20,
      record_type: 'CAP',
      exam_id: 102,
      visit_number: 1,
      exam_date: '2026-12-10',
      doctor_id: 5,
      follow_up_date: null,
    },
  ];

  test('filters by record_id for W and keeps distinct exams on same day for H', () => {
    expect(decodeExamHistoryList()(historyWire)).toHaveLength(2);
    const onlyMan = decodeExamHistoryList(10)(historyWire);
    expect(onlyMan).toHaveLength(1);
    expect(onlyMan[0].examId).toBe(101);
  });

  test('rejects detail when record_id mismatches', () => {
    const wire = {
      exam_id: 101,
      record_id: 10,
      record_type: 'MAN',
      visit_number: 1,
      exam_date: '2026-12-10',
      has_fever: true,
      fever_temperature_c: 38.5,
      serum_sample_collected: false,
      follow_up_date: '2026-12-20',
      visit_summary: 'Ổn',
      next_visit_plan: null,
      instructions: 'Uống thuốc đều',
      doctor: { doctor_id: 5, doctor_name: 'BS A' },
      clinic: null,
    };
    expect(decodeExamDetail(10)(wire).examId).toBe(101);
    expect(() => decodeExamDetail(99)(wire)).toThrow(RequestError);
  });

  test('validates fever temperature and follow-up date on create & blocks KT10 fever clear on update', () => {
    expect(parseDecimalNumber('38,5')).toBe(38.5);
    const badCreate = validateVisitCreate(10, {
      examDate: '2026-12-14',
      serumSampleCollected: '',
      hasFever: 'true',
      feverTemperatureC: '',
      followUpDate: '2026-12-10',
      visitSummary: '',
      nextVisitPlan: '',
      instructions: '',
    });
    expect(badCreate.valid).toBe(false);
    expect(badCreate.errors.feverTemperatureC).toBeTruthy();
    expect(badCreate.errors.followUpDate).toBeTruthy();

    const detail = decodeExamDetail(10)({
      exam_id: 101,
      record_id: 10,
      record_type: 'MAN',
      visit_number: 1,
      exam_date: '2026-12-10',
      has_fever: true,
      fever_temperature_c: 38.5,
      serum_sample_collected: false,
      follow_up_date: '2026-12-20',
      visit_summary: null,
      next_visit_plan: null,
      instructions: null,
    });
    const blockedClear = validateVisitUpdate(detail, {
      examDate: '2026-12-10',
      serumSampleCollected: 'false',
      hasFever: 'false',
      feverTemperatureC: '',
      followUpDate: '2026-12-25',
      visitSummary: '',
      nextVisitPlan: '',
      instructions: '',
    });
    expect(blockedClear.valid).toBe(false);
    expect(blockedClear.errors.hasFever).toMatch(/chưa thể tắt mục sốt/);
  });

  test('accepts additive exam status and null doctor/clinic from backend 7455608', () => {
    const history = decodeExamHistoryList()([
      {
        record_id: 10,
        record_type: 'MAN',
        exam_id: 103,
        visit_number: 2,
        exam_date: '2026-12-20',
        doctor_id: null,
        doctor: null,
        clinic: null,
        follow_up_date: null,
        status: 'draft',
      },
    ]);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ examId: 103, doctorId: null, doctor: null, clinic: null });

    const detail = decodeExamDetail(10)({
      exam_id: 103,
      record_id: 10,
      record_type: 'MAN',
      visit_number: 2,
      exam_date: '2026-12-20',
      doctor_id: null,
      doctor: null,
      clinic: null,
      status: 'completed',
    });
    expect(detail).toMatchObject({ examId: 103, doctorId: null, doctor: null, clinic: null });
  });
});
