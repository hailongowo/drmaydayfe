import * as Notifications from 'expo-notifications';

import {
  cancelAllReminders,
  cancelDailyDiaryReminder,
  computeActiveUas7DiarySlots,
  computeFollowUpSlots,
  DAILY_DIARY_ID,
  DAILY_DIARY_PREFIX,
  FOLLOW_UP_PREFIX,
  getDailyDiaryReminderSchedule,
  isActiveUas7Cycle,
  isDailyDiaryReminderActive,
  scheduleDailyDiaryReminder,
  syncDailyDiaryReminderWithCycle,
  syncFollowUpReminders,
  targetRouteForNotification,
} from './reminders';

beforeEach(() => {
  jest.clearAllMocks();
});

test('isActiveUas7Cycle accepts only non-expired DANG_THEO_DOI cycles', () => {
  const now = new Date(2026, 11, 29, 15, 0, 0);
  expect(
    isActiveUas7Cycle(
      { cycleStatus: 'DANG_THEO_DOI', startDate: '2026-12-27', endDate: '2027-01-02' },
      now,
    ),
  ).toBe(true);
  expect(
    isActiveUas7Cycle(
      { cycleStatus: 'HOAN_THANH', startDate: '2026-12-27', endDate: '2027-01-02' },
      now,
    ),
  ).toBe(false);
  expect(
    isActiveUas7Cycle(
      { cycleStatus: 'HUY', startDate: '2026-12-27', endDate: '2027-01-02' },
      now,
    ),
  ).toBe(false);
  expect(
    isActiveUas7Cycle(
      { cycleStatus: 'DANG_THEO_DOI', startDate: '2026-12-20', endDate: '2026-12-26' },
      now,
    ),
  ).toBe(false);
  expect(isActiveUas7Cycle(null, now)).toBe(false);
});

test('computeActiveUas7DiarySlots schedules only future unlogged days inside active cycle', () => {
  const now = new Date(2026, 11, 29, 15, 0, 0);
  const cycle = {
    cycleStatus: 'DANG_THEO_DOI',
    startDate: '2026-12-27',
    endDate: '2027-01-01',
    loggedDates: ['2026-12-27', '2026-12-28', '2026-12-30'],
  };

  const slots = computeActiveUas7DiarySlots(cycle, 20, 0, { now });
  expect(slots.map(s => s.day)).toEqual(['2026-12-29', '2026-12-31', '2027-01-01']);
  expect(slots[0].id).toBe(`${DAILY_DIARY_PREFIX}2026-12-29`);
  expect(slots[0].date.getHours()).toBe(20);
  expect(slots[0].date.getMinutes()).toBe(0);

  // When scoredToday is true, today's slot is skipped
  const afterScoringToday = computeActiveUas7DiarySlots(cycle, 20, 0, { scoredToday: true, now });
  expect(afterScoringToday.map(s => s.day)).toEqual(['2026-12-31', '2027-01-01']);

  // When hour has already passed today (21:00 > 20:00), today is skipped
  const lateNow = new Date(2026, 11, 29, 21, 0, 0);
  const lateSlots = computeActiveUas7DiarySlots(cycle, 20, 0, { now: lateNow });
  expect(lateSlots.map(s => s.day)).toEqual(['2026-12-31', '2027-01-01']);
});

test('computeFollowUpSlots schedules day-before 08:00 and same-day 07:30 for future dates only', () => {
  const now = new Date(2026, 11, 20, 10, 0, 0);
  const slots = computeFollowUpSlots(['2026-12-19', '2026-12-20', '2026-12-22', '2026-12-22', null], now);
  expect(slots).toHaveLength(2);
  expect(slots[0].id).toBe(`${FOLLOW_UP_PREFIX}2026-12-22-prev`);
  expect(slots[0].date.getDate()).toBe(21);
  expect(slots[0].date.getHours()).toBe(8);
  expect(slots[1].id).toBe(`${FOLLOW_UP_PREFIX}2026-12-22-day`);
  expect(slots[1].date.getDate()).toBe(22);
  expect(slots[1].date.getHours()).toBe(7);
  expect(slots[1].date.getMinutes()).toBe(30);
});

test('scheduleDailyDiaryReminder schedules bounded DATE notifications for active UAS7 cycle', async () => {
  const now = new Date(2026, 11, 29, 15, 0, 0);
  const res = await scheduleDailyDiaryReminder(
    { cycleStatus: 'DANG_THEO_DOI', startDate: '2026-12-27', endDate: '2026-12-31', loggedDates: [] },
    20,
    0,
    { now },
  );
  expect(res).toEqual({ ok: true, scheduledCount: 3 });
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      identifier: `${DAILY_DIARY_PREFIX}2026-12-29`,
      content: expect.objectContaining({
        title: 'DrMayDay',
        body: 'Đến giờ ghi nhật ký hằng ngày.',
      }),
      trigger: expect.objectContaining({
        type: Notifications.SchedulableTriggerInputTypes.DATE,
      }),
    }),
  );
});

test('scheduleDailyDiaryReminder refuses and cancels stale reminders when no active UAS7 cycle exists', async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
    { identifier: `${DAILY_DIARY_PREFIX}2026-12-29` },
  ]);
  const res = await scheduleDailyDiaryReminder(null, 20, 0);
  expect(res).toEqual({ ok: false, scheduledCount: 0, reason: 'no_active_cycle' });
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(DAILY_DIARY_ID);
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(`${DAILY_DIARY_PREFIX}2026-12-29`);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('scheduleDailyDiaryReminder returns no_remaining_slots on last day already scored', async () => {
  const now = new Date(2026, 11, 29, 15, 0, 0);
  const res = await scheduleDailyDiaryReminder(
    { cycleStatus: 'DANG_THEO_DOI', startDate: '2026-12-23', endDate: '2026-12-29', loggedDates: [] },
    20,
    0,
    { scoredToday: true, now },
  );
  expect(res).toEqual({ ok: false, scheduledCount: 0, reason: 'no_remaining_slots' });
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('scheduleDailyDiaryReminder returns denied when permission is rejected', async () => {
  const now = new Date(2026, 11, 29, 15, 0, 0);
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, status: 'denied' });
  (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, status: 'denied' });
  const res = await scheduleDailyDiaryReminder(
    { cycleStatus: 'DANG_THEO_DOI', startDate: '2026-12-27', endDate: '2027-01-02' },
    20,
    0,
    { now },
  );
  expect(res).toEqual({ ok: false, scheduledCount: 0, reason: 'denied' });
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('syncDailyDiaryReminderWithCycle cancels leftover reminders when cycle is inactive and reschedules after scoring today', async () => {
  const now = new Date(2026, 11, 29, 15, 0, 0);

  // Case 1: legacy DAILY reminder exists, but no active cycle -> cancel
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock)
    .mockResolvedValueOnce([{ identifier: DAILY_DIARY_ID, trigger: { hour: 21, minute: 0 } }])
    .mockResolvedValueOnce([{ identifier: DAILY_DIARY_ID, trigger: { hour: 21, minute: 0 } }]);

  const cleared = await syncDailyDiaryReminderWithCycle(null, { now });
  expect(cleared).toEqual({ active: false, hour: 21, minute: 0, scheduledCount: 0 });
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(DAILY_DIARY_ID);

  jest.clearAllMocks();

  // Case 2: active cycle with reminder at 21:00, patient just scored today -> drops today and keeps remaining days
  const triggerDate = new Date(2026, 11, 29, 21, 0, 0);
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock)
    .mockResolvedValueOnce([
      { identifier: `${DAILY_DIARY_PREFIX}2026-12-29`, trigger: { date: triggerDate } },
      { identifier: `${DAILY_DIARY_PREFIX}2026-12-30`, trigger: { date: new Date(2026, 11, 30, 21, 0, 0) } },
    ])
    .mockResolvedValueOnce([
      { identifier: `${DAILY_DIARY_PREFIX}2026-12-29`, trigger: { date: triggerDate } },
      { identifier: `${DAILY_DIARY_PREFIX}2026-12-30`, trigger: { date: new Date(2026, 11, 30, 21, 0, 0) } },
    ]);

  const synced = await syncDailyDiaryReminderWithCycle(
    { cycleStatus: 'DANG_THEO_DOI', startDate: '2026-12-27', endDate: '2026-12-30' },
    { scoredToday: true, now },
  );
  expect(synced).toEqual({ active: true, hour: 21, minute: 0, scheduledCount: 1 });
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({ identifier: `${DAILY_DIARY_PREFIX}2026-12-30` }),
  );
});

test('syncFollowUpReminders replaces old follow-up reminders without touching daily diary', async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
    { identifier: `${DAILY_DIARY_PREFIX}2026-12-29` },
    { identifier: `${FOLLOW_UP_PREFIX}2026-12-21-prev` },
  ]);
  const now = new Date(2026, 11, 20, 10, 0, 0);
  const res = await syncFollowUpReminders(['2026-12-25'], now);
  expect(res).toEqual({ ok: true, scheduledCount: 2 });
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(`${FOLLOW_UP_PREFIX}2026-12-21-prev`);
  expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(`${DAILY_DIARY_PREFIX}2026-12-29`);
});

test('cancelDailyDiaryReminder, isDailyDiaryReminderActive, and cancelAllReminders work', async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock)
    .mockResolvedValueOnce([{ identifier: `${DAILY_DIARY_PREFIX}2026-12-29` }])
    .mockResolvedValueOnce([{ identifier: `${DAILY_DIARY_PREFIX}2026-12-29` }]);
  expect(await isDailyDiaryReminderActive()).toBe(true);
  await cancelDailyDiaryReminder();
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(DAILY_DIARY_ID);
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(`${DAILY_DIARY_PREFIX}2026-12-29`);
  await cancelAllReminders();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
});

test('getDailyDiaryReminderSchedule reads scheduled hour and targetRouteForNotification routes correctly', async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
    {
      identifier: `${DAILY_DIARY_PREFIX}2026-12-29`,
      trigger: { value: new Date(2026, 11, 29, 21, 0, 0).getTime() },
    },
  ]);
  expect(await getDailyDiaryReminderSchedule()).toEqual({ active: true, hour: 21, minute: 0, scheduledCount: 1 });
  expect(targetRouteForNotification(DAILY_DIARY_ID)).toBe('J');
  expect(targetRouteForNotification(`${DAILY_DIARY_PREFIX}2026-12-29`)).toBe('J');
  expect(targetRouteForNotification(`${FOLLOW_UP_PREFIX}2026-12-30-prev`)).toBe('H');
  expect(targetRouteForNotification('server-push-123')).toBe('N');
  expect(targetRouteForNotification(undefined)).toBe('N');
});
