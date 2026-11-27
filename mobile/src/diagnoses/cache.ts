import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { isDiagnosisRecordType, retention } from './contracts.ts';
import type {
  DiagnosesScope, DiagnosisDraft, DiagnosisRecord, DiagnosisRecordType,
} from './contracts.ts';
import { readDiagnosis } from './repository.ts';

export type CachedDiagnosis = {
  recordId: string;
  loaiBenhAn: DiagnosisRecordType;
  data?: DiagnosisRecord;
  fetchedAt: number;
};

type CacheDocument = {
  version: 1;
  entries: CachedDiagnosis[];
  drafts: DiagnosisDraft[];
};

const emptyDoc = (): CacheDocument => ({ version: 1, entries: [], drafts: [] });
const aad = (scope: DiagnosesScope) => JSON.stringify([
  'diagnoses', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

export class DiagnosesCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadRecord(key: string, scope: DiagnosesScope, recordId: string, now: number) {
    return this.enqueue(async () => {
      const doc = await this.read(key, scope, now);
      const entry = doc.entries.find((item) => item.recordId === recordId);
      const draft = entry
        ? doc.drafts.find((item) => item.recordId === recordId && item.loaiBenhAn === entry.loaiBenhAn)
        : doc.drafts.find((item) => item.recordId === recordId);
      return { entry, draft };
    });
  }

  saveEntry(
    key: string,
    scope: DiagnosesScope,
    entry: CachedDiagnosis,
    clearMatchingDraft: boolean,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, entry.fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const entries = [
        entry,
        ...doc.entries.filter((item) => item.recordId !== entry.recordId),
      ].slice(0, 24);
      const drafts = clearMatchingDraft
        ? doc.drafts.filter((item) => !(item.recordId === entry.recordId && item.loaiBenhAn === entry.loaiBenhAn))
        : doc.drafts;
      await this.write(key, scope, { version: 1, entries, drafts });
      return entry;
    });
  }

  saveDraft(
    key: string,
    scope: DiagnosesScope,
    draft: DiagnosisDraft,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, draft.savedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const drafts = [
        draft,
        ...doc.drafts.filter((item) => !(item.recordId === draft.recordId && item.loaiBenhAn === draft.loaiBenhAn)),
      ].slice(0, 24);
      await this.write(key, scope, { version: 1, entries: doc.entries, drafts });
      return draft;
    });
  }

  clearDraft(
    key: string,
    scope: DiagnosesScope,
    recordId: string,
    loaiBenhAn: DiagnosisRecordType,
    now: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const drafts = doc.drafts.filter((item) => !(item.recordId === recordId && item.loaiBenhAn === loaiBenhAn));
      if (drafts.length === doc.drafts.length) return;
      await this.write(key, scope, { version: 1, entries: doc.entries, drafts });
    });
  }

  evictRecord(key: string, scope: DiagnosesScope, recordId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const entries = doc.entries.filter((item) => item.recordId !== recordId);
      const drafts = doc.drafts.filter((item) => item.recordId !== recordId);
      if (entries.length === doc.entries.length && drafts.length === doc.drafts.length) return;
      await this.write(key, scope, { version: 1, entries, drafts });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: DiagnosesScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: DiagnosesScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.entries) || !Array.isArray(doc.drafts)) {
      throw new Error('Invalid diagnoses cache');
    }
    const validTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < retention;

    const entries = doc.entries.flatMap((item: unknown): CachedDiagnosis[] => {
      if (!isObject(item) || typeof item.recordId !== 'string' || !isDiagnosisRecordType(item.loaiBenhAn) ||
          typeof item.fetchedAt !== 'number') {
        throw new Error('Invalid cached diagnosis entry');
      }
      if (!validTime(item.fetchedAt)) return [];
      const data = item.data !== undefined ? readDiagnosis(item.data, item.loaiBenhAn, true) : undefined;
      return [{ recordId: item.recordId, loaiBenhAn: item.loaiBenhAn, ...(data ? { data } : {}), fetchedAt: item.fetchedAt }];
    });

    const drafts = doc.drafts.flatMap((item: unknown): DiagnosisDraft[] => {
      if (!isObject(item) || typeof item.recordId !== 'string' || !isDiagnosisRecordType(item.loaiBenhAn) ||
          typeof item.savedAt !== 'number' || !isObject(item.input)) {
        throw new Error('Invalid cached diagnosis draft');
      }
      if (!validTime(item.savedAt)) return [];
      return [item as DiagnosisDraft];
    });

    return { version: 1, entries, drafts };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
