import { RequestError } from '@/core/http/contracts/decode';
import { formatDateTimeVn, formatIsoDurationVn, formatNumberVn } from '@/shared/utils/dates';

import { formatRecordSectionRows, normalizeClinicalValueVn } from './records';
import {
  decodeExamDetail,
  decodeExamHistoryList,
  examSessionTypeLabel,
  formatClinicalFindingsRows,
  parseDecimalNumber,
  testResultLabel,
  testUnitLabel,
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

  test('localizes all medical record section labels, skips internal IDs, and normalizes Vietnamese values', () => {
    const diagnosisRows = formatRecordSectionRows({
      record_id: 6,
      record_type: 'MAN',
      primary_diagnosis: 'Phu mach don thuan',
      csu_subtype: 'Chong lap Type I + Type IIb',
      dermographism: true,
      cold_urticaria: false,
      disease_course_manifestation: 'Chi san phu',
    });
    expect(diagnosisRows).toEqual([
      { label: 'Chẩn đoán chính', value: 'Phù mạch đơn thuần' },
      { label: 'Phân nhóm CSU', value: 'Chồng lấp Type I + Type IIb' },
      { label: 'Chứng da vẽ nổi', value: 'Có' },
      { label: 'Mày đay do lạnh', value: 'Không' },
      { label: 'Biểu hiện quá trình bệnh', value: 'Chỉ sẩn phù' },
    ]);

    const selfHistoryRows = formatRecordSectionRows({
      record_id: 6,
      personal_history_id: 99,
      atopic_history: 'CO',
      allergy_history: 'KHONG_RO',
      thyroid_disease_history: true,
      drug_allergy: true,
      drug_allergy_details: 'Penicillin',
    });
    expect(selfHistoryRows).toEqual([
      { label: 'Tiền sử cơ địa dị ứng', value: 'Có' },
      { label: 'Tiền sử dị ứng', value: 'Không rõ' },
      { label: 'Tiền sử bệnh tuyến giáp', value: 'Có' },
      { label: 'Dị ứng thuốc', value: 'Có' },
      { label: 'Chi tiết dị ứng thuốc', value: 'Penicillin' },
    ]);

    const allergyRows = formatRecordSectionRows({
      record_id: 6,
      allergy_context_id: 12,
      suspected_medication: 'NSAID',
      medication_exposure_duration: 1.5,
      previous_medication_reaction: true,
      other_suspected_trigger: 'Phấn hoa',
    });
    expect(allergyRows).toEqual([
      { label: 'Thuốc nghi ngờ', value: 'NSAID' },
      { label: 'Thời gian từ khi dùng thuốc đến khởi phát', value: '1,5' },
      { label: 'Từng phản ứng với thuốc này', value: 'Có' },
      { label: 'Tác nhân nghi ngờ khác', value: 'Phấn hoa' },
    ]);

    const prevRows = formatRecordSectionRows({
      record_id: 6,
      previous_episode_history_id: 15,
      had_similar_previous_episodes: true,
      age_at_onset: 28,
      previous_hospitalization: 'Khong',
      time_since_last_episode: 3.5,
    });
    expect(prevRows).toEqual([
      { label: 'Từng có đợt bệnh tương tự', value: 'Có' },
      { label: 'Tuổi khởi phát', value: '28' },
      { label: 'Từng nhập viện', value: 'Không' },
      { label: 'Thời gian từ đợt gần nhất', value: '3,5' },
    ]);

    const infectionRows = formatRecordSectionRows({
      record_id: 6,
      infection_status_id: 18,
      cough: true,
      sore_throat: false,
      respiratory_symptom_duration: 2.5,
    });
    expect(infectionRows).toEqual([
      { label: 'Ho', value: 'Có' },
      { label: 'Đau họng', value: 'Không' },
      { label: 'Thời gian triệu chứng hô hấp', value: '2,5' },
    ]);

    expect(normalizeClinicalValueVn('Khoi benh')).toBe('Khỏi bệnh');
    expect(normalizeClinicalValueVn('Khong ro')).toBe('Không rõ');
    expect(normalizeClinicalValueVn('2026-12-20')).toBe('20/12/2026');
    expect(normalizeClinicalValueVn('PT2H30M')).toBe('2 giờ 30 phút');
  });

  test('localizes chronic exam findings, test results/units, date-only formatDateTimeVn, and Vietnamese decimals', () => {
    const findings = formatClinicalFindingsRows({
      exam_id: 101,
      record_type: 'MAN',
      angioedema_side: 'Hai bên',
      spontaneous_urticaria_duration_weeks: 12.5,
      angioedema_within_last_week: true,
    });
    expect(findings).toEqual([
      { label: 'Vị trí bên phù mạch', value: 'Hai bên' },
      { label: 'Thời gian mày đay tự phát (tuần)', value: '12,5' },
      { label: 'Có phù mạch trong tuần qua', value: 'Có' },
    ]);

    expect(examSessionTypeLabel('LAN_DAU')).toBe('Khám lần đầu');
    expect(examSessionTypeLabel('TAI_KHAM')).toBe('Tái khám');
    expect(testResultLabel('Duong tinh')).toBe('Dương tính');
    expect(testResultLabel('Am tinh')).toBe('Âm tính');
    expect(testUnitLabel('phut')).toBe('phút');
    expect(testUnitLabel('diem')).toBe('điểm');

    expect(formatDateTimeVn('2026-12-28')).toBe('28/12/2026');
    expect(formatNumberVn(38.5)).toBe('38,5');
    expect(formatNumberVn(3.5, 1)).toBe('3,5');
    expect(formatIsoDurationVn('P1DT2H')).toBe('1 ngày 2 giờ');
  });
});
