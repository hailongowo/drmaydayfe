import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { labsRetention } from './contracts.ts';
import type {
  CreateLabRequestWireBody, LabDraft, LabProof, LabRequest, LabResult, LabsScope, UpsertLabWireBody,
} from './contracts.ts';

export type Timed<T> = { value: T; fetchedAt: number };

export type PendingUpsert = {
  payload: UpsertLabWireBody;
  before: LabResult | null;
  sentAt: number;
};

export type PendingOrder = {
  body: CreateLabRequestWireBody;
  existingIds: string[];
  sentAt: number;
};

export type LabCacheEntry = {
  proof: LabProof;
  result?: Timed<LabResult | null>;
  requests?: Timed<LabRequest[]>;
  draft?: { value: LabDraft; savedAt: number };
  pendingUpsert?: PendingUpsert;
  pendingOrder?: PendingOrder;
};

export type LabsCacheData = Partial<Record<string, LabCacheEntry>>;

export function scopeKey(scope: LabsScope): string {
  return JSON.stringify(['labs', 1, scope.environment, scope.source, scope.accountId, scope.role]);
}

function withinRetention(at: number, now: number): boolean {
  return Number.isFinite(at) && now - at < labsRetention && at <= now + 60_000;
}

export function pruneLabsCache(data: LabsCacheData, now: number): LabsCacheData {
  const next: LabsCacheData = {};
  for (const [examId, entry] of Object.entries(data)) {
    if (!entry || !entry.proof || !withinRetention(entry.proof.verifiedAt, now)) continue;
    const pruned: LabCacheEntry = { proof: entry.proof };
    if (entry.result && withinRetention(entry.result.fetchedAt, now)) pruned.result = entry.result;
    if (entry.requests && withinRetention(entry.requests.fetchedAt, now)) pruned.requests = entry.requests;
    if (entry.draft && withinRetention(entry.draft.savedAt, now)) pruned.draft = entry.draft;
    if (entry.pendingUpsert && withinRetention(entry.pendingUpsert.sentAt, now)) pruned.pendingUpsert = entry.pendingUpsert;
    if (entry.pendingOrder && withinRetention(entry.pendingOrder.sentAt, now)) pruned.pendingOrder = entry.pendingOrder;
    next[examId] = pruned;
  }
  return next;
}

export class LabsCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  async load(key: string, scope: LabsScope, now: number): Promise<LabsCacheData> {
    await this.queue;
    const aad = scopeKey(scope);
    const json = await this.storage.load(key, aad);
    if (!json) return {};
    const parsed: unknown = JSON.parse(json);
    if (!isObject(parsed) || parsed.version !== 1 || parsed.scope !== aad || !isObject(parsed.data)) {
      throw new Error('Invalid F17 labs cache');
    }
    return pruneLabsCache(parsed.data as LabsCacheData, now);
  }

  save(key: string, scope: LabsScope, data: LabsCacheData, isActive?: () => boolean): Promise<void> {
    const aad = scopeKey(scope);
    const json = JSON.stringify({ version: 1, scope: aad, data });
    return this.enqueue(async () => {
      if (isActive && !isActive()) return;
      await this.storage.save(key, aad, json);
    });
  }

  clear(): Promise<void> {
    return this.enqueue(() => this.storage.clear());
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
