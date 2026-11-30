import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { medicinesRetention, prescriptionsRetention } from './contracts.ts';
import type {
  CreatePrescriptionWireBody, Medicine, Prescription, PrescriptionDraft, PrescriptionProof,
  PrescriptionsScope, PrescriptionTarget, StopDraft, StopMedication, UpdatePrescriptionWireBody,
  UpsertStopMedicationWireBody,
} from './contracts.ts';

export type Timed<T> = { value: T; fetchedAt: number };

export type PendingCreate = {
  body: CreatePrescriptionWireBody;
  existingIds: string[];
  sentAt: number;
};

export type PendingUpdate = {
  prescriptionId: string;
  body: UpdatePrescriptionWireBody;
  sentAt: number;
};

export type PendingStop = {
  prescriptionId: string;
  body: UpsertStopMedicationWireBody;
  sentAt: number;
};

export type PrescriptionCacheEntry = {
  proof: PrescriptionProof;
  list?: Timed<Prescription[]>;
  stops?: Partial<Record<string, Timed<StopMedication>>>;
  draft?: { value: PrescriptionDraft; savedAt: number; creatingNew?: boolean };
  stopDrafts?: Partial<Record<string, { value: StopDraft; savedAt: number }>>;
  pendingCreate?: PendingCreate;
  pendingUpdate?: PendingUpdate;
  pendingStop?: PendingStop;
};

export type PrescriptionsCacheData = {
  entries: Partial<Record<string, PrescriptionCacheEntry>>;
  medicines?: Timed<Medicine[]>;
};

export function targetCacheKey(target: Pick<PrescriptionTarget, 'examId' | 'recordId'>): string {
  if (target.examId) return `exam:${target.examId}`;
  return `record:${target.recordId ?? ''}`;
}

export function scopeKey(scope: PrescriptionsScope): string {
  return JSON.stringify(['prescriptions', 1, scope.environment, scope.source, scope.accountId, scope.role]);
}

function withinRetention(at: number, now: number, retentionMs: number): boolean {
  return Number.isFinite(at) && now - at < retentionMs && at <= now + 60_000;
}

export function prunePrescriptionsCache(data: PrescriptionsCacheData, now: number): PrescriptionsCacheData {
  const entries: Partial<Record<string, PrescriptionCacheEntry>> = {};
  for (const [key, entry] of Object.entries(data.entries ?? {})) {
    if (!entry || !entry.proof || !withinRetention(entry.proof.verifiedAt, now, prescriptionsRetention)) continue;
    const pruned: PrescriptionCacheEntry = { proof: entry.proof };
    if (entry.list && withinRetention(entry.list.fetchedAt, now, prescriptionsRetention)) {
      pruned.list = entry.list;
    }
    if (entry.stops) {
      const nextStops: Partial<Record<string, Timed<StopMedication>>> = {};
      for (const [pid, stop] of Object.entries(entry.stops)) {
        if (stop && withinRetention(stop.fetchedAt, now, prescriptionsRetention)) nextStops[pid] = stop;
      }
      if (Object.keys(nextStops).length > 0) pruned.stops = nextStops;
    }
    if (entry.draft && withinRetention(entry.draft.savedAt, now, prescriptionsRetention)) {
      pruned.draft = entry.draft;
    }
    if (entry.stopDrafts) {
      const nextStopDrafts: Partial<Record<string, { value: StopDraft; savedAt: number }>> = {};
      for (const [pid, draft] of Object.entries(entry.stopDrafts)) {
        if (draft && withinRetention(draft.savedAt, now, prescriptionsRetention)) nextStopDrafts[pid] = draft;
      }
      if (Object.keys(nextStopDrafts).length > 0) pruned.stopDrafts = nextStopDrafts;
    }
    if (entry.pendingCreate && withinRetention(entry.pendingCreate.sentAt, now, prescriptionsRetention)) {
      pruned.pendingCreate = entry.pendingCreate;
    }
    if (entry.pendingUpdate && withinRetention(entry.pendingUpdate.sentAt, now, prescriptionsRetention)) {
      pruned.pendingUpdate = entry.pendingUpdate;
    }
    if (entry.pendingStop && withinRetention(entry.pendingStop.sentAt, now, prescriptionsRetention)) {
      pruned.pendingStop = entry.pendingStop;
    }
    entries[key] = pruned;
  }
  const medicines = data.medicines && withinRetention(data.medicines.fetchedAt, now, medicinesRetention)
    ? data.medicines
    : undefined;
  return { entries, ...(medicines ? { medicines } : {}) };
}

export class PrescriptionsCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  async load(key: string, scope: PrescriptionsScope, now: number): Promise<PrescriptionsCacheData> {
    await this.queue;
    const aad = scopeKey(scope);
    const json = await this.storage.load(key, aad);
    if (!json) return { entries: {} };
    const parsed: unknown = JSON.parse(json);
    if (!isObject(parsed) || parsed.version !== 1 || parsed.scope !== aad || !isObject(parsed.data)) {
      throw new Error('Invalid F18 prescriptions cache');
    }
    return prunePrescriptionsCache(parsed.data as PrescriptionsCacheData, now);
  }

  save(key: string, scope: PrescriptionsScope, data: PrescriptionsCacheData, isActive?: () => boolean): Promise<void> {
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
