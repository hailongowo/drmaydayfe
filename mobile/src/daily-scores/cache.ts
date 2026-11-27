import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { retention } from './contracts.ts';
import type { Aas, Cycle, Detail, Draft, Eligibility, Status, Uas } from './contracts.ts';

export type Confirmed = {
  patientId: string; cycles: Cycle[]; history: Uas[]; aas: Aas[];
  eligibility?: Eligibility; detail?: Detail; at: number;
};
export type Mutation =
  | { kind: 'score'; draft: Draft }
  | { kind: 'start'; date: string }
  | { kind: 'status'; id: string; status: Status };
export type Pending = { mutation: Mutation; patientId: string; runtime: string; at: number; duplicate?: boolean };
export type Journal = {
  views: Record<string, Confirmed>;
  drafts: Record<string, Draft & { at: number; patientId: string }>;
  pending?: Pending;
};
export const empty = (): Journal => ({ views: {}, drafts: {} });
export const recent = (at: number, now: number, limit = retention) =>
  Number.isFinite(at) && now >= at && now - at < limit;
export const draftKey = ({ date, cycleId, recordId }: Draft) => JSON.stringify([recordId, cycleId, date]);

export function prune(journal: Journal, now: number): Journal {
  return {
    views: Object.fromEntries(Object.entries(journal.views).filter(([, view]) => recent(view.at, now))),
    drafts: Object.fromEntries(Object.entries(journal.drafts).filter(([, draft]) => recent(draft.at, now))),

    ...(journal.pending && recent(journal.pending.at, now) && { pending: journal.pending }),
  };
}

export class DailyScoresCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;
  constructor(storage: ProfileStorage) { this.storage = storage; }

  async load(key: string, scope: string, now: number): Promise<Journal> {
    await this.queue;
    const json = await this.storage.load(key, scope);
    if (!json) return empty();
    const raw: unknown = JSON.parse(json);
    if (!isObject(raw) || raw.version !== 1 || raw.scope !== scope || !isObject(raw.data) ||
        !isObject(raw.data.views) || !isObject(raw.data.drafts)) throw new Error('Invalid daily scores cache');
    return prune(raw.data as Journal, now);
  }

  save(key: string, scope: string, data: Journal, current: () => boolean) {
    const json = JSON.stringify({ version: 1, scope, data });
    return this.enqueue(async () => { if (current()) await this.storage.save(key, scope, json); });
  }
  clear() { return this.enqueue(() => this.storage.clear()); }

  private enqueue(operation: () => Promise<void>) {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
