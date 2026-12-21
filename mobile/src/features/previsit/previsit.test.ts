import {
  decodePreVisitReport,
  EMPTY_PRE_VISIT_DRAFT,
  validatePreVisitDraft,
} from './previsit';

describe('pre-visit report B.9 (F46)', () => {
  test('decodes valid report and checks expected exam_id', () => {
    const report = decodePreVisitReport(12)({
      report_id: 5,
      exam_id: 12,
      record_id: 3,
      follow_up_date: '2026-12-30',
      medication_adherence: 'dung_khong_deu',
      non_adherence_reasons: ['quen_uong', 'khac'],
      non_adherence_other_reason: 'Đi công tác',
      has_side_effects: true,
      side_effects_description: 'Buồn ngủ nhẹ',
      treatment_response: 'do_nhieu',
      question_for_doctor: 'Có cần giảm liều không?',
      locked: false,
      updated_at: '2026-12-21T10:00:00Z',
    });
    expect(report.reportId).toBe(5);
    expect(report.nonAdherenceReasons).toEqual(['quen_uong', 'khac']);
    expect(report.locked).toBe(false);
    expect(() => decodePreVisitReport(99)({
      report_id: 5, exam_id: 12, record_id: 3, medication_adherence: 'dung_deu',
      has_side_effects: false, treatment_response: 'do_nhieu',
    })).toThrow('malformed');
  });

  test('validates required conditional fields and builds clean payload', () => {
    const empty = validatePreVisitDraft(EMPTY_PRE_VISIT_DRAFT);
    expect(empty.valid).toBe(false);
    expect(empty.errors.length).toBeGreaterThanOrEqual(3);

    const missingOther = validatePreVisitDraft({
      medicationAdherence: 'tu_dung_thuoc',
      nonAdherenceReasons: ['khac'],
      nonAdherenceOtherReason: '',
      hasSideEffects: 'true',
      sideEffectsDescription: '',
      treatmentResponse: 'khong_do',
      questionForDoctor: '',
    });
    expect(missingOther.valid).toBe(false);
    expect(missingOther.errors).toHaveLength(2);

    const regularOk = validatePreVisitDraft({
      medicationAdherence: 'dung_deu',
      nonAdherenceReasons: ['quen_uong'],
      nonAdherenceOtherReason: 'ignored',
      hasSideEffects: 'false',
      sideEffectsDescription: 'ignored',
      treatmentResponse: 'het_trieu_chung',
      questionForDoctor: 'Khi nào ngừng thuốc?',
    });
    expect(regularOk.valid).toBe(true);
    expect(regularOk.body).toEqual({
      medication_adherence: 'dung_deu',
      has_side_effects: false,
      treatment_response: 'het_trieu_chung',
      question_for_doctor: 'Khi nào ngừng thuốc?',
    });
  });
});
