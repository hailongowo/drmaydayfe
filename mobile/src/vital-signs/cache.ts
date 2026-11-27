import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { retention } from './contracts.ts';
import type { VitalSignEntry, VitalSignsScope } from './contracts.ts';
import { readVitalSign } from './repository.ts';

export type CachedVitalSignsExam = {
  examId: string;
  items: VitalSignEntry[];
  fetchedAt: number;
};

type CacheDocument = {
  version: 1;
  exams: CachedVitalSignsExam[];
};

const emptyDoc = (): CacheDocument => ({ version: 1, exams: [] });
const aad = (scope: VitalSignsScope) => JSON.stringify([
  'vital-signs', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

export class VitalSignsCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadExam(key: string, scope: VitalSignsScope, examId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).exams
      .find((entry) => entry.examId === examId));
  }

  saveExam(
    key: string,
    scope: VitalSignsScope,
    examId: string,
    items: VitalSignEntry[],
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const saved: CachedVitalSignsExam = {
        examId,
        items: [...items].sort((a, b) => Date.parse(a.thoiDiemDo) - Date.parse(b.thoiDiemDo)),
        fetchedAt,
      };
      const keep = doc.exams.filter((entry) => entry.examId !== examId);
      await this.write(key, scope, { version: 1, exams: [saved, ...keep].slice(0, 24) });
      return saved;
    });
  }

  appendEntry(
    key: string,
    scope: VitalSignsScope,
    entry: VitalSignEntry,
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const existing = doc.exams.find((item) => item.examId === entry.examId);
      const deduped = (existing?.items ?? []).filter((item) => item.vitalSignId !== entry.vitalSignId);
      const merged: CachedVitalSignsExam = {
        examId: entry.examId,
        items: [...deduped, entry].sort((a, b) => Date.parse(a.thoiDiemDo) - Date.parse(b.thoiDiemDo)),
        fetchedAt,
      };
      const keep = doc.exams.filter((item) => item.examId !== entry.examId);
      await this.write(key, scope, { version: 1, exams: [merged, ...keep].slice(0, 24) });
      return merged;
    });
  }

  evictExam(key: string, scope: VitalSignsScope, examId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const remaining = doc.exams.filter((entry) => entry.examId !== examId);
      if (remaining.length === doc.exams.length) return;
      await this.write(key, scope, { version: 1, exams: remaining });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: VitalSignsScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: VitalSignsScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.exams)) {
      throw new Error('Invalid vital signs cache');
    }
    const validTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < retention;

    const exams = doc.exams.flatMap((entry: unknown): CachedVitalSignsExam[] => {
      if (!isObject(entry) || typeof entry.examId !== 'string' || !Array.isArray(entry.items) ||
          typeof entry.fetchedAt !== 'number') {
        throw new Error('Invalid cached vital signs exam');
      }
      if (!validTime(entry.fetchedAt)) return [];
      const items = entry.items.map((item) => readVitalSign(item, true));
      return [{ examId: entry.examId, items, fetchedAt: entry.fetchedAt }];
    });

    return { version: 1, exams };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
