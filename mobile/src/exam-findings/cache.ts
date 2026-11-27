import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { isExamSubtype, retention } from './contracts.ts';
import type {
  ExamFindingsDraft, ExamFindingsRecord, ExamFindingsScope, ExamSubtype,
} from './contracts.ts';
import { readExamFindings } from './repository.ts';

export type CachedExamFindings = {
  examId: string;
  subtype: ExamSubtype;
  data: ExamFindingsRecord;
  fetchedAt: number;
};

type CacheDocument = {
  version: 1;
  entries: CachedExamFindings[];
  drafts: ExamFindingsDraft[];
};

const emptyDoc = (): CacheDocument => ({ version: 1, entries: [], drafts: [] });
const aad = (scope: ExamFindingsScope) => JSON.stringify([
  'exam-findings', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

export class ExamFindingsCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadExam(key: string, scope: ExamFindingsScope, examId: string, subtype: ExamSubtype | undefined, now: number) {
    return this.enqueue(async () => {
      const doc = await this.read(key, scope, now);
      const entry = subtype
        ? doc.entries.find((item) => item.examId === examId && item.subtype === subtype)
        : doc.entries.find((item) => item.examId === examId);
      const effectiveSubtype = subtype ?? entry?.subtype;
      const draft = effectiveSubtype
        ? doc.drafts.find((item) => item.examId === examId && item.subtype === effectiveSubtype)
        : doc.drafts.find((item) => item.examId === examId);
      return { entry, draft };
    });
  }

  saveEntry(
    key: string,
    scope: ExamFindingsScope,
    data: ExamFindingsRecord,
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const saved: CachedExamFindings = {
        examId: data.examId,
        subtype: data.loaiBenhAn,
        data,
        fetchedAt,
      };
      const entries = [
        saved,
        ...doc.entries.filter((item) => !(item.examId === data.examId && item.subtype === data.loaiBenhAn)),
      ].slice(0, 24);
      const drafts = doc.drafts.filter((item) => !(item.examId === data.examId && item.subtype === data.loaiBenhAn));
      await this.write(key, scope, { version: 1, entries, drafts });
      return saved;
    });
  }

  saveDraft(
    key: string,
    scope: ExamFindingsScope,
    draft: ExamFindingsDraft,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, draft.savedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const drafts = [
        draft,
        ...doc.drafts.filter((item) => !(item.examId === draft.examId && item.subtype === draft.subtype)),
      ].slice(0, 24);
      await this.write(key, scope, { version: 1, entries: doc.entries, drafts });
      return draft;
    });
  }

  clearDraft(
    key: string,
    scope: ExamFindingsScope,
    examId: string,
    subtype: ExamSubtype,
    now: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const drafts = doc.drafts.filter((item) => !(item.examId === examId && item.subtype === subtype));
      if (drafts.length === doc.drafts.length) return;
      await this.write(key, scope, { version: 1, entries: doc.entries, drafts });
    });
  }

  evictExam(key: string, scope: ExamFindingsScope, examId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const entries = doc.entries.filter((item) => item.examId !== examId);
      const drafts = doc.drafts.filter((item) => item.examId !== examId);
      if (entries.length === doc.entries.length && drafts.length === doc.drafts.length) return;
      await this.write(key, scope, { version: 1, entries, drafts });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: ExamFindingsScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: ExamFindingsScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.entries) || !Array.isArray(doc.drafts)) {
      throw new Error('Invalid exam findings cache');
    }
    const validTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < retention;

    const entries = doc.entries.flatMap((item: unknown): CachedExamFindings[] => {
      if (!isObject(item) || typeof item.examId !== 'string' || !isExamSubtype(item.subtype) ||
          typeof item.fetchedAt !== 'number') {
        throw new Error('Invalid cached exam findings entry');
      }
      if (!validTime(item.fetchedAt)) return [];
      const data = readExamFindings(item.data, item.subtype, true);
      return [{ examId: item.examId, subtype: item.subtype, data, fetchedAt: item.fetchedAt }];
    });

    const drafts = doc.drafts.flatMap((item: unknown): ExamFindingsDraft[] => {
      if (!isObject(item) || typeof item.examId !== 'string' || !isExamSubtype(item.subtype) ||
          typeof item.savedAt !== 'number' || !isObject(item.input)) {
        throw new Error('Invalid cached exam findings draft');
      }
      if (!validTime(item.savedAt)) return [];
      return [item as ExamFindingsDraft];
    });

    return { version: 1, entries, drafts };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
