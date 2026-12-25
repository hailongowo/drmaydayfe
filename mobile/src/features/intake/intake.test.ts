import {
  buildAnswerItems,
  chronicSubgroupGuidance,
  classifyBranch,
  decodeFormRecordCreated,
  decodeTemplateTree,
  evaluateStep3Risk,
  validateSectionAnswers,
  visibleQuestionIds,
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

  test('validates required visible questions and emits empty clear payload for hidden conditional answers', () => {
    const tree = decodeTemplateTree({
      code_template: 'CAP_TU_KHAI',
      name: 'Phiếu tự khai',
      sections: [
        {
          section_id: 1,
          title: 'Phần 1',
          order: 1,
          is_required: true,
          filled_by: 'patient',
          questions: [
            {
              question_id: 'Q1',
              section_id: 1,
              question_text: 'Có dùng thuốc?',
              type_question: 'radio',
              order: 1,
              is_required: true,
              options: [
                { id: 1, option_text: 'Có', option_value: 'co', order: 1 },
                { id: 2, option_text: 'Không', option_value: 'khong', order: 2 },
              ],
            },
            {
              question_id: 'Q2',
              section_id: 1,
              question_text: 'Tên thuốc',
              type_question: 'text',
              order: 2,
              is_required: true,
              parent_question_id: 'Q1',
              show_if_answer: { value: 'co' },
              options: [],
            },
          ],
        },
      ],
    });

    const emptyErrs = validateSectionAnswers(
      tree.sections[0].questions,
      {},
      visibleQuestionIds(tree.sections, {}),
    );
    expect(emptyErrs.Q1).toBeTruthy();
    expect(emptyErrs.Q2).toBeUndefined();

    const vals = { Q1: { optionId: 2 }, Q2: { text: 'Old drug' } };
    const vis = visibleQuestionIds(tree.sections, vals);
    expect(vis.has('Q2')).toBe(false);
    expect(validateSectionAnswers(tree.sections[0].questions, vals, vis)).toEqual({});
    expect(buildAnswerItems(tree.sections[0].questions, vals, vis, { Q2: 99 })).toEqual([
      { question_id: 'Q1', question_option_id: 2 },
      { question_id: 'Q2' },
    ]);
  });

  test('filters group_questions, strips answer_text when hasTextInput=false, and clears visible optional answers', () => {
    const tree = decodeTemplateTree({
      code_template: 'CAP_TU_KHAI',
      name: 'Phiếu tự khai',
      sections: [
        {
          section_id: 1,
          title: 'Phần 1',
          order: 1,
          is_required: false,
          filled_by: 'patient',
          questions: [
            {
              question_id: 'GRP_1',
              section_id: 1,
              question_text: 'Nhóm câu hỏi',
              type_question: 'group_questions',
              order: 1,
              is_required: false,
              options: [],
            },
            {
              question_id: 'Q_RADIO',
              section_id: 1,
              question_text: 'Chọn một',
              type_question: 'radio',
              order: 2,
              is_required: false,
              options: [
                { id: 1, option_text: 'Bình thường', option_value: 'bt', order: 1, has_text_input: false },
                { id: 2, option_text: 'Khác', option_value: 'khac', order: 2, has_text_input: true },
              ],
            },
            {
              question_id: 'Q_OPT_TEXT',
              section_id: 1,
              question_text: 'Ghi chú tùy chọn',
              type_question: 'text',
              order: 3,
              is_required: false,
              options: [],
            },
          ],
        },
      ],
    });

    expect(tree.sections[0].questions.map(q => q.questionId)).toEqual(['Q_RADIO', 'Q_OPT_TEXT']);

    const vis = visibleQuestionIds(tree.sections, {});
    // Switching from option 2 (hasTextInput=true) to option 1 (hasTextInput=false) must NOT send stale text;
    // clearing previously saved Q_OPT_TEXT must emit `{ question_id: 'Q_OPT_TEXT' }`.
    const items = buildAnswerItems(
      tree.sections[0].questions,
      {
        Q_RADIO: { optionId: 1, text: 'Stale extra text' },
        Q_OPT_TEXT: { text: '   ' },
      },
      vis,
      { Q_OPT_TEXT: 55 },
    );
    expect(items).toEqual([
      { question_id: 'Q_RADIO', question_option_id: 1 },
      { question_id: 'Q_OPT_TEXT' },
    ]);
  });
});
