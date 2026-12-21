import {
  decodeActivityAssessment,
  decodeLabResult,
  decodeProms,
  validatePromsDraft,
} from './clinical';

describe('clinical scores & lab results (F48, F55, F57)', () => {
  test('decodes PROMs, ActivityAssessment and LabResult', () => {
    const proms = decodeProms(20)({
      proms_id: 1,
      exam_id: 20,
      uct_score: 12,
      aect_score: 10,
      dlqi_score: 8,
      cu_q2ol_score: 35.5,
    });
    expect(proms.uctScore).toBe(12);
    expect(proms.cuQ2olScore).toBe(35.5);

    const act = decodeActivityAssessment(20)({
      assessment_id: 2,
      exam_id: 20,
      has_seven_days_data: true,
      uas7_total_without_medication: 28,
      uas7_total_with_regular_medication: 14,
      notes: 'Ổn định hơn',
    });
    expect(act.uas7RegularMed).toBe(14);

    const lab = decodeLabResult(20)({
      lab_result_id: '9',
      record_id: '3',
      exam_id: '20',
      wbc: 7.5,
      crp: 2.1,
      total_ige: 180,
      nlr: 2.0,
      plr: 120,
      autologous_serum_skin_test_result: 'Am tinh',
    });
    expect(lab.totalIge).toBe(180);
    expect(lab.autologousSerumSkinTestResult).toBe('Am tinh');
  });

  test('validates PROMs ranges (UCT 0-16, AECT 0-16, DLQI 0-30, CU-Q2oL 0-100)', () => {
    const bad = validatePromsDraft(20, { uct: '20', aect: '', dlqi: '35', cuQ2ol: '' });
    expect(bad.valid).toBe(false);
    expect(bad.errors).toHaveLength(2);

    const ok = validatePromsDraft(20, { uct: '12', aect: '', dlqi: '6', cuQ2ol: '' });
    expect(ok.valid).toBe(true);
    expect(ok.body).toEqual({ exam_id: 20, uct_score: 12, dlqi_score: 6 });
  });
});
