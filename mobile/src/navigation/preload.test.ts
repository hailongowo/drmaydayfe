import * as Notifications from 'expo-notifications';

import { createClient } from '@/core/http/client';
import { DAILY_DIARY_ID, DAILY_DIARY_PREFIX } from '@/platform/notifications/reminders';
import { decodeAas7List } from '@/features/aas7/aas7';
import { decodePatientProfile } from '@/features/account/patient/patient';
import { decodePerson } from '@/features/account/person/person';
import {
  decodeCycleDetail,
  decodeCycleList,
  decodeEligibility,
  decodeScoreLogList,
} from '@/features/diary/diary';
import { decodeNotificationPage } from '@/features/notifications/notifications';
import * as unreadStore from '@/features/notifications/unreadStore';
import { decodeRedAlertHistory } from '@/features/triage/redAlertHistory';
import { decodePatientRecordPage } from '@/features/visits/records';
import { decodeExamHistoryList } from '@/features/visits/visits';

import { preloadPatientTabs } from './preload';

function ok(data: unknown) {
  return { status: 200, json: async () => ({ code: '1000', message: '', data }) } as Response;
}

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'tok', tokenVersion: 1 }),
    refresh: async () => { },
  });
}

afterEach(() => {
  unreadStore.clearUnreadNotificationsCount();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('preloads all 5 main tabs, sub-tabs, active cycle, and red alert history once and serves offline cache hits', async () => {
  const client = makeClient();
  const onPersonSynced = jest.fn();
  const onPatientSynced = jest.fn();
  const setUnreadSpy = jest.spyOn(unreadStore, 'setUnreadNotificationsCount');
  let offline = false;

  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async url => {
    if (offline) throw new Error('offline');
    const u = String(url);
    if (u.endsWith('/profile/person')) {
      return ok({ person_id: 2, full_name: 'Nguyễn Văn A', phone_number: '0900000000', date_of_birth: 1995, gender: 'Nam' });
    }
    if (u.endsWith('/profile/patient')) {
      return ok({ person_id: 2, occupation: 'Cong nhan', ethnicity: 'Kinh' });
    }
    if (u.endsWith('/uas7-scores/eligibility')) {
      return ok({ is_eligible: true, active_record_id: 10, active_cycle_id: 20, scored_today: false, current_day_in_cycle: 2 });
    }
    if (u.endsWith('/uas7-cycles/20')) {
      return ok({
        cycle_id: '20',
        patient_id: 2,
        start_date: '2026-12-27',
        end_date: '2027-01-02',
        cycle_status: 'DANG_THEO_DOI',
        eligible_day_count: 1,
        logs: [],
      });
    }
    if (u.endsWith('/patients/2/uas7-cycles')) {
      return ok([{ cycle_id: '20', patient_id: 2, start_date: '2026-12-27', end_date: '2027-01-02', cycle_status: 'DANG_THEO_DOI', eligible_day_count: 1 }]);
    }
    if (u.endsWith('/uas7-scores/patient/2')) {
      return ok([]);
    }
    if (u.endsWith('/aas7-scores/patient/2')) {
      return ok([]);
    }
    if (u.includes('/medical-records/history')) {
      return ok([]);
    }
    if (u.includes('/medical-records?page=1')) {
      return ok({ content: [{ record_id: 10, patient_id: 2, record_type: 'MAN', status: 'in_progress' }] });
    }
    if (u.includes('/triage/red-alert')) {
      return ok([]);
    }
    if (u.includes('/notifications?page=1&page_size=20')) {
      return ok({
        content: [
          {
            id: 1,
            user_id: 1,
            title: 'Nhắc khám',
            body: 'Nội dung',
            type: 'appointment',
            is_read: false,
            created_at: '2026-12-28T08:00:00Z',
          },
        ],
        page: 1,
        size: 20,
        total_elements: 1,
        total_pages: 1,
      });
    }
    return ok({});
  });

  await preloadPatientTabs(client, 2, { maxWaitMs: 0, onPersonSynced, onPatientSynced });

  const callsAfterPreload = fetchSpy.mock.calls.length;
  expect(callsAfterPreload).toBe(12);
  expect(onPersonSynced).toHaveBeenCalledTimes(1);
  expect(onPatientSynced).toHaveBeenCalledTimes(1);
  expect(setUnreadSpy).toHaveBeenCalledWith(2, 1);

  // Switch offline: every tab & sub-tab endpoint resolves from cache with ZERO additional network calls
  offline = true;
  const reads = [
    client.get('A12', {}, decodePerson(2)),
    client.get('A10', {}, decodePatientProfile(2)),
    client.get('A87', {}, decodeEligibility),
    client.get('A86', { path: { id: '20' } }, decodeCycleDetail(2)),
    client.get('A88', { path: { patient_id: '2' } }, decodeCycleList(2)),
    client.get('A89', { path: { patient_id: '2' } }, decodeScoreLogList),
    client.get('A136', { path: { patient_id: '2' } }, decodeAas7List(2)),
    client.get('A71', { query: { page: 1 } }, decodePatientRecordPage),
    client.get('A70', { path: { patient_id: '2' } }, decodeExamHistoryList()),
    client.get('A55', { query: { patient_id: '2', has_anaphylaxis_risk: true } }, decodeRedAlertHistory),
    client.get('A55', { query: {} }, decodeRedAlertHistory),
    client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage),
  ];

  for (const q of reads) {
    expect(q.cached).toBe(true);
    await expect(q.promise).resolves.toBeDefined();
    q.release();
  }
  expect(fetchSpy).toHaveBeenCalledTimes(callsAfterPreload);

  // Logout wipes all cached entries
  client.clear();
  expect(client.hasCached('A12', {})).toBe(false);
  expect(client.hasCached('A71', { query: { page: 1 } })).toBe(false);
  expect(client.hasCached('N01', { query: { page: 1, page_size: 20 } })).toBe(false);
});

test('preloadPatientTabs never stalls past maxWaitMs and tolerates failing endpoints', async () => {
  jest.useFakeTimers();
  const client = makeClient();

  jest.spyOn(global, 'fetch').mockImplementation(url => {
    if (String(url).endsWith('/profile/person')) {
      return new Promise<Response>(() => { });
    }
    return Promise.reject(new Error('network down'));
  });

  let settled = false;
  const done = preloadPatientTabs(client, 2, { maxWaitMs: 1000 }).then(() => {
    settled = true;
  });

  await jest.advanceTimersByTimeAsync(999);
  expect(settled).toBe(false);

  await jest.advanceTimersByTimeAsync(1);
  await done;
  expect(settled).toBe(true);
  client.clear();
});

test('preloadPatientTabs cancels stale diary reminders when patient has no active UAS7 cycle', async () => {
  jest.clearAllMocks();
  const client = makeClient();
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValue([
    { identifier: `${DAILY_DIARY_PREFIX}2026-12-29`, trigger: { hour: 20, minute: 0 } },
  ]);

  jest.spyOn(global, 'fetch').mockImplementation(async url => {
    const u = String(url);
    if (u.endsWith('/uas7-scores/eligibility')) {
      return ok({ is_eligible: false, active_record_id: 10, active_cycle_id: null, scored_today: false, current_day_in_cycle: null });
    }
    if (u.includes('/notifications')) {
      return ok({ content: [], page: 1, size: 20, total_elements: 0, total_pages: 0 });
    }
    if (u.includes('/medical-records?page=1')) {
      return ok({ content: [] });
    }
    if (u.includes('/patients/2/uas7-cycles') || u.includes('/uas7-scores/patient/2') || u.includes('/aas7-scores/patient/2') || u.includes('/medical-records/history') || u.includes('/triage/red-alert')) {
      return ok([]);
    }
    return ok({});
  });

  await preloadPatientTabs(client, 2, { maxWaitMs: 0 });

  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(DAILY_DIARY_ID);
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(`${DAILY_DIARY_PREFIX}2026-12-29`);
  client.clear();
});
