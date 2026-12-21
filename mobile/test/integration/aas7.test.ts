import { readEnvironment } from '@/core/config/environment';
import { createSession } from '@/core/session/coordinator';
import { decodeAas7List, decodeAas7WriteResponse } from '@/features/aas7/aas7';
import { refresh } from '@/features/auth/api/refresh';
import { login, revoke } from '@/features/auth/api/session';
import { calendarDay } from '@/shared/forms/values';

const docId = process.env.DR_TEST_LOGIN;
const docPass = process.env.DR_TEST_PASSWORD;
const patId = process.env.DR_TEST_PATIENT_LOGIN;
const patPass = process.env.DR_TEST_PATIENT_PASSWORD;
const canRun = Boolean(docId && docPass && patId && patPass && process.env.DR_TEST_PROFILE_WRITES === 'isolated');

function makeSession() {
  const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
  if (!env.origin || env.name !== 'development' || env.origin !== process.env.TEST_API_ORIGIN) {
    throw Error('Explicit QA environment required');
  }
  const session = createSession(
    env,
    { read: async () => undefined, save: async () => { }, clear: async () => { } },
    token => refresh(env, token),
  );
  return { env, session };
}

(canRun ? describe : describe.skip)('AAS7 real Java QA integration (A135-A137)', () => {
  test('Patient creates/updates AAS7 and Doctor reads patient AAS7 list', async () => {
    const { env, session: patSession } = makeSession();
    await patSession.restore();
    const patLogin = await login(patSession.client, patId!, patPass!);
    await patSession.start(patLogin, patSession.snapshot().generation);
    const patientPersonId = patLogin.user.person_id;

    // Read existing AAS7 list (A136)
    const listQuery = patSession.client.get(
      'A136',
      { path: { patient_id: String(patientPersonId) } },
      decodeAas7List(patientPersonId),
    );
    const existing = await listQuery.promise;
    listQuery.release();

    const today = calendarDay(new Date());
    const todayLog = existing.find(l => l.trackingDate === today);

    let aasId: number;
    if (!todayLog) {
      const created = await patSession.client.write(
        'A135',
        {
          body: {
            date: today,
            has_swelling_episode: true,
            onset_at: '8h - 16h',
            discomfort_level: 1,
            activity_limitation: 1,
            appearance_impact: 1,
            overall_severity: 1,
          },
        },
        decodeAas7WriteResponse,
      );
      expect(created.dailyAasScore).toBe(4);
      aasId = created.aasId;
    } else {
      aasId = todayLog.aasId;
    }

    // Update via A137
    const updated = await patSession.client.write(
      'A137',
      {
        path: { aas7_score_id: String(aasId) },
        body: {
          has_swelling_episode: true,
          onset_at: '16h - 0h',
          discomfort_level: 2,
          activity_limitation: 1,
          appearance_impact: 1,
          overall_severity: 1,
        },
      },
      decodeAas7WriteResponse,
    );
    expect(updated.dailyAasScore).toBe(5);

    await patSession.logout(value => revoke(env, value));

    // Doctor reads patient AAS7 list (A136)
    const { session: docSession } = makeSession();
    await docSession.restore();
    const docLogin = await login(docSession.client, docId!, docPass!);
    await docSession.start(docLogin, docSession.snapshot().generation);

    const docListQuery = docSession.client.get(
      'A136',
      { path: { patient_id: String(patientPersonId) } },
      decodeAas7List(patientPersonId),
    );
    const docLogs = await docListQuery.promise;
    docListQuery.release();
    expect(docLogs.some(l => l.aasId === aasId && l.dailyAasScore === 5)).toBe(true);

    await docSession.logout(value => revoke(env, value));
  });
});
