import {
  buildAnswerItems,
  chronicSubgroupGuidance,
  classifyBranch,
  decodeFormRecordCreated,
  decodeTemplateTree,
  evaluateStep3Risk,
} from './intake';

describe('patient self-intake flow (F40–F43)', () => {
  test('classifies CAP (<6w) vs MAN (>=6w) accurately', () => {
    expect(classifyBranch({ manifestation: 'wheals', overSixWeeks: 'lt6w', whealDuration: '1_24h' })).toBe('CAP');
    expect(classifyBranch({ manifestation: 'both', overSixWeeks: 'gte6w', whealDuration: '1_24h' })).toBe('MAN');
    expect(classifyBranch({ manifestation: '', overSixWeeks: 'lt6w', whealDuration: '' })).toBeNull();
  });

  test('evaluates Step 3 high-risk factors with explicit clinical reasons', () => {
    const low = evaluateStep3Risk(
      { manifestation: 'wheals', overSixWeeks: 'lt6w', whealDuration: '1_24h' },
      {
        suspectedFood: 'Tôm',
        suspectedDrug: '',
        suspectedInsect: '',
        suspectedOther: '',
        previousSimilarReaction: 'Khong',
        anaphylaxisHistory: 'none',
        anaphylaxisDetails: '',
        underlyingConditions: ['allergic_rhinitis'],
      },
    );
    expect(low.highRisk).toBe(false);
    expect(low.reasons).toHaveLength(0);

    const high = evaluateStep3Risk(
      { manifestation: 'both', overSixWeeks: 'lt6w', whealDuration: 'gt24h' },
      {
        suspectedFood: '',
        suspectedDrug: 'NSAIDs',
        suspectedInsect: '',
        suspectedOther: '',
        previousSimilarReaction: 'Co',
        anaphylaxisHistory: 'anaphylaxis',
        anaphylaxisDetails: 'Phù thanh quản năm 2024',
        underlyingConditions: ['asthma', 'cardiovascular'],
      },
    );
    expect(high.highRisk).toBe(true);
    expect(high.reasons.length).toBeGreaterThanOrEqual(4);
  });

  test('provides subgroup guidance for chronic urticaria', () => {
    expect(chronicSubgroupGuidance('angioedema').scales).toContain('sưng phù');
    expect(chronicSubgroupGuidance('both').scales).toContain('sẩn phù');
    expect(chronicSubgroupGuidance('both').scales).toContain('sưng phù');
  });

  test('decodes CAP_TU_KHAI template tree and builds answer payload', () => {
    const tree = decodeTemplateTree({
      code_template: 'CAP_TU_KHAI',
      name: 'Phiếu tự khai mày đay cấp',
      sections: [
        {
          section_id: 1,
          title: 'A.1 Thời gian diễn biến',
          order: 1,
          is_required: true,
          filled_by: 'patient',
          questions: [
            {
              question_id: 'A1_Q1',
              section_id: 1,
              question_text: 'Triệu chứng xuất hiện từ khi nào?',
              type_question: 'text',
              order: 1,
              is_required: true,
              options: [],
            },
            {
              question_id: 'A2_Q1',
              section_id: 1,
              question_text: 'Biểu hiện tại da',
              type_question: 'single_choice',
              order: 2,
              is_required: false,
              options: [
                { id: 10, option_text: 'Sẩn phù lan rộng', option_value: 'san_phu', order: 1 },
              ],
            },
          ],
        },
      ],
    });
    expect(tree.sections).toHaveLength(1);
    const items = buildAnswerItems(tree.sections[0].questions, {
      A1_Q1: { text: '2 ngày trước' },
      A2_Q1: { optionId: 10 },
    });
    expect(items).toEqual([
      { question_id: 'A1_Q1', answer_text: '2 ngày trước' },
      { question_id: 'A2_Q1', question_option_id: 10 },
    ]);

    const rec = decodeFormRecordCreated({
      medical_record_id: 42,
      patient_id: 7,
      record_type: 'CAP',
      template_id: 'CAP_TU_KHAI',
      status: 'draft',
    });
    expect(rec.medicalRecordId).toBe(42);
  });
});
