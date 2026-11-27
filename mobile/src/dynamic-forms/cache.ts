import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { answerRetention, templateRetention } from './contracts.ts';
import type {
  AnswerDraft, AnswerMap, AnswerValueEntry, DynamicFormsScope, RecordAnswer,
  TemplateDetail, TemplateSummary,
} from './contracts.ts';
import { readRecordAnswer, readTemplateDetail, readTemplateSummary } from './repository.ts';

export type CachedTemplateList = { items: TemplateSummary[]; fetchedAt: number };
export type CachedTemplateDetail = TemplateDetail & { fetchedAt: number };
export type CachedRecordAnswers = {
  recordId: string;
  templateId: string;
  templateVersion: string;
  items: RecordAnswer[];
  fetchedAt: number;
};

type TemplateVersionEntry = { key: string; result: CachedTemplateDetail };
type RecordAnswerEntry = { recordId: string; result: CachedRecordAnswers };
type DraftEntry = { key: string; draft: AnswerDraft };

type CacheDocument = {
  version: 1;
  templateList?: CachedTemplateList;
  templates: TemplateVersionEntry[];
  answers: RecordAnswerEntry[];
  drafts: DraftEntry[];
};

const emptyDoc = (): CacheDocument => ({
  version: 1,
  templates: [],
  answers: [],
  drafts: [],
});

const aad = (scope: DynamicFormsScope) => JSON.stringify([
  'dynamic-forms', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

export const templateVersionKey = (templateId: string, version: string) => `${templateId}@${version}`;
export const draftStorageKey = (recordId: string, templateId: string) => `${recordId}:${templateId}`;

function readAnswerMap(raw: unknown): AnswerMap {
  if (!isObject(raw)) throw new Error('Invalid answer map');
  const result: AnswerMap = {};
  for (const [questionId, value] of Object.entries(raw)) {
    if (!isObject(value)) throw new Error('Invalid answer entry');
    const entry: AnswerValueEntry = {};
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
    result[questionId] = entry;
  }
  return result;
}

function readDraft(raw: unknown): AnswerDraft {
  if (!isObject(raw) || typeof raw.recordId !== 'string' || typeof raw.templateId !== 'string' ||
      typeof raw.templateVersion !== 'string' || typeof raw.savedAt !== 'number' ||
      !Number.isFinite(raw.savedAt)) {
    throw new Error('Invalid dynamic form draft');
  }
  return {
    recordId: raw.recordId,
    templateId: raw.templateId,
    templateVersion: raw.templateVersion,
    answers: readAnswerMap(raw.answers),
    savedAt: raw.savedAt,
  };
}

export class DynamicFormsCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadTemplateList(key: string, scope: DynamicFormsScope, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).templateList);
  }

  saveTemplateList(key: string, scope: DynamicFormsScope, result: CachedTemplateList, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, { ...doc, templateList: result });
    });
  }

  loadTemplate(key: string, scope: DynamicFormsScope, templateId: string, version: string | undefined, now: number) {
    return this.enqueue(async () => {
      const doc = await this.read(key, scope, now);
      if (version) {
        return doc.templates.find((entry) => entry.key === templateVersionKey(templateId, version))?.result;
      }
      return doc.templates.find((entry) => entry.result.templateId === templateId)?.result;
    });
  }

  saveTemplate(key: string, scope: DynamicFormsScope, result: CachedTemplateDetail, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, result.fetchedAt).catch(emptyDoc);
      if (!current()) return;
      const entryKey = templateVersionKey(result.templateId, result.version);
      const keep = doc.templates.filter((entry) => entry.key !== entryKey);
      await this.write(key, scope, {
        ...doc,
        templates: [{ key: entryKey, result }, ...keep].slice(0, 24),
      });
    });
  }

  evictTemplate(key: string, scope: DynamicFormsScope, templateId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      await this.write(key, scope, {
        ...doc,
        templates: doc.templates.filter((entry) => entry.result.templateId !== templateId),
      });
    });
  }

  loadAnswers(key: string, scope: DynamicFormsScope, recordId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).answers
      .find((entry) => entry.recordId === recordId)?.result);
  }

  saveAnswers(key: string, scope: DynamicFormsScope, result: CachedRecordAnswers, current: () => boolean) {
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

  evictAnswers(key: string, scope: DynamicFormsScope, recordId: string, now: number, current: () => boolean) {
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

  loadDraft(key: string, scope: DynamicFormsScope, recordId: string, templateId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).drafts
      .find((entry) => entry.key === draftStorageKey(recordId, templateId))?.draft);
  }

  saveDraft(key: string, scope: DynamicFormsScope, draft: AnswerDraft, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, draft.savedAt).catch(emptyDoc);
      if (!current()) return;
      const storageKey = draftStorageKey(draft.recordId, draft.templateId);
      const keep = doc.drafts.filter((entry) => entry.key !== storageKey);
      await this.write(key, scope, {
        ...doc,
        drafts: [{ key: storageKey, draft }, ...keep].slice(0, 24),
      });
    });
  }

  removeDraft(key: string, scope: DynamicFormsScope, recordId: string, templateId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const storageKey = draftStorageKey(recordId, templateId);
      await this.write(key, scope, {
        ...doc,
        drafts: doc.drafts.filter((entry) => entry.key !== storageKey),
      });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: DynamicFormsScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: DynamicFormsScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.templates) ||
        !Array.isArray(doc.answers) || !Array.isArray(doc.drafts)) {
      throw new Error('Invalid dynamic-forms cache');
    }

    const validTemplateTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < templateRetention;
    const validAnswerTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < answerRetention;

    let templateList: CachedTemplateList | undefined;
    if (doc.templateList !== undefined) {
      if (!isObject(doc.templateList) || !Array.isArray(doc.templateList.items)) {
        throw new Error('Invalid cached template list');
      }
      if (validTemplateTime(doc.templateList.fetchedAt)) {
        templateList = {
          items: doc.templateList.items.map((item) => readTemplateSummary(item, undefined, true)),
          fetchedAt: doc.templateList.fetchedAt,
        };
      }
    }

    const templates = doc.templates.flatMap((entry: unknown): TemplateVersionEntry[] => {
      if (!isObject(entry) || typeof entry.key !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached template detail');
      }
      if (!validTemplateTime(entry.result.fetchedAt)) return [];
      const detail = readTemplateDetail(entry.result, undefined, true);
      return [{ key: entry.key, result: { ...detail, fetchedAt: entry.result.fetchedAt } }];
    });

    const answers = doc.answers.flatMap((entry: unknown): RecordAnswerEntry[] => {
      if (!isObject(entry) || typeof entry.recordId !== 'string' || !isObject(entry.result)) {
        throw new Error('Invalid cached record answers');
      }
      const { recordId, templateId, templateVersion, items, fetchedAt } = entry.result;
      if (typeof recordId !== 'string' || typeof templateId !== 'string' ||
          typeof templateVersion !== 'string' || !Array.isArray(items)) {
        throw new Error('Invalid cached record answers');
      }
      if (!validAnswerTime(fetchedAt)) return [];
      return [{
        recordId: entry.recordId,
        result: {
          recordId,
          templateId,
          templateVersion,
          items: items.map((item) => readRecordAnswer(item, true)),
          fetchedAt,
        },
      }];
    });

    const drafts = doc.drafts.flatMap((entry: unknown): DraftEntry[] => {
      if (!isObject(entry) || typeof entry.key !== 'string') throw new Error('Invalid cached draft');
      const draft = readDraft(entry.draft);
      if (!validAnswerTime(draft.savedAt)) return [];
      return [{ key: entry.key, draft }];
    });

    return { version: 1, ...(templateList ? { templateList } : {}), templates, answers, drafts };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
