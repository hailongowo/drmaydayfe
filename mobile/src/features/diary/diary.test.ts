import { RequestError } from '@/core/http/contracts/decode';

import { decodeCycleDetail, decodeEligibility, decodeScoreLog, decodeUpdatedScore } from './diary';

describe('UAS7 diary decoders', () => {
  test('decodes eligibility with nulls and active IDs', () => {
    expect(
      decodeEligibility({
        is_eligible: false,
        active_record_id: null,
        active_cycle_id: null,
        current_day_in_cycle: null,
        scored_today: false,
        today_score_id: null,
      }),
    ).toEqual({
      isEligible: false,
      activeRecordId: null,
      activeCycleId: null,
      currentDayInCycle: null,
      scoredToday: false,
      todayScoreId: null,
    });

    expect(
      decodeEligibility({
        is_eligible: true,
        active_record_id: '15',
        active_cycle_id: '22',
        current_day_in_cycle: 3,
        scored_today: true,
        today_score_id: '88',
      }),
    ).toMatchObject({
      isEligible: true,
      activeRecordId: '15',
      activeCycleId: '22',
      currentDayInCycle: 3,
      scoredToday: true,
      todayScoreId: '88',
    });
  });

  test('decodes cycle detail, detects duplicate days, and preserves 0 scores', () => {
    const cycle = decodeCycleDetail(10)({
      cycle_id: '22',
      patient_id: '10',
      start_date: '2026-12-10',
      end_date: '2026-12-16',
      cycle_status: 'DANG_THEO_DOI',
      eligible_day_count: 1,
      logs: [
        {
          uas7_id: '88',
          record_id: '15',
          cycle_id: '22',
          hss_score: 0,
          iss_score: 0,
          total_score: 0,
          score_date: '2026-12-10',
          cycle_day_number: 1,
          daily_status: 'HOP_LE',
        },
      ],
    });
    expect(cycle.hasDuplicateDays).toBe(false);
    expect(cycle.logs[0].totalScore).toBe(0);
    expect(() => decodeCycleDetail(99)({ ...cycle, cycle_id: '22', patient_id: '10', start_date: '2026-12-10', end_date: '2026-12-16', cycle_status: 'DANG_THEO_DOI', eligible_day_count: 0, logs: [] })).toThrow(RequestError);
  });

  test('decodes A85 create and A91 update responses with distinct field names', () => {
    expect(
      decodeScoreLog({
        uas7_id: '90',
        record_id: '15',
        cycle_id: '22',
        hss_score: 0,
        iss_score: 0,
        total_score: 0,
        score_date: '2026-12-14',
        cycle_day_number: 2,
        daily_status: 'HOP_LE',
      }).totalScore,
    ).toBe(0);

    expect(
      decodeUpdatedScore({
        uas7_score_id: 90,
        cycle_id: 22,
        chronic_record_id: 15,
        patient_id: 10,
        score_date: '2026-12-14',
        cycle_day_number: 2,
        hss_score: 1,
        iss_score: 2,
        daily_uas_score: 3,
        daily_status: 'HOP_LE',
      }),
    ).toMatchObject({ uas7ScoreId: 90, dailyUasScore: 3 });
  });
});
