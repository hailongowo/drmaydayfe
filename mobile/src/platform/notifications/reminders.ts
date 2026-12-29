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
export const DAILY_DIARY_PREFIX = 'drmayday-daily-diary-';
export const FOLLOW_UP_PREFIX = 'drmayday-followup-';
const CHANNEL_ID = 'drmayday-reminders';

export type ActiveUas7CycleInput = {
  cycleStatus: string;
  startDate: string;
  endDate: string;
  loggedDates?: readonly string[];
};

export type DiaryReminderSlot = {
  id: string;
  day: string;
  date: Date;
  body: string;
};

export type DiaryReminderSchedule = {
  active: boolean;
  hour: number;
  minute: number;
  scheduledCount: number;
};

export type ScheduleDiaryReminderResult = {
  ok: boolean;
  scheduledCount: number;
  reason?: 'denied' | 'no_active_cycle' | 'no_remaining_slots';
};

export type FollowUpSlot = {
  id: string;
  date: Date;
  body: string;
};

let handlerConfigured = false;

function isDiaryReminderId(identifier?: string | null): boolean {
  return Boolean(
    identifier && (identifier === DAILY_DIARY_ID || identifier.startsWith(DAILY_DIARY_PREFIX)),
  );
}

function localCalendarDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function extractTriggerHourMinute(trigger: unknown): { hour: number; minute: number } {
  if (trigger && typeof trigger === 'object') {
    const trig = trigger as { hour?: unknown; minute?: unknown; date?: unknown; value?: unknown };
    if (
      typeof trig.hour === 'number' &&
      trig.hour >= 0 &&
      trig.hour <= 23 &&
      typeof trig.minute === 'number' &&
      trig.minute >= 0 &&
      trig.minute <= 59
    ) {
      return { hour: trig.hour, minute: trig.minute };
    }
    const rawDate = trig.date ?? trig.value;
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      return { hour: rawDate.getHours(), minute: rawDate.getMinutes() };
    }
    if (typeof rawDate === 'number' && Number.isFinite(rawDate)) {
      const dt = new Date(rawDate);
      if (!Number.isNaN(dt.getTime())) {
        return { hour: dt.getHours(), minute: dt.getMinutes() };
      }
    }
    if (typeof rawDate === 'string') {
      const dt = new Date(rawDate);
      if (!Number.isNaN(dt.getTime())) {
        return { hour: dt.getHours(), minute: dt.getMinutes() };
      }
    }
  }
  return { hour: 20, minute: 0 };
}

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

export function isActiveUas7Cycle(
  cycle: ActiveUas7CycleInput | null | undefined,
  now: Date = new Date(),
): cycle is ActiveUas7CycleInput {
  if (!cycle) return false;
  if (cycle.cycleStatus.trim().toUpperCase() !== 'DANG_THEO_DOI') return false;
  const start = cycle.startDate.slice(0, 10);
  const end = cycle.endDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return false;
  if (start > end) return false;
  return end >= localCalendarDay(now);
}

export function computeActiveUas7DiarySlots(
  cycle: ActiveUas7CycleInput | null | undefined,
  hour = 20,
  minute = 0,
  options: { scoredToday?: boolean; now?: Date } = {},
): DiaryReminderSlot[] {
  const now = options.now ?? new Date();
  if (!isActiveUas7Cycle(cycle, now)) return [];

  const start = cycle.startDate.slice(0, 10);
  const end = cycle.endDate.slice(0, 10);
  const today = localCalendarDay(now);
  const firstDay = start > today ? start : today;

  const logged = new Set<string>(
    (cycle.loggedDates ?? [])
      .map(d => d.slice(0, 10))
      .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  );
  if (options.scoredToday) {
    logged.add(today);
  }

  const [sy, sm, sd] = firstDay.split('-').map(Number);
  const slots: DiaryReminderSlot[] = [];
  for (let offset = 0; offset < 31; offset += 1) {
    const dayDate = new Date(sy, sm - 1, sd + offset);
    const dayIso = localCalendarDay(dayDate);
    if (dayIso > end) break;
    if (logged.has(dayIso)) continue;
    const triggerDate = new Date(
      dayDate.getFullYear(),
      dayDate.getMonth(),
      dayDate.getDate(),
      hour,
      minute,
      0,
      0,
    );
    if (triggerDate.getTime() <= now.getTime()) continue;
    slots.push({
      id: `${DAILY_DIARY_PREFIX}${dayIso}`,
      day: dayIso,
      date: triggerDate,
      body: 'Đến giờ ghi nhật ký hằng ngày.',
    });
  }
  return slots;
}

export async function isDailyDiaryReminderActive(): Promise<boolean> {
  const scheduled = await getAllScheduledNotificationsAsync();
  return scheduled.some(item => isDiaryReminderId(item.identifier));
}

export async function getDailyDiaryReminderSchedule(): Promise<DiaryReminderSchedule> {
  const scheduled = await getAllScheduledNotificationsAsync();
  const matches = scheduled.filter(item => isDiaryReminderId(item.identifier));
  if (matches.length === 0) return { active: false, hour: 20, minute: 0, scheduledCount: 0 };
  const { hour, minute } = extractTriggerHourMinute(matches[0].trigger);
  return { active: true, hour, minute, scheduledCount: matches.length };
}

export async function cancelDailyDiaryReminder(): Promise<void> {
  const existing = await getAllScheduledNotificationsAsync().catch(() => []);
  const ids = new Set<string>([DAILY_DIARY_ID]);
  for (const item of existing) {
    if (isDiaryReminderId(item.identifier)) {
      ids.add(item.identifier);
    }
  }
  for (const id of ids) {
    await cancelScheduledNotificationAsync(id).catch(() => { });
  }
}

export async function scheduleDailyDiaryReminder(
  cycle: ActiveUas7CycleInput | null | undefined,
  hour = 20,
  minute = 0,
  options: { scoredToday?: boolean; now?: Date } = {},
): Promise<ScheduleDiaryReminderResult> {
  const now = options.now ?? new Date();
  if (!isActiveUas7Cycle(cycle, now)) {
    await cancelDailyDiaryReminder();
    return { ok: false, scheduledCount: 0, reason: 'no_active_cycle' };
  }

  const slots = computeActiveUas7DiarySlots(cycle, hour, minute, {
    scoredToday: options.scoredToday,
    now,
  });
  if (slots.length === 0) {
    await cancelDailyDiaryReminder();
    return { ok: false, scheduledCount: 0, reason: 'no_remaining_slots' };
  }

  const granted = await requestReminderPermission();
  if (!granted) return { ok: false, scheduledCount: 0, reason: 'denied' };

  await cancelDailyDiaryReminder();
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

export async function syncDailyDiaryReminderWithCycle(
  cycle: ActiveUas7CycleInput | null | undefined,
  options: { scoredToday?: boolean; now?: Date } = {},
): Promise<DiaryReminderSchedule> {
  const now = options.now ?? new Date();
  const scheduled = await getAllScheduledNotificationsAsync().catch(() => []);
  const matches = scheduled.filter(item => isDiaryReminderId(item.identifier));

  if (matches.length === 0) {
    return { active: false, hour: 20, minute: 0, scheduledCount: 0 };
  }

  const { hour, minute } = extractTriggerHourMinute(matches[0].trigger);

  if (!isActiveUas7Cycle(cycle, now)) {
    await cancelDailyDiaryReminder();
    return { active: false, hour, minute, scheduledCount: 0 };
  }

  const slots = computeActiveUas7DiarySlots(cycle, hour, minute, {
    scoredToday: options.scoredToday,
    now,
  });
  if (slots.length === 0) {
    await cancelDailyDiaryReminder();
    return { active: false, hour, minute, scheduledCount: 0 };
  }

  const hasLegacy = matches.some(item => item.identifier === DAILY_DIARY_ID);
  const existingIds = matches.map(item => item.identifier).sort();
  const desiredIds = slots.map(slot => slot.id).sort();
  const sameSlots =
    !hasLegacy &&
    existingIds.length === desiredIds.length &&
    existingIds.every((id, idx) => id === desiredIds[idx]);

  if (sameSlots) {
    return { active: true, hour, minute, scheduledCount: slots.length };
  }

  ensureHandler();
  const perm = await getPermissionsAsync();
  if (!perm.granted) {
    await cancelDailyDiaryReminder();
    return { active: false, hour, minute, scheduledCount: 0 };
  }
  await ensureChannel();

  await cancelDailyDiaryReminder();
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
  return { active: true, hour, minute, scheduledCount: slots.length };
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
  if (isDiaryReminderId(identifier)) return 'J';
  if (identifier.startsWith(FOLLOW_UP_PREFIX)) return 'H';
  return 'N';
}
