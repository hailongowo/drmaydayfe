import {
  decodeAas7List,
  decodeAas7WriteResponse,
  sumRecent7DaysAas,
  validateAas7Create,
  validateAas7Update,
} from './aas7';

test('decodeAas7WriteResponse decodes A135/A137 payload and validates score range', () => {
  const log = decodeAas7WriteResponse({
    aas_id: 10,
    patient_id: 2,
    record_id: 3,
    tracking_date: '2026-12-20',
    has_swelling_episode: true,
    onset_at: '8h - 16h',
    discomfort_level: 2,
    activity_limitation: 1,
    appearance_impact: 2,
    overall_severity: 2,
    daily_aas_score: 7,
    updated_at: '2026-12-20T12:00:00Z',
  });
  expect(log.aasId).toBe(10);
  expect(log.dailyAasScore).toBe(7);
  expect(log.onsetTime).toBe('8h - 16h');

  expect(() =>
    decodeAas7WriteResponse({
      aas_id: 10,
      patient_id: 2,
      tracking_date: '2026-12-20',
      has_swelling_episode: true,
      daily_aas_score: 13,
      updated_at: '2026-12-20T12:00:00Z',
    }),
  ).toThrow('malformed');
});

test('decodeAas7List decodes A136 payload and rejects mismatched patient_id', () => {
  const list = decodeAas7List(2)([
    {
      aas7_score_id: 11,
      patient_id: 2,
      chronic_record_id: 3,
      tracking_date: '2026-12-19',
      has_swelling_episode: false,
      onset_time: null,
      discomfort_level: null,
      activity_limitation: null,
      appearance_impact: null,
      overall_severity: null,
      daily_aas_score: 0,
      updated_at: '2026-12-19T20:00:00Z',
    },
  ]);
  expect(list).toHaveLength(1);
  expect(list[0].aasId).toBe(11);
  expect(list[0].recordId).toBe(3);

  expect(() =>
    decodeAas7List(99)([
      {
        aas7_score_id: 11,
        patient_id: 2,
        tracking_date: '2026-12-19',
        has_swelling_episode: false,
        daily_aas_score: 0,
        updated_at: '2026-12-19T20:00:00Z',
      },
    ]),
  ).toThrow('malformed');
});

test('validateAas7Create supports backfill date, rejects future date, and omits scores when no swelling', () => {
  const noSwelling = validateAas7Create(
    {
      date: '2026-12-19',
      hasSwellingEpisode: 'false',
      onsetAt: '8h - 16h',
      discomfortLevel: '2',
      activityLimitation: '2',
      appearanceImpact: '2',
      overallSeverity: '2',
    },
    '2026-12-20',
    3,
  );
  expect(noSwelling.valid).toBe(true);
  expect(noSwelling.body).toEqual({
    date: '2026-12-19',
    has_swelling_episode: false,
    record_id: 3,
  });

  const future = validateAas7Create(
    {
      date: '2026-12-21',
      hasSwellingEpisode: 'false',
      onsetAt: '',
      discomfortLevel: '',
      activityLimitation: '',
      appearanceImpact: '',
      overallSeverity: '',
    },
    '2026-12-20',
  );
  expect(future.valid).toBe(false);
  expect(future.errors.date).toBeTruthy();

  const missingScores = validateAas7Create(
    {
      date: '2026-12-20',
      hasSwellingEpisode: 'true',
      onsetAt: '8h - 16h',
      discomfortLevel: '1',
      activityLimitation: '',
      appearanceImpact: '2',
      overallSeverity: '1',
    },
    '2026-12-20',
  );
  expect(missingScores.valid).toBe(false);
  expect(missingScores.errors.activityLimitation).toBeTruthy();
});

test('validateAas7Update clears onset_at when switching to false', () => {
  const res = validateAas7Update({
    date: '2026-12-20',
    hasSwellingEpisode: 'false',
    onsetAt: '8h - 16h',
    discomfortLevel: '',
    activityLimitation: '',
    appearanceImpact: '',
    overallSeverity: '',
  });
  expect(res.valid).toBe(true);
  expect(res.body).toEqual({ has_swelling_episode: false, onset_at: '' });
});

test('sumRecent7DaysAas sums only entries within last 7 days', () => {
  const summary = sumRecent7DaysAas(
    [
      {
        aasId: 1,
        patientId: 2,
        recordId: 3,
        trackingDate: '2026-12-20',
        hasSwellingEpisode: true,
        onsetTime: null,
        discomfortLevel: 2,
        activityLimitation: 1,
        appearanceImpact: 1,
        overallSeverity: 1,
        dailyAasScore: 5,
        updatedAt: '2026-12-20T12:00:00Z',
      },
      {
        aasId: 2,
        patientId: 2,
        recordId: 3,
        trackingDate: '2026-12-10',
        hasSwellingEpisode: true,
        onsetTime: null,
        discomfortLevel: 3,
        activityLimitation: 3,
        appearanceImpact: 3,
        overallSeverity: 3,
        dailyAasScore: 12,
        updatedAt: '2026-12-10T12:00:00Z',
      },
    ],
    '2026-12-20',
  );
  expect(summary).toEqual({ total: 5, daysLogged: 1 });
});
