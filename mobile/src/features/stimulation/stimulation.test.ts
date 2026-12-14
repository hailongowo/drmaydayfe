import { decodeStimulationSession, validateStimulationDraft } from './stimulation';

describe('stimulation test session (P619-P620)', () => {
  test('decodes session with results and omits hidden days when switching Có to Không', () => {
    const session = decodeStimulationSession(101)({
      stimulation_test_session_id: 7,
      exam_id: 101,
      antihistamine_discontinued: true,
      antihistamine_discontinuation_days: 5,
      corticosteroid_discontinued: false,
      corticosteroid_discontinuation_days: null,
      results: [
        {
          stimulation_test_result_id: 1,
          stimulation_test_session_id: 7,
          test_type_id: 2,
          test_type_name: 'Test áp lực',
          result: 'DUONG_TINH',
          numeric_threshold: 4,
          unit: 'kg',
          itch_nrs_score: 6,
          pain_nrs_score: 0,
          burning_nrs_score: 2,
        },
      ],
    });
    expect(session.results).toHaveLength(1);
    expect(session.results[0].painNrsScore).toBe(0);

    const switchedOff = validateStimulationDraft({
      antihistamineDiscontinued: 'false',
      antihistamineDays: '5',
      corticosteroidDiscontinued: 'true',
      corticosteroidDays: '3',
    });
    expect(switchedOff.valid).toBe(true);
    expect(switchedOff.body).toEqual({
      antihistamine_discontinued: false,
      corticosteroid_discontinued: true,
      corticosteroid_discontinuation_days: 3,
    });
    expect(switchedOff.body).not.toHaveProperty('antihistamine_discontinuation_days');
  });
});
