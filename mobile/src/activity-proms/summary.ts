import { timeline } from '../daily-scores/contracts.ts';
import type { Detail } from '../daily-scores/contracts.ts';
import { ActivityError, groups } from './contracts.ts';

export function summarize(detail: Detail, recordId: string) {
  if (new Set(detail.logs.map((log) => log.date)).size !== detail.logs.length ||
      detail.logs.some((log) => log.recordId !== recordId || log.cycleId !== detail.id ||
        log.date < detail.start || log.date > detail.end)) throw new ActivityError('data');
  const week = timeline(detail);
  const hss = week.total === null ? null : detail.logs.reduce((sum, log) => sum + log.hss, 0);
  const iss = week.total === null ? null : detail.logs.reduce((sum, log) => sum + log.iss, 0);
  const group = hss === null ? undefined : groups.find(([name]) =>
    detail.logs.every((log) => log.medicine?.trim().toLowerCase() === name));
  return { ...week, hss, iss, group };
}
