import { isObject } from '../auth/contracts.ts';
import type { RecordAnswer } from '../dynamic-forms/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { intakeRetention, isIntakeRecordStatus } from './contracts.ts';
import type {
  IntakeAnswerEntry, IntakeAnswerMap, IntakeBranch, IntakeDraft, IntakeRecordSummary,
  MatrixRow, PatientIntakeScope,
} from './contracts.ts';
import { readIntakeAnswer } from './repository.ts';

export type CachedIntakeAnswers = {
  recordId: string;
  templateId: string;
  templateVersion: string;
  items: RecordAnswer[];
  fetchedAt: number;
};

type AnswerEntry = { recordId: string; result: CachedIntakeAnswers };
type DraftEntry = { draftKey: string; draft: IntakeDraft };

type CacheDocument = {
  version: 1;
  records?: { items: IntakeRecordSummary[]; fetchedAt: number };
  answers: AnswerEntry[];
  drafts: DraftEntry[];
};

const emptyDoc = (): CacheDocument => ({
  version: 1,
  answers: [],
  drafts: [],
});

const aad = (scope: PatientIntakeScope) => JSON.stringify([
  'patient-intake', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

export function intakeDraftKey(branch: IntakeBranch, recordId?: string): string {
  return recordId ? `record:${recordId}` : `new:${branch}`;
}

function readMatrixRows(raw: unknown): MatrixRow[] {
  if (!Array.isArray(raw)) throw new Error('Invalid matrix rows');
  return raw.map((row) => {
    if (!isObject(row)) throw new Error('Invalid matrix row');
    const out: MatrixRow = {};
    for (const [key, val] of Object.entries(row)) {
      if (typeof val !== 'string') throw new Error('Invalid matrix cell');
      out[key] = val;
    }
    return out;
  });
}

function readAnswerMap(raw: unknown): IntakeAnswerMap {
  if (!isObject(raw)) throw new Error('Invalid intake answer map');
  const result: IntakeAnswerMap = {};
  for (const [questionId, value] of Object.entries(raw)) {
    if (!isObject(value)) throw new Error('Invalid intake answer entry');
    const entry: IntakeAnswerEntry = {};
    if (value.questionOptionId !== undefined) {
      if (typeof value.questionOptionId !== 'number' || !Number.isSafeInteger(value.questionOptionId)) {
        throw new Error('Invalid option id');
      }
      entry.questionOptionId = value.questionOptionId;
    }
    if (value.optionValue !== undefined) {
      if (typeof value.optionValue !== 'string') throw new Error('Invalid option value');
      entry.optionValue = value.optionValue;
    }
    if (value.selectedValues !== undefined) {
      if (!Array.isArray(value.selectedValues) || !value.selectedValues.every((v) => typeof v === 'string')) {
        throw new Error('Invalid selected values');
      }
      entry.selectedValues = [...value.selectedValues];
    }
    if (value.answerText !== undefined) {
      if (typeof value.answerText !== 'string') throw new Error('Invalid answer text');
      entry.answerText = value.answerText;
    }
    if (value.attachmentIds !== undefined) {
      if (!Array.isArray(value.attachmentIds) || !value.attachmentIds.every((v) => typeof v === 'string')) {
        throw new Error('Invalid attachment ids');
      }
      entry.attachmentIds = [...value.attachmentIds];
    }
    if (value.matrixRows !== undefined) {
      entry.matrixRows = readMatrixRows(value.matrixRows);
    }
    result[questionId] = entry;
  }
  return result;
}

function readDraft(raw: unknown): IntakeDraft {
  if (!isObject(raw) || typeof raw.draftKey !== 'string' ||
      (raw.recordId !== undefined && typeof raw.recordId !== 'string') ||
      (raw.branch !== 'A' && raw.branch !== 'B') ||
      typeof raw.templateId !== 'string' || typeof raw.templateVersion !== 'string' ||
      typeof raw.savedAt !== 'number' || !Number.isFinite(raw.savedAt)) {
    throw new Error('Invalid intake draft');
  }
  return {
    draftKey: raw.draftKey,
    ...(raw.recordId ? { recordId: raw.recordId } : {}),
    branch: raw.branch,
    templateId: raw.templateId,
    templateVersion: raw.templateVersion,
    answers: readAnswerMap(raw.answers),
    savedAt: raw.savedAt,
  };
}

function readRecordSummary(raw: unknown): IntakeRecordSummary {
  if (!isObject(raw) || typeof raw.recordId !== 'string' || typeof raw.templateId !== 'string' ||
      (raw.branch !== 'A' && raw.branch !== 'B') || !isIntakeRecordStatus(raw.status) ||
      (raw.updatedAt !== undefined && typeof raw.updatedAt !== 'string')) {
    throw new Error('Invalid intake record summary');
  }
  return {
    recordId: raw.recordId,
    templateId: raw.templateId,
    branch: raw.branch,
    status: raw.status,
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export class PatientIntakeCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadRecords(key: string, scope: PatientIntakeScope, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).records);
  }

  saveRecords(
    key: string,
    scope: PatientIntakeScope,
    items: IntakeRecordSummary[],
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, { ...doc, records: { items: items.map((r) => ({ ...r })), fetchedAt } });
    });
  }

  loadAnswers(key: string, scope: PatientIntakeScope, recordId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).answers
      .find((entry) => entry.recordId === recordId)?.result);
  }

  saveAnswers(key: string, scope: PatientIntakeScope, result: CachedIntakeAnswers, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const keep = doc.answers.filter((entry) => entry.recordId !== result.recordId);
      await this.write(key, scope, {
        ...doc,
        answers: [{ recordId: result.recordId, result }, ...keep].slice(0, 24),
      });
    });
  }

  evictAnswers(key: string, scope: PatientIntakeScope, recordId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, {
        ...doc,
        answers: doc.answers.filter((entry) => entry.recordId !== recordId),
      });
    });
  }

  loadDraft(key: string, scope: PatientIntakeScope, draftKey: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).drafts
      .find((entry) => entry.draftKey === draftKey)?.draft);
  }

  saveDraft(key: string, scope: PatientIntakeScope, draft: IntakeDraft, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, draft.savedAt).catch(emptyDoc);
      if (!current()) return;
      const keep = doc.drafts.filter((entry) => entry.draftKey !== draft.draftKey);
      await this.write(key, scope, {
        ...doc,
        drafts: [{ draftKey: draft.draftKey, draft }, ...keep].slice(0, 24),
      });
    });
  }

  removeDraft(key: string, scope: PatientIntakeScope, draftKey: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, {
        ...doc,
        drafts: doc.drafts.filter((entry) => entry.draftKey !== draftKey),
      });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: PatientIntakeScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: PatientIntakeScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.answers) || !Array.isArray(doc.drafts)) {
      throw new Error('Invalid patient-intake cache');
    }

    const validTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < intakeRetention;

    let records: CacheDocument['records'];
    if (doc.records !== undefined) {
      if (!isObject(doc.records) || !Array.isArray(doc.records.items)) {
        throw new Error('Invalid cached intake records');
      }
      if (validTime(doc.records.fetchedAt)) {
        records = {
          items: doc.records.items.map(readRecordSummary),
          fetchedAt: doc.records.fetchedAt,
        };
      }
    }

    const answers = doc.answers.flatMap((entry: unknown): AnswerEntry[] => {
      if (!isObject(entry) || typeof entry.recordId !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached intake answers');
      }
      const { recordId, templateId, templateVersion, items, fetchedAt } = entry.result;
      if (typeof recordId !== 'string' || typeof templateId !== 'string' ||
          typeof templateVersion !== 'string' || !Array.isArray(items)) {
        throw new Error('Invalid cached intake answers');
      }
      if (!validTime(fetchedAt)) return [];
      return [{
        recordId: entry.recordId,
        result: {
          recordId,
          templateId,
          templateVersion,
          items: items.map((item) => readIntakeAnswer(item, true)),
          fetchedAt,
        },
      }];
    });

    const drafts = doc.drafts.flatMap((entry: unknown): DraftEntry[] => {
      if (!isObject(entry) || typeof entry.draftKey !== 'string') throw new Error('Invalid cached intake draft');
      const draft = readDraft(entry.draft);
      if (!validTime(draft.savedAt)) return [];
      return [{ draftKey: entry.draftKey, draft }];
    });

    return { version: 1, ...(records ? { records } : {}), answers, drafts };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
