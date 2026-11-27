import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { catalogRetention, resultRetention } from './contracts.ts';
import type { Form, Mutation, SessionDto, Target, TypeDto } from './contracts.ts';

export type Timed<T> = { at: number; value: T };
export type Pending = Timed<{
  operation: Mutation;
  before: SessionDto | TypeDto[] | null;
  runtime: string;
}>;
export type ExamEntry = {
  target: Target;
  verifiedAt: number;
  result?: Timed<SessionDto | null>;
  draft?: Timed<Form>;
  pending?: Pending;
};
export type CacheData = {
  exams: Record<string, ExamEntry>;
  catalog?: Timed<TypeDto[]>;
  catalogPending?: Pending;
};
export const emptyCache = (): CacheData => ({ exams: {} });
export const recent = (at: number, now: number, limit: number) =>
  Number.isFinite(at) && now >= at && now - at < limit;

export function prune(data: CacheData, now: number): CacheData {
  const next = emptyCache();
  if (data.catalog && recent(data.catalog.at, now, catalogRetention)) next.catalog = data.catalog;
  if (data.catalogPending && recent(data.catalogPending.at, now, resultRetention)) next.catalogPending = data.catalogPending;
  for (const [id, entry] of Object.entries(data.exams)) {
    if (!recent(entry.verifiedAt, now, resultRetention)) continue;
    const { result, draft, pending, ...proof } = entry;
    next.exams[id] = {
      ...proof,
      ...(result && recent(result.at, now, resultRetention) && { result }),
      ...(draft && recent(draft.at, now, resultRetention) && { draft }),
      ...(pending && recent(pending.at, now, resultRetention) && { pending }),
    };
  }
  return next;
}

export class ProvocationCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;
  constructor(storage: ProfileStorage) { this.storage = storage; }

  async load(key: string, scope: string, now: number): Promise<CacheData> {
    await this.queue;
    const json = await this.storage.load(key, scope);
    if (!json) return emptyCache();
    const raw: unknown = JSON.parse(json);
    if (!isObject(raw) || raw.version !== 1 || raw.scope !== scope ||
        !isObject(raw.data) || !isObject(raw.data.exams)) throw new Error('Invalid F14 cache');
    return prune(raw.data as CacheData, now);
  }
  save(key: string, scope: string, data: CacheData): Promise<void> {
    const json = JSON.stringify({ version: 1, scope, data });
    return this.enqueue(() => this.storage.save(key, scope, json));
  }
  clear(): Promise<void> { return this.enqueue(() => this.storage.clear()); }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
