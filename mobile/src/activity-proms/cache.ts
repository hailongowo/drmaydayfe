import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { recent } from '../provocation-tests/cache.ts';
import type { Timed } from '../provocation-tests/cache.ts';
import { retention } from '../daily-scores/contracts.ts';
import type { Fields, Kind, Patch, Proof, Result, Target } from './contracts.ts';

export type Draft = Partial<Record<keyof Fields | 'ghi_chu', string>> & { du_du_lieu_7_ngay?: boolean };
export type Pending = { patch: Patch; before: Result | null; sentAt: number; runtime: string };
export type Entry = {
  proof: Proof;
  verifiedAt: number;
  results: Partial<Record<Kind, Timed<Result | null>>>;
  drafts: Partial<Record<Kind, Timed<Draft>>>;
  pending: Partial<Record<Kind, Timed<Pending>>>;
};
export type CacheData = Partial<Record<string, Entry>>;
export const targetKey = (target: Target) => JSON.stringify([target.recordId, target.examId]);
export const kinds = ['activity', 'proms'] as const;

export function prune(data: CacheData, now: number): CacheData {
  const next: CacheData = {};
  for (const [key, entry] of Object.entries(data)) {
    if (!entry || !recent(entry.verifiedAt, now, retention)) continue;
    const current: Entry = { proof: entry.proof, verifiedAt: entry.verifiedAt, results: {}, drafts: {}, pending: {} };
    for (const kind of kinds) {
      const result = entry.results[kind];
      const draft = entry.drafts[kind];
      const pending = entry.pending[kind];
      if (result && recent(result.at, now, retention)) current.results[kind] = result;
      if (draft && recent(draft.at, now, retention)) current.drafts[kind] = draft;
      if (pending && recent(pending.at, now, retention)) current.pending[kind] = pending;
    }
    next[key] = current;
  }
  return next;
}

export class ActivityCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) { this.storage = storage; }

  async load(key: string, scope: string, now: number): Promise<CacheData> {
    await this.queue;
    const json = await this.storage.load(key, scope);
    if (!json) return {};
    const parsed: unknown = JSON.parse(json);
    if (!isObject(parsed) || parsed.version !== 1 || parsed.scope !== scope || !isObject(parsed.data))
      throw new Error('Invalid F16 cache');
    return prune(parsed.data as CacheData, now);
  }

  save(key: string, scope: string, data: CacheData) {
    const json = JSON.stringify({ version: 1, scope, data });
    return this.enqueue(() => this.storage.save(key, scope, json));
  }

  clear() { return this.enqueue(() => this.storage.clear()); }

  private enqueue(operation: () => Promise<void>) {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
