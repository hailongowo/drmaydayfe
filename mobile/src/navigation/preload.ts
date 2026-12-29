import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { decodeAas7List } from '@/features/aas7/aas7';
import { decodePatientProfile, type PatientProfile } from '@/features/account/patient/patient';
import { decodePerson, type Person } from '@/features/account/person/person';
import {
  decodeCycleDetail,
  decodeCycleList,
  decodeEligibility,
  decodeScoreLogList,
  mergeCycleLogsWithPatientScores,
} from '@/features/diary/diary';
import { countUnread, decodeNotificationPage } from '@/features/notifications/notifications';
import { setUnreadNotificationsCount } from '@/features/notifications/unreadStore';
import { decodeRedAlertHistory } from '@/features/triage/redAlertHistory';
import { decodePatientRecordPage } from '@/features/visits/records';
import { decodeExamHistoryList } from '@/features/visits/visits';
import { syncDailyDiaryReminderWithCycle } from '@/platform/notifications/reminders';

export const PRELOAD_MAX_WAIT_MS = 4000;

export type PreloadOptions = {
  maxWaitMs?: number;
  onPersonSynced?: (person: Person) => void;
  onPatientSynced?: (patient: PatientProfile) => void;
};

/**
 * Warms the session QueryCache for all 5 main patient tabs, their sub-tabs,
 * and RedAlertHistory so switching tabs or going offline immediately after login
 * renders cached data without triggering extra network requests.
 */
export async function preloadPatientTabs(
  client: ReturnType<typeof createClient>,
  owner: number,
  options: PreloadOptions = {},
): Promise<void> {
  const maxWaitMs = options.maxWaitMs ?? PRELOAD_MAX_WAIT_MS;
  const ownerId = String(owner);
  const tasks: Promise<unknown>[] = [];

  function track<T>(
    run: () => { promise: Promise<T>; release: () => void },
    onSuccess?: (value: T) => void,
  ): Promise<T | undefined> {
    let q: { promise: Promise<T>; release: () => void };
    try {
      q = run();
    } catch {
      return Promise.resolve(undefined);
    }
    const p = q.promise
      .then(value => {
        onSuccess?.(value);
        return value;
      })
      .catch(() => undefined)
      .finally(() => {
        q.release();
      });
    tasks.push(p);
    return p;
  }

  // Wave 1: all fixed top-level endpoints across Home, Diary (UAS7/AAS7/History), History, Notifications, Account
  track(() => client.get('A12', {}, decodePerson(owner)), person => {
    options.onPersonSynced?.(person);
  });
  track(() => client.get('A10', {}, decodePatientProfile(owner)), patient => {
    options.onPatientSynced?.(patient);
  });

  let eligibilityNoActiveRecord = false;
  const eligTask = (() => {
    let q: ReturnType<typeof client.get<ReturnType<typeof decodeEligibility>>>;
    try {
      q = client.get('A87', {}, decodeEligibility);
    } catch {
      return Promise.resolve(undefined);
    }
    const p = q.promise
      .catch(err => {
        if (err instanceof RequestError && (err.code === '1005' || err.status === 409)) {
          eligibilityNoActiveRecord = true;
        }
        return undefined;
      })
      .finally(() => {
        q.release();
      });
    tasks.push(p);
    return p;
  })();
  track(() => client.get('A88', { path: { patient_id: ownerId } }, decodeCycleList(owner)));
  const scoresTask = track(() => client.get('A89', { path: { patient_id: ownerId } }, decodeScoreLogList));
  track(() => client.get('A136', { path: { patient_id: ownerId } }, decodeAas7List(owner)));
  track(() => client.get('A71', { query: { page: 1 } }, decodePatientRecordPage));
  track(() => client.get('A70', { path: { patient_id: ownerId } }, decodeExamHistoryList()));
  track(() =>
    client.get(
      'A55',
      { query: { patient_id: ownerId, has_anaphylaxis_risk: true } },
      decodeRedAlertHistory,
    ),
  );
  track(() => client.get('A55', { query: {} }, decodeRedAlertHistory));
  track(
    () => client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage),
    page => {
      setUnreadNotificationsCount(owner, countUnread(page.content));
    },
  );

  // Wave 2: active UAS7 cycle detail (depends on A87) and local diary reminder sync
  const activeCycleTask = eligTask.then(async eligibility => {
    if (eligibilityNoActiveRecord) {
      await syncDailyDiaryReminderWithCycle(null).catch(() => { });
      return undefined;
    }
    if (!eligibility) return undefined;
    if (!eligibility.isEligible || !eligibility.activeCycleId) {
      await syncDailyDiaryReminderWithCycle(null).catch(() => { });
      return undefined;
    }
    const rawCycle = await track(() =>
      client.get('A86', { path: { id: eligibility.activeCycleId! } }, decodeCycleDetail(owner)),
    );
    if (!rawCycle) return undefined;
    const allScores = (await scoresTask) ?? [];
    const mergedCycle = mergeCycleLogsWithPatientScores(rawCycle, allScores);
    await syncDailyDiaryReminderWithCycle(
      {
        cycleStatus: mergedCycle.cycleStatus,
        startDate: mergedCycle.startDate,
        endDate: mergedCycle.endDate,
        loggedDates: mergedCycle.logs.map(l => l.scoreDate),
      },
      { scoredToday: eligibility.scoredToday },
    ).catch(() => { });
    return mergedCycle;
  });

  const allWork = Promise.allSettled([...tasks, activeCycleTask]).then(() => undefined);

  if (maxWaitMs <= 0) {
    await allWork;
    return;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<void>(resolve => {
    timer = setTimeout(resolve, maxWaitMs);
  });

  try {
    await Promise.race([allWork, cap]);
  } finally {
    clearTimeout(timer);
  }
}
