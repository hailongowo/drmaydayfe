import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { catalogRetention, draftRetention, tableRetention } from './contracts.ts';
import type {
  LesionDetailEntry, LesionDetailRowInput, LesionDetailsScope, LesionSubtype, WhealCharacteristic,
} from './contracts.ts';
import { readLesionDetail, readWhealCharacteristic } from './repository.ts';

export type CachedLesionExam = {
  examId: string;
  subtype?: LesionSubtype;
  items: LesionDetailEntry[];
  fetchedAt: number;
};

export type CachedWhealCatalog = {
  items: WhealCharacteristic[];
  fetchedAt: number;
};

export type CachedLesionDraft = {
  examId: string;
  subtype: LesionSubtype;
  rows: LesionDetailRowInput[];
  savedAt: number;
};

type CacheDocument = {
  version: 1;
  exams: CachedLesionExam[];
  catalog?: CachedWhealCatalog;
  drafts: CachedLesionDraft[];
};

const emptyDoc = (): CacheDocument => ({ version: 1, exams: [], drafts: [] });
const aad = (scope: LesionDetailsScope) => JSON.stringify([
  'lesion-details', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

function readDraftRow(raw: unknown): LesionDetailRowInput {
  if (!isObject(raw)) throw new Error('Invalid draft row');
  const out: LesionDetailRowInput = {};
  const keys: (keyof LesionDetailRowInput)[] = [
    'viTriTonThuong', 'loaiTonThuong', 'kichThuocMm', 'mauSac', 'thoiGianTonTaiGio',
    'moTaChiTiet', 'maDacDiemSanPhu', 'giaTriGhiNhan', 'viTriGhiNhan', 'ghiChu',
  ];
  for (const key of keys) {
    const val = raw[key];
    if (val === undefined) continue;
    if (typeof val !== 'string') throw new Error('Invalid draft row field');
    out[key] = val;
  }
  return out;
}

export class LesionDetailsCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadExam(key: string, scope: LesionDetailsScope, examId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).exams
      .find((entry) => entry.examId === examId));
  }

  saveExam(
    key: string,
    scope: LesionDetailsScope,
    examId: string,
    subtype: LesionSubtype | undefined,
    items: LesionDetailEntry[],
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const resolvedSubtype = items[0]?.loaiBenhAn ?? subtype;
      const saved: CachedLesionExam = {
        examId,
        ...(resolvedSubtype ? { subtype: resolvedSubtype } : {}),
        items: [...items],
        fetchedAt,
      };
      const keep = doc.exams.filter((entry) => entry.examId !== examId);
      await this.write(key, scope, { ...doc, exams: [saved, ...keep].slice(0, 24) });
      return saved;
    });
  }

  appendEntries(
    key: string,
    scope: LesionDetailsScope,
    examId: string,
    subtype: LesionSubtype,
    added: LesionDetailEntry[],
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const existing = doc.exams.find((entry) => entry.examId === examId);
      const addedKeys = new Set(added.map((item) => `${item.loaiBenhAn}:${item.lesionDetailId}`));
      const base = (existing?.items ?? []).filter(
        (item) => !addedKeys.has(`${item.loaiBenhAn}:${item.lesionDetailId}`),
      );
      const merged: CachedLesionExam = {
        examId,
        subtype: added[0]?.loaiBenhAn ?? existing?.subtype ?? subtype,
        items: [...base, ...added],
        fetchedAt,
      };
      const keep = doc.exams.filter((entry) => entry.examId !== examId);
      await this.write(key, scope, { ...doc, exams: [merged, ...keep].slice(0, 24) });
      return merged;
    });
  }

  replaceEntry(
    key: string,
    scope: LesionDetailsScope,
    updated: LesionDetailEntry,
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const existing = doc.exams.find((entry) => entry.examId === updated.examId);
      const items = (existing?.items ?? []).map((item) => (
        item.lesionDetailId === updated.lesionDetailId && item.loaiBenhAn === updated.loaiBenhAn
          ? updated
          : item
      ));
      const hasEntry = items.some(
        (item) => item.lesionDetailId === updated.lesionDetailId && item.loaiBenhAn === updated.loaiBenhAn,
      );
      const merged: CachedLesionExam = {
        examId: updated.examId,
        subtype: updated.loaiBenhAn,
        items: hasEntry ? items : [...items, updated],
        fetchedAt,
      };
      const keep = doc.exams.filter((entry) => entry.examId !== updated.examId);
      await this.write(key, scope, { ...doc, exams: [merged, ...keep].slice(0, 24) });
      return merged;
    });
  }

  removeEntry(
    key: string,
    scope: LesionDetailsScope,
    examId: string,
    id: string,
    subtype: LesionSubtype,
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const existing = doc.exams.find((entry) => entry.examId === examId);
      if (!existing) return undefined;
      const merged: CachedLesionExam = {
        ...existing,
        items: existing.items.filter(
          (item) => !(item.lesionDetailId === id && item.loaiBenhAn === subtype),
        ),
        fetchedAt,
      };
      const keep = doc.exams.filter((entry) => entry.examId !== examId);
      await this.write(key, scope, { ...doc, exams: [merged, ...keep].slice(0, 24) });
      return merged;
    });
  }

  evictExam(key: string, scope: LesionDetailsScope, examId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const remaining = doc.exams.filter((entry) => entry.examId !== examId);
      if (remaining.length === doc.exams.length) return;
      await this.write(key, scope, { ...doc, exams: remaining });
    });
  }

  loadCatalog(key: string, scope: LesionDetailsScope, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).catalog);
  }

  saveCatalog(
    key: string,
    scope: LesionDetailsScope,
    items: WhealCharacteristic[],
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const catalog: CachedWhealCatalog = { items: [...items], fetchedAt };
      await this.write(key, scope, { ...doc, catalog });
      return catalog;
    });
  }

  loadDraft(key: string, scope: LesionDetailsScope, examId: string, subtype: LesionSubtype, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).drafts
      .find((draft) => draft.examId === examId && draft.subtype === subtype));
  }

  saveDraft(
    key: string,
    scope: LesionDetailsScope,
    draft: CachedLesionDraft,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, draft.savedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const keep = doc.drafts.filter(
        (item) => !(item.examId === draft.examId && item.subtype === draft.subtype),
      );
      await this.write(key, scope, { ...doc, drafts: [draft, ...keep].slice(0, 16) });
      return draft;
    });
  }

  clearDraft(
    key: string,
    scope: LesionDetailsScope,
    examId: string,
    subtype: LesionSubtype,
    now: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const remaining = doc.drafts.filter(
        (item) => !(item.examId === examId && item.subtype === subtype),
      );
      if (remaining.length === doc.drafts.length) return;
      await this.write(key, scope, { ...doc, drafts: remaining });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: LesionDetailsScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: LesionDetailsScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.exams) || !Array.isArray(doc.drafts)) {
      throw new Error('Invalid lesion details cache');
    }

    const validWindow = (value: unknown, maxAge: number): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < maxAge;

    const exams = doc.exams.flatMap((entry: unknown): CachedLesionExam[] => {
      if (!isObject(entry) || typeof entry.examId !== 'string' || !Array.isArray(entry.items) ||
          typeof entry.fetchedAt !== 'number') {
        throw new Error('Invalid cached lesion exam');
      }
      if (!validWindow(entry.fetchedAt, tableRetention)) return [];
      const subtype = entry.subtype === 'CAP' || entry.subtype === 'MAN' ? entry.subtype : undefined;
      const items = entry.items.map((item) => readLesionDetail(item, true));
      return [{ examId: entry.examId, ...(subtype ? { subtype } : {}), items, fetchedAt: entry.fetchedAt }];
    });

    let catalog: CachedWhealCatalog | undefined;
    if (doc.catalog !== undefined) {
      if (!isObject(doc.catalog) || !Array.isArray(doc.catalog.items) || typeof doc.catalog.fetchedAt !== 'number') {
        throw new Error('Invalid cached wheal catalog');
      }
      if (validWindow(doc.catalog.fetchedAt, catalogRetention)) {
        catalog = {
          items: doc.catalog.items.map((item) => readWhealCharacteristic(item, true)),
          fetchedAt: doc.catalog.fetchedAt,
        };
      }
    }

    const drafts = doc.drafts.flatMap((entry: unknown): CachedLesionDraft[] => {
      if (!isObject(entry) || typeof entry.examId !== 'string' ||
          (entry.subtype !== 'CAP' && entry.subtype !== 'MAN') ||
          !Array.isArray(entry.rows) || typeof entry.savedAt !== 'number') {
        throw new Error('Invalid cached lesion draft');
      }
      if (!validWindow(entry.savedAt, draftRetention)) return [];
      return [{
        examId: entry.examId,
        subtype: entry.subtype,
        rows: entry.rows.map(readDraftRow),
        savedAt: entry.savedAt,
      }];
    });

    return { version: 1, exams, ...(catalog ? { catalog } : {}), drafts };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
