import { RequestError } from '@/core/http/contracts/decode';

import {
  classifyUas7Severity,
  decodeCycleDetail,
  decodeEligibility,
  decodeScoreLog,
  decodeUpdatedScore,
  filterLast28DaysScores,
  getMissingPastDaysInCycle,
  mergeCycleLogsWithPatientScores,
  uas7WeeklySummary,
} from './diary';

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

  test('computes missing past days in active cycle and filters last 28 days of scores', () => {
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
          hss_score: 1,
          iss_score: 1,
          total_score: 2,
          score_date: '2026-12-10',
          cycle_day_number: 1,
          daily_status: 'HOP_LE',
        },
      ],
    });
    expect(getMissingPastDaysInCycle(cycle, '2026-12-13')).toEqual([
      { dayNumber: 2, date: '2026-12-11' },
      { dayNumber: 3, date: '2026-12-12' },
    ]);

    const recent = filterLast28DaysScores(
      [
        { ...cycle.logs[0], uas7Id: '1', scoreDate: '2026-11-01' },
        { ...cycle.logs[0], uas7Id: '2', scoreDate: '2026-12-12' },
        { ...cycle.logs[0], uas7Id: '3', scoreDate: '2026-12-10' },
      ],
      '2026-12-15',
    );
    expect(recent.map(r => r.uas7Id)).toEqual(['3', '2']);
  });

  test('merges BE-14 scores from cancelled cycles into active cycle so backfill opens edit instead of 409', () => {
    const activeCycle = decodeCycleDetail(10)({
      cycle_id: '30',
      patient_id: '10',
      start_date: '2026-12-10',
      end_date: '2026-12-16',
      cycle_status: 'DANG_THEO_DOI',
      eligible_day_count: 0,
      logs: [],
    });
    const prevCycleScore = decodeScoreLog({
      uas7_id: '501',
      record_id: '15',
      cycle_id: '29',
      hss_score: 2,
      iss_score: 1,
      total_score: 3,
      score_date: '2026-12-11',
      cycle_day_number: 1,
      daily_status: 'HOP_LE',
    });

    const merged = mergeCycleLogsWithPatientScores(activeCycle, [prevCycleScore]);
    expect(merged.logs).toHaveLength(1);
    expect(merged.logs[0].uas7Id).toBe('501');
    expect(merged.logs[0].cycleDayNumber).toBe(2);
    expect(merged.eligibleDayCount).toBe(1);
    expect(getMissingPastDaysInCycle(merged, '2026-12-13')).toEqual([
      { dayNumber: 1, date: '2026-12-10' },
      { dayNumber: 3, date: '2026-12-12' },
    ]);
  });

  test('computes UAS7 weekly summary and classifies standard severity bands', () => {
    expect(classifyUas7Severity(0)).toMatchObject({ band: 'none', tone: 'online' });
    expect(classifyUas7Severity(6)).toMatchObject({ band: 'well_controlled', tone: 'online' });
    expect(classifyUas7Severity(15)).toMatchObject({ band: 'mild', tone: 'primary' });
    expect(classifyUas7Severity(27)).toMatchObject({ band: 'moderate', tone: 'primary' });
    expect(classifyUas7Severity(28)).toMatchObject({ band: 'severe', tone: 'danger' });

    const cycle = decodeCycleDetail(10)({
      cycle_id: '40',
      patient_id: '10',
      start_date: '2026-12-10',
      end_date: '2026-12-16',
      cycle_status: 'DANG_THEO_DOI',
      eligible_day_count: 2,
      logs: [
        {
          uas7_id: '1',
          record_id: '15',
          cycle_id: '40',
          hss_score: 2,
          iss_score: 2,
          total_score: 4,
          score_date: '2026-12-10',
          cycle_day_number: 1,
          daily_status: 'HOP_LE',
        },
        {
          uas7_id: '2',
          record_id: '15',
          cycle_id: '40',
          hss_score: 2,
          iss_score: 3,
          total_score: 5,
          score_date: '2026-12-11',
          cycle_day_number: 2,
          daily_status: 'HOP_LE',
        },
      ],
    });
    expect(uas7WeeklySummary(cycle)).toEqual({
      total: 9,
      daysLogged: 2,
      isComplete: false,
      severity: { band: 'mild', label: 'Mức độ nhẹ', tone: 'primary' },
    });
  });
});
