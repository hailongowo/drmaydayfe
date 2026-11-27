import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { attachmentsRetention } from './contracts.ts';
import type { AnswerImageLink, Attachment, AttachmentScopeProof } from './contracts.ts';

export type CachedList<T> = {
  items: T[];
  fetchedAt: number;
};

export type CachedRecordEntry = {
  proof: AttachmentScopeProof;
  verifiedAt: number;
  attachments?: CachedList<Attachment>;
};

export type AttachmentsCacheData = {
  records: Record<string, CachedRecordEntry>;
  answerImages: Record<string, CachedList<AnswerImageLink>>;
};

export function emptyCacheData(): AttachmentsCacheData {
  return { records: {}, answerImages: {} };
}

function isRecent(at: number, now: number): boolean {
  return Number.isSafeInteger(at) && at <= now && now - at < attachmentsRetention;
}

export function pruneAttachmentsCache(data: AttachmentsCacheData, now: number): AttachmentsCacheData {
  const records: Record<string, CachedRecordEntry> = {};
  for (const [recordId, entry] of Object.entries(data.records)) {
    if (!entry || !isRecent(entry.verifiedAt, now)) continue;
    const attachments = entry.attachments && isRecent(entry.attachments.fetchedAt, now)
      ? { items: [...entry.attachments.items], fetchedAt: entry.attachments.fetchedAt }
      : undefined;
    records[recordId] = {
      proof: { ...entry.proof },
      verifiedAt: entry.verifiedAt,
      ...(attachments ? { attachments } : {}),
    };
  }
  const answerImages: Record<string, CachedList<AnswerImageLink>> = {};
  for (const [answerId, entry] of Object.entries(data.answerImages)) {
    if (!entry || !isRecent(entry.fetchedAt, now)) continue;
    answerImages[answerId] = { items: [...entry.items], fetchedAt: entry.fetchedAt };
  }
  return { records, answerImages };
}

export class AttachmentsCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  async load(key: string, scope: string, now: number): Promise<AttachmentsCacheData> {
    await this.queue;
    const raw = await this.storage.load(key, scope);
    if (!raw) return emptyCacheData();
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed) || parsed.version !== 1 || parsed.scope !== scope || !isObject(parsed.data)) {
      throw new Error('Invalid F19 cache');
    }
    const { records, answerImages } = parsed.data;
    if (!isObject(records) || !isObject(answerImages)) {
      throw new Error('Invalid F19 cache structure');
    }
    return pruneAttachmentsCache(
      {
        records: records as Record<string, CachedRecordEntry>,
        answerImages: answerImages as Record<string, CachedList<AnswerImageLink>>,
      },
      now,
    );
  }

  save(key: string, scope: string, data: AttachmentsCacheData): Promise<void> {
    const json = JSON.stringify({ version: 1, scope, data });
    return this.enqueue(() => this.storage.save(key, scope, json));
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
