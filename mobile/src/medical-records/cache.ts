import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { retention } from './contracts.ts';
import type { ExamHistoryItem, MedicalRecordDetail, MedicalRecordsScope, RecordPage, RecordQuery } from './contracts.ts';
import { readExamHistoryItem, readMedicalRecord, readMedicalRecordDetail } from './repository.ts';

export type CachedRecordPage = RecordPage & { fetchedAt: number };
export type CachedRecordDetail = MedicalRecordDetail & { fetchedAt: number };
export type CachedExamHistory = { items: ExamHistoryItem[]; fetchedAt: number };

type PageEntry = { filter: string; result: CachedRecordPage };
type DetailEntry = { recordId: string; result: CachedRecordDetail };
type HistoryEntry = { patientId: string; result: CachedExamHistory };
type CacheDocument = {
  version: 1;
  pages: PageEntry[];
  details: DetailEntry[];
  histories: HistoryEntry[];
};

const emptyDoc = (): CacheDocument => ({ version: 1, pages: [], details: [], histories: [] });
const filterKey = (query: RecordQuery) => JSON.stringify([
  query.patientId, query.loaiBenhAn, query.trangThai, query.page, query.size,
]);
const filterGroup = (filter: string) => {
  const parts = JSON.parse(filter);
  parts[3] = 1;
  return JSON.stringify(parts);
};
const aad = (scope: MedicalRecordsScope) => JSON.stringify([
  'medical-records', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

export class MedicalRecordsCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadPage(key: string, scope: MedicalRecordsScope, query: RecordQuery, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).pages
      .find((entry) => entry.filter === filterKey(query))?.result);
  }

  savePage(key: string, scope: MedicalRecordsScope, query: RecordQuery, result: CachedRecordPage, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const keyStr = filterKey(query);
      const group = filterGroup(keyStr);
      const first = doc.pages.find((entry) => entry.filter === group);
      const changed = query.page === 1 && (!first || first.result.totalElements !== result.totalElements ||
        JSON.stringify(first.result.rows) !== JSON.stringify(result.rows));
      const keep = doc.pages.filter((entry) => entry.filter !== keyStr && (!changed || filterGroup(entry.filter) !== group));
      await this.write(key, scope, { ...doc, pages: [{ filter: keyStr, result }, ...keep].slice(0, 24) });
    });
  }

  loadDetail(key: string, scope: MedicalRecordsScope, recordId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).details
      .find((entry) => entry.recordId === recordId)?.result);
  }

  saveDetail(key: string, scope: MedicalRecordsScope, recordId: string, result: CachedRecordDetail, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const keep = doc.details.filter((entry) => entry.recordId !== recordId);
      await this.write(key, scope, { ...doc, details: [{ recordId, result }, ...keep].slice(0, 24) });
    });
  }

  evictDetail(key: string, scope: MedicalRecordsScope, recordId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const details = doc.details.filter((entry) => entry.recordId !== recordId);
      const pages = doc.pages.map((entry) => ({
        ...entry,
        result: { ...entry.result, rows: entry.result.rows.filter((row) => row.recordId !== recordId) },
      }));
      await this.write(key, scope, { ...doc, pages, details });
    });
  }

  loadHistory(key: string, scope: MedicalRecordsScope, patientId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).histories
      .find((entry) => entry.patientId === patientId)?.result);
  }

  saveHistory(key: string, scope: MedicalRecordsScope, patientId: string, result: CachedExamHistory, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const keep = doc.histories.filter((entry) => entry.patientId !== patientId);
      await this.write(key, scope, { ...doc, histories: [{ patientId, result }, ...keep].slice(0, 16) });
    });
  }

  evictHistory(key: string, scope: MedicalRecordsScope, patientId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, { ...doc, histories: doc.histories.filter((entry) => entry.patientId !== patientId) });
    });
  }

  clearPages(key: string, scope: MedicalRecordsScope, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, { ...doc, pages: [] });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: MedicalRecordsScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: MedicalRecordsScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.pages) ||
        !Array.isArray(doc.details) || !Array.isArray(doc.histories)) {
      throw new Error('Invalid medical records cache');
    }
    const validTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < retention;

    const pages = doc.pages.flatMap((entry: unknown): PageEntry[] => {
      if (!isObject(entry) || typeof entry.filter !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached record page');
      }
      const { rows, page, totalElements, totalPages, fetchedAt } = entry.result;
      if (!Array.isArray(rows) || typeof page !== 'number' || typeof totalElements !== 'number' ||
          typeof totalPages !== 'number' || typeof fetchedAt !== 'number') {
        throw new Error('Invalid cached record page');
      }
      if (!validTime(fetchedAt)) return [];
      return [{
        filter: entry.filter,
        result: { rows: rows.map((row) => readMedicalRecord(row, true)), page, totalElements, totalPages, fetchedAt },
      }];
    });

    const details = doc.details.flatMap((entry: unknown): DetailEntry[] => {
      if (!isObject(entry) || typeof entry.recordId !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached record detail');
      }
      const { fetchedAt } = entry.result;
      if (typeof fetchedAt !== 'number') throw new Error('Invalid cached record detail');
      if (!validTime(fetchedAt)) return [];
      return [{ recordId: entry.recordId, result: { ...readMedicalRecordDetail(entry.result, true), fetchedAt } }];
    });

    const histories = doc.histories.flatMap((entry: unknown): HistoryEntry[] => {
      if (!isObject(entry) || typeof entry.patientId !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached exam history');
      }
      const { items, fetchedAt } = entry.result;
      if (!Array.isArray(items) || typeof fetchedAt !== 'number') throw new Error('Invalid cached exam history');
      if (!validTime(fetchedAt)) return [];
      return [{ patientId: entry.patientId, result: { items: items.map((item) => readExamHistoryItem(item, true)), fetchedAt } }];
    });

    return { version: 1, pages, details, histories };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
