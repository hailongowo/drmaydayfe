import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import {
  isExamType, retention, sanitizeExamDetailForRole, sanitizeListItemForRole,
} from './contracts.ts';
import type {
  EncountersScope, ExamDetail, ExamListItem, LocalDraft, PatientFollowUp,
} from './contracts.ts';
import { readExamDetail, readExamListItem, readPatientFollowUp } from './repository.ts';

export type CachedExamList = { items: ExamListItem[]; fetchedAt: number };
export type CachedExamDetail = ExamDetail & { fetchedAt: number };
export type CachedPatientFollowUp = PatientFollowUp & { fetchedAt: number };

type ListEntry = { recordId: string; result: CachedExamList };
type DetailEntry = { examId: string; result: CachedExamDetail };
type FollowUpEntry = { examId: string; result: CachedPatientFollowUp };
type DraftEntry = { key: string; draft: LocalDraft };

type CacheDocument = {
  version: 1;
  lists: ListEntry[];
  details: DetailEntry[];
  followUps: FollowUpEntry[];
  drafts: DraftEntry[];
};

const emptyDoc = (): CacheDocument => ({
  version: 1,
  lists: [],
  details: [],
  followUps: [],
  drafts: [],
});

const aad = (scope: EncountersScope) => JSON.stringify([
  'encounters', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

function readLocalDraft(raw: unknown): LocalDraft {
  if (!isObject(raw) || typeof raw.savedAt !== 'number' || !Number.isFinite(raw.savedAt)) {
    throw new Error('Invalid encounter draft');
  }
  if (raw.kind === 'exam') {
    if (typeof raw.recordId !== 'string' || typeof raw.maPhongKham !== 'string' ||
        typeof raw.ngayKham !== 'string' || typeof raw.lanKhamThu !== 'string' ||
        (raw.loaiPhienKham !== undefined && !isExamType(raw.loaiPhienKham)) || typeof raw.luuHuyetThanh !== 'boolean' ||
        typeof raw.sot !== 'boolean' || typeof raw.sotNhietDoC !== 'string' ||
        typeof raw.ngayHenTaiKham !== 'string' || typeof raw.tomTatBuoiKham !== 'string' ||
        typeof raw.huongXuTriLanSau !== 'string' || typeof raw.danDo !== 'string') {
      throw new Error('Invalid exam draft');
    }
    return {
      kind: 'exam',
      recordId: raw.recordId,
      ...(typeof raw.examId === 'string' ? { examId: raw.examId } : {}),
      maPhongKham: raw.maPhongKham,
      ngayKham: raw.ngayKham,
      lanKhamThu: raw.lanKhamThu,
      loaiPhienKham: raw.loaiPhienKham,
      luuHuyetThanh: raw.luuHuyetThanh,
      sot: raw.sot,
      sotNhietDoC: raw.sotNhietDoC,
      ngayHenTaiKham: raw.ngayHenTaiKham,
      tomTatBuoiKham: raw.tomTatBuoiKham,
      huongXuTriLanSau: raw.huongXuTriLanSau,
      danDo: raw.danDo,
      savedAt: raw.savedAt,
    };
  }
  if (raw.kind === 'follow-up') {
    if (typeof raw.examId !== 'string' || typeof raw.tuanThu !== 'string' ||
        !Array.isArray(raw.lyDo) || !raw.lyDo.every((item) => typeof item === 'string') ||
        typeof raw.hasTacDungPhu !== 'boolean' || typeof raw.tacDungPhu !== 'string' ||
        typeof raw.dapUng !== 'string' || typeof raw.cauHoi !== 'string' ||
        !Array.isArray(raw.attachmentIds) || !raw.attachmentIds.every((item) => typeof item === 'string')) {
      throw new Error('Invalid follow-up draft');
    }
    return {
      kind: 'follow-up',
      examId: raw.examId,
      tuanThu: raw.tuanThu,
      lyDo: [...raw.lyDo],
      hasTacDungPhu: raw.hasTacDungPhu,
      tacDungPhu: raw.tacDungPhu,
      dapUng: raw.dapUng,
      cauHoi: raw.cauHoi,
      attachmentIds: [...raw.attachmentIds],
      savedAt: raw.savedAt,
    };
  }
  throw new Error('Unknown draft kind');
}

export class EncountersCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadList(key: string, scope: EncountersScope, recordId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).lists
      .find((entry) => entry.recordId === recordId)?.result);
  }

  saveList(key: string, scope: EncountersScope, recordId: string, result: CachedExamList, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const sanitized: CachedExamList = {
        items: result.items.map((item) => sanitizeListItemForRole(item, scope.role)),
        fetchedAt: result.fetchedAt,
      };
      const keep = doc.lists.filter((entry) => entry.recordId !== recordId);
      await this.write(key, scope, { ...doc, lists: [{ recordId, result: sanitized }, ...keep].slice(0, 16) });
    });
  }

  loadDetail(key: string, scope: EncountersScope, examId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).details
      .find((entry) => entry.examId === examId)?.result);
  }

  saveDetail(key: string, scope: EncountersScope, examId: string, result: CachedExamDetail, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const sanitized: CachedExamDetail = {
        ...sanitizeExamDetailForRole(result, scope.role),
        fetchedAt: result.fetchedAt,
      };
      const keep = doc.details.filter((entry) => entry.examId !== examId);
      await this.write(key, scope, { ...doc, details: [{ examId, result: sanitized }, ...keep].slice(0, 24) });
    });
  }

  evictDetail(key: string, scope: EncountersScope, examId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, {
        ...doc,
        details: doc.details.filter((entry) => entry.examId !== examId),
        followUps: doc.followUps.filter((entry) => entry.examId !== examId),
      });
    });
  }

  loadFollowUp(key: string, scope: EncountersScope, examId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).followUps
      .find((entry) => entry.examId === examId)?.result);
  }

  saveFollowUp(
    key: string,
    scope: EncountersScope,
    examId: string,
    result: CachedPatientFollowUp,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const keep = doc.followUps.filter((entry) => entry.examId !== examId);
      await this.write(key, scope, { ...doc, followUps: [{ examId, result }, ...keep].slice(0, 24) });
    });
  }

  loadDraft(key: string, scope: EncountersScope, draftKey: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).drafts
      .find((entry) => entry.key === draftKey)?.draft);
  }

  saveDraft(key: string, scope: EncountersScope, draftKey: string, draft: LocalDraft, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, draft.savedAt).catch(emptyDoc);
      if (!current()) return;
      const keep = doc.drafts.filter((entry) => entry.key !== draftKey);
      await this.write(key, scope, { ...doc, drafts: [{ key: draftKey, draft }, ...keep].slice(0, 16) });
    });
  }

  removeDraft(key: string, scope: EncountersScope, draftKey: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, { ...doc, drafts: doc.drafts.filter((entry) => entry.key !== draftKey) });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: EncountersScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: EncountersScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.lists) ||
        !Array.isArray(doc.details) || !Array.isArray(doc.followUps) || !Array.isArray(doc.drafts)) {
      throw new Error('Invalid encounters cache');
    }
    const validTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < retention;

    const lists = doc.lists.flatMap((entry: unknown): ListEntry[] => {
      if (!isObject(entry) || typeof entry.recordId !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached exam list');
      }
      const { items, fetchedAt } = entry.result;
      if (!Array.isArray(items) || typeof fetchedAt !== 'number') throw new Error('Invalid cached exam list');
      if (!validTime(fetchedAt)) return [];
      return [{
        recordId: entry.recordId,
        result: {
          items: items.map((item) => sanitizeListItemForRole(readExamListItem(item, true), scope.role)),
          fetchedAt,
        },
      }];
    });

    const details = doc.details.flatMap((entry: unknown): DetailEntry[] => {
      if (!isObject(entry) || typeof entry.examId !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached exam detail');
      }
      const { fetchedAt } = entry.result;
      if (typeof fetchedAt !== 'number') throw new Error('Invalid cached exam detail');
      if (!validTime(fetchedAt)) return [];
      return [{
        examId: entry.examId,
        result: { ...sanitizeExamDetailForRole(readExamDetail(entry.result, true), scope.role), fetchedAt },
      }];
    });

    const followUps = doc.followUps.flatMap((entry: unknown): FollowUpEntry[] => {
      if (!isObject(entry) || typeof entry.examId !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached follow-up');
      }
      const { fetchedAt } = entry.result;
      if (typeof fetchedAt !== 'number') throw new Error('Invalid cached follow-up');
      if (!validTime(fetchedAt)) return [];
      return [{
        examId: entry.examId,
        result: { ...readPatientFollowUp(entry.result, true), fetchedAt },
      }];
    });

    const drafts = doc.drafts.flatMap((entry: unknown): DraftEntry[] => {
      if (!isObject(entry) || typeof entry.key !== 'string') throw new Error('Invalid cached draft');
      const draft = readLocalDraft(entry.draft);
      if (!validTime(draft.savedAt)) return [];
      return [{ key: entry.key, draft }];
    });

    return { version: 1, lists, details, followUps, drafts };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
