import * as Notifications from 'expo-notifications';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { Aas7Section } from '@/features/aas7/Aas7Section';
import { CycleHistorySection } from '@/features/diary/history/CycleHistorySection';
import { DAILY_DIARY_ID, DAILY_DIARY_PREFIX } from '@/platform/notifications/reminders';

import { DiaryScreen } from './DiaryScreen';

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
  jest.restoreAllMocks();
});

test('DiaryScreen keeps sub-tabs cached across switches and viewable offline without reloading', async () => {
  const client = makeClient();
  let offline = false;

  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async url => {
    if (offline) throw new Error('offline');
    const u = String(url);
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
    if (u.endsWith('/uas7-scores/patient/2')) {
      return ok([]);
    }
    if (u.endsWith('/aas7-scores/patient/2')) {
      return ok([
        {
          aas7_score_id: 1,
          patient_id: 2,
          tracking_date: '2026-12-28',
          has_swelling_episode: false,
          daily_aas_score: 0,
          updated_at: '2026-12-28T08:00:00Z',
        },
      ]);
    }
    if (u.endsWith('/patients/2/uas7-cycles')) {
      return ok([
        {
          cycle_id: '50',
          patient_id: 2,
          start_date: '2026-12-01',
          end_date: '2026-12-07',
          cycle_status: 'HOAN_THANH',
          eligible_day_count: 7,
          uas7_total: 14,
        },
      ]);
    }
    return ok({});
  });

  const view = await render(
    <DiaryScreen
      client={client}
      owner={2}
      aas7Section={<Aas7Section client={client} patientId={2} />}
      historySection={<CycleHistorySection client={client} patientId={2} />}
    />,
  );

  expect(await screen.findByText('Chưa ghi điểm hôm nay')).toBeVisible();
  const afterTodayCalls = fetchSpy.mock.calls.length;
  expect(afterTodayCalls).toBe(3); // A87, A89, A86

  // First visit to Sưng phù loads A136 once
  await fireEvent.press(screen.getByRole('tab', { name: 'Sưng phù' }));
  expect(await screen.findByText('28/12/2026')).toBeVisible();
  expect(fetchSpy.mock.calls.length).toBe(afterTodayCalls + 1);

  // First visit to Lịch sử loads A88 once (A89 is already cached!)
  await fireEvent.press(screen.getByRole('tab', { name: 'Lịch sử' }));
  expect(await screen.findByText('01/12/2026 – 07/12/2026')).toBeVisible();
  const totalLoadedCalls = fetchSpy.mock.calls.length;
  expect(totalLoadedCalls).toBe(afterTodayCalls + 2);

  // Go offline and switch across all 3 sub-tabs repeatedly: ZERO extra fetches and data stays visible
  offline = true;
  await fireEvent.press(screen.getByRole('tab', { name: 'Hôm nay' }));
  expect(screen.getByText('Chưa ghi điểm hôm nay')).toBeVisible();

  await fireEvent.press(screen.getByRole('tab', { name: 'Sưng phù' }));
  expect(screen.getByText('28/12/2026')).toBeVisible();

  await fireEvent.press(screen.getByRole('tab', { name: 'Lịch sử' }));
  expect(screen.getByText('01/12/2026 – 07/12/2026')).toBeVisible();

  expect(fetchSpy).toHaveBeenCalledTimes(totalLoadedCalls);

  await view.unmount();
  client.clear();
});

test('DiaryScreen hides evening reminder and cancels leftover notifications when no active UAS7 cycle exists', async () => {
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
    if (u.endsWith('/uas7-scores/patient/2')) {
      return ok([]);
    }
    return ok({});
  });

  const view = await render(<DiaryScreen client={client} owner={2} />);
  expect(await screen.findByText('Bắt đầu chu kỳ 7 ngày mới')).toBeVisible();
  expect(screen.queryByText('Nhắc ghi nhật ký mỗi tối')).toBeNull();

  await waitFor(() => {
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(DAILY_DIARY_ID);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(`${DAILY_DIARY_PREFIX}2026-12-29`);
  });

  await view.unmount();
  client.clear();
});
