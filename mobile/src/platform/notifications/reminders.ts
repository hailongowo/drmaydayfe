import {
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

export const DAILY_DIARY_ID = 'drmayday-daily-diary';
export const FOLLOW_UP_PREFIX = 'drmayday-followup-';
const CHANNEL_ID = 'drmayday-reminders';

export type FollowUpSlot = {
  id: string;
  date: Date;
  body: string;
};

let handlerConfigured = false;

function ensureHandler() {
  if (handlerConfigured) return;
  handlerConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Nhắc lịch DrMayDay',
    importance: AndroidImportance.DEFAULT,
  });
}

export async function requestReminderPermission(): Promise<boolean> {
  ensureHandler();
  const current = await getPermissionsAsync();
  if (current.granted) {
    await ensureChannel();
    return true;
  }
  const requested = await requestPermissionsAsync();
  if (requested.granted) {
    await ensureChannel();
    return true;
  }
  return false;
}

export async function isDailyDiaryReminderActive(): Promise<boolean> {
  const scheduled = await getAllScheduledNotificationsAsync();
  return scheduled.some(item => item.identifier === DAILY_DIARY_ID);
}

export async function getDailyDiaryReminderSchedule(): Promise<{ active: boolean; hour: number; minute: number }> {
  const scheduled = await getAllScheduledNotificationsAsync();
  const found = scheduled.find(item => item.identifier === DAILY_DIARY_ID);
  if (!found) return { active: false, hour: 20, minute: 0 };
  const trig = found.trigger as { hour?: unknown; minute?: unknown } | null | undefined;
  const hour = typeof trig?.hour === 'number' && trig.hour >= 0 && trig.hour <= 23 ? trig.hour : 20;
  const minute = typeof trig?.minute === 'number' && trig.minute >= 0 && trig.minute <= 59 ? trig.minute : 0;
  return { active: true, hour, minute };
}

export async function scheduleDailyDiaryReminder(
  hour = 20,
  minute = 0,
): Promise<{ ok: boolean; reason?: 'denied' }> {
  const granted = await requestReminderPermission();
  if (!granted) return { ok: false, reason: 'denied' };

  await cancelScheduledNotificationAsync(DAILY_DIARY_ID).catch(() => { });
  await scheduleNotificationAsync({
    identifier: DAILY_DIARY_ID,
    content: {
      title: 'DrMayDay',
      body: 'Đến giờ ghi nhật ký hằng ngày.',
      sound: true,
    },
    trigger: {
      type: SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
    },
  });
  return { ok: true };
}

export async function cancelDailyDiaryReminder(): Promise<void> {
  await cancelScheduledNotificationAsync(DAILY_DIARY_ID).catch(() => { });
}

export function computeFollowUpSlots(
  followUpDates: readonly (string | null | undefined)[],
  now: Date = new Date(),
): FollowUpSlot[] {
  const seen = new Set<string>();
  const slots: FollowUpSlot[] = [];

  for (const raw of followUpDates) {
    if (!raw) continue;
    const dayStr = raw.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayStr) || seen.has(dayStr)) continue;
    seen.add(dayStr);

    const [y, m, d] = dayStr.split('-').map(Number);
    const dayBefore = new Date(y, m - 1, d - 1, 8, 0, 0, 0);
    if (dayBefore.getTime() > now.getTime()) {
      slots.push({
        id: `${FOLLOW_UP_PREFIX}${dayStr}-prev`,
        date: dayBefore,
        body: 'Bạn có lịch hẹn tái khám vào ngày mai.',
      });
    }

    const sameDay = new Date(y, m - 1, d, 7, 30, 0, 0);
    if (sameDay.getTime() > now.getTime()) {
      slots.push({
        id: `${FOLLOW_UP_PREFIX}${dayStr}-day`,
        date: sameDay,
        body: 'Bạn có lịch hẹn tái khám hôm nay.',
      });
    }
  }

  return slots.sort((a, b) => a.date.getTime() - b.date.getTime());
}

export async function syncFollowUpReminders(
  followUpDates: readonly (string | null | undefined)[],
  now: Date = new Date(),
): Promise<{ ok: boolean; scheduledCount: number; reason?: 'denied' }> {
  const granted = await requestReminderPermission();
  if (!granted) return { ok: false, scheduledCount: 0, reason: 'denied' };

  const existing = await getAllScheduledNotificationsAsync();
  for (const item of existing) {
    if (item.identifier.startsWith(FOLLOW_UP_PREFIX)) {
      await cancelScheduledNotificationAsync(item.identifier).catch(() => { });
    }
  }

  const slots = computeFollowUpSlots(followUpDates, now);
  for (const slot of slots) {
    await scheduleNotificationAsync({
      identifier: slot.id,
      content: {
        title: 'DrMayDay',
        body: slot.body,
        sound: true,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: slot.date,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
  }

  return { ok: true, scheduledCount: slots.length };
}

export async function cancelAllReminders(): Promise<void> {
  await cancelAllScheduledNotificationsAsync().catch(() => { });
}

export function targetRouteForNotification(identifier?: string | null): 'J' | 'H' | 'N' {
  if (!identifier) return 'N';
  if (identifier === DAILY_DIARY_ID) return 'J';
  if (identifier.startsWith(FOLLOW_UP_PREFIX)) return 'H';
  return 'N';
}
