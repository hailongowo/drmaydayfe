import * as Notifications from 'expo-notifications';

import {
  cancelAllReminders,
  cancelDailyDiaryReminder,
  computeFollowUpSlots,
  DAILY_DIARY_ID,
  FOLLOW_UP_PREFIX,
  getDailyDiaryReminderSchedule,
  isDailyDiaryReminderActive,
  scheduleDailyDiaryReminder,
  syncFollowUpReminders,
  targetRouteForNotification,
} from './reminders';

beforeEach(() => {
  jest.clearAllMocks();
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

test('scheduleDailyDiaryReminder schedules non-PHI evening notification at 20:00', async () => {
  const res = await scheduleDailyDiaryReminder(20, 0);
  expect(res).toEqual({ ok: true });
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      identifier: DAILY_DIARY_ID,
      content: expect.objectContaining({
        title: 'DrMayDay',
        body: 'Đến giờ ghi nhật ký hằng ngày.',
      }),
    }),
  );
});

test('scheduleDailyDiaryReminder returns denied when permission is rejected', async () => {
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, status: 'denied' });
  (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, status: 'denied' });
  const res = await scheduleDailyDiaryReminder();
  expect(res).toEqual({ ok: false, reason: 'denied' });
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('syncFollowUpReminders replaces old follow-up reminders without touching daily diary', async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
    { identifier: DAILY_DIARY_ID },
    { identifier: `${FOLLOW_UP_PREFIX}2026-12-21-prev` },
  ]);
  const now = new Date(2026, 11, 20, 10, 0, 0);
  const res = await syncFollowUpReminders(['2026-12-25'], now);
  expect(res).toEqual({ ok: true, scheduledCount: 2 });
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(`${FOLLOW_UP_PREFIX}2026-12-21-prev`);
  expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(DAILY_DIARY_ID);
});

test('cancelDailyDiaryReminder, isDailyDiaryReminderActive, and cancelAllReminders work', async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([{ identifier: DAILY_DIARY_ID }]);
  expect(await isDailyDiaryReminderActive()).toBe(true);
  await cancelDailyDiaryReminder();
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(DAILY_DIARY_ID);
  await cancelAllReminders();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
});

test('getDailyDiaryReminderSchedule reads scheduled hour and targetRouteForNotification routes correctly', async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
    { identifier: DAILY_DIARY_ID, trigger: { hour: 21, minute: 0 } },
  ]);
  expect(await getDailyDiaryReminderSchedule()).toEqual({ active: true, hour: 21, minute: 0 });
  expect(targetRouteForNotification(DAILY_DIARY_ID)).toBe('J');
  expect(targetRouteForNotification(`${FOLLOW_UP_PREFIX}2026-12-30-prev`)).toBe('H');
  expect(targetRouteForNotification('server-push-123')).toBe('N');
  expect(targetRouteForNotification(undefined)).toBe('N');
});
