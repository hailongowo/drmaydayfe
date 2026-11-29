import { ProfileError } from '../profile/contracts.ts';
import type {
  CachedLesionDraft, CachedLesionExam, CachedWhealCatalog, LesionDetailsCache,
} from './cache.ts';
import {
  buildAddLesionDetailsBulkBody, buildUpdateLesionDetailBody, buildWhealCharacteristicBody,
  canEditLesionDetails, canManageWhealCatalog, canViewLesionDetails, catalogFreshness,
  catalogRetention, LesionDetailsError, normalizeExamIdInput, normalizeSubtype,
  tableFreshness, tableRetention,
} from './contracts.ts';
import type {
  LesionDetailEntry, LesionDetailRowInput, LesionDetailsAccess, LesionDetailsFieldErrors,
  LesionDetailsIssue, LesionDetailsScope, LesionDetailsSourceMode, LesionSubtype,
  WhealCharacteristic, WhealCharacteristicInput,
} from './contracts.ts';
import type { LesionDetailsRepository } from './repository.ts';

export type UnconfirmedLesionWrite = {
  examId: string;
  subtype: LesionSubtype;
  operation: 'add' | 'update' | 'delete';
  sentAt: number;
};

export type LesionDetailsSnapshot = {
  source: LesionDetailsSourceMode;
  role: string;
  online: boolean;
  examId: string;
  subtype: LesionSubtype;
  examLabel?: string;
  list?: CachedLesionExam;
  cached: boolean;
  reading: boolean;
  readIssue?: LesionDetailsIssue;
  catalog?: CachedWhealCatalog;
  catalogCached: boolean;
  catalogReading: boolean;
  catalogIssue?: LesionDetailsIssue;
  catalogUnsupported: boolean;
  draft?: CachedLesionDraft;
  submitting: boolean;
  writeIssue?: LesionDetailsIssue;
  fieldErrors?: LesionDetailsFieldErrors;
  notice?: string;
  unconfirmedWrite?: UnconfirmedLesionWrite;
};

const initial = (source: LesionDetailsSourceMode): LesionDetailsSnapshot => ({
  source,
  role: '',
  online: true,
  examId: source === 'mock' ? '83' : '',
  subtype: 'CAP',
  cached: false,
  reading: false,
  catalogCached: false,
  catalogReading: false,
  catalogUnsupported: false,
  submitting: false,
});

function toIssue(error: unknown, fallback: LesionDetailsIssue): LesionDetailsIssue {
  if (error instanceof LesionDetailsError) return error.issue;
  if (error instanceof ProfileError) return error.kind === 'offline' ? 'offline' : 'expired';
  return fallback;
}

export class LesionDetailsFeature {
  private readonly mode: LesionDetailsSourceMode;
  private readonly environment: string;
  private readonly repository: LesionDetailsRepository;
  private readonly cache: LesionDetailsCache;
  private readonly listeners = new Set<() => void>();
  private state: LesionDetailsSnapshot;
  private access?: LesionDetailsAccess;
  private key?: string;
  private scope?: LesionDetailsScope;
  private generation = 0;
  private active = false;
  private readController?: AbortController;
  private catalogController?: AbortController;
  private writeController?: AbortController;

  constructor(
    mode: LesionDetailsSourceMode,
    environment: string,
    repository: LesionDetailsRepository,
    cache: LesionDetailsCache,
  ) {
    this.mode = mode;
    this.environment = environment;
    this.repository = repository;
    this.cache = cache;
    this.state = initial(mode);
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  activate(access: LesionDetailsAccess, key: string, online: boolean, personId?: string) {
    this.abortAll();
    this.generation += 1;
    this.access = access;
    this.key = key;
    this.scope = {
      accountId: access.owner.accountId,
      role: access.owner.role,
      environment: this.environment,
      source: this.mode,
      ...(personId ? { personId } : {}),
    };
    this.active = false;
    this.state = {
      ...initial(this.mode),
      role: access.owner.role,
      online,
    };
    this.emit();
  }

  setPersonId(personId?: string) {
    if (!this.scope || !personId || this.scope.personId === personId) return;
    this.scope = { ...this.scope, personId };
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.state = { ...this.state, online };
    this.emit();
    if (online && this.active) {
      void this.loadExam(this.state.examId, false, this.state.subtype);
      void this.loadCatalog(false);
    }
  }

  open() {
    this.active = true;
    void this.loadExam(this.state.examId, false, this.state.subtype);
    void this.loadCatalog(false);
  }

  leave() {
    this.active = false;
  }

  async refresh(force = false): Promise<void> {
    if (!this.active) return;
    await Promise.all([
      this.loadExam(this.state.examId, force, this.state.subtype),
      this.loadCatalog(force),
    ]);
  }

  tick() {
    const now = this.access?.now();
    if (now === undefined) return;
    let changed = false;
    let next = this.state;
    if (next.list && now - next.list.fetchedAt >= tableRetention) {
      next = { ...next, list: undefined, cached: false };
      changed = true;
    }
    if (next.catalog && now - next.catalog.fetchedAt >= catalogRetention) {
      next = { ...next, catalog: undefined, catalogCached: false };
      changed = true;
    }
    if (changed) {
      this.state = next;
      this.emit();
    }
  }

  stop() {
    this.generation += 1;
    this.active = false;
    this.abortAll();
    this.access = undefined;
    this.key = undefined;
    this.scope = undefined;
    this.state = initial(this.mode);
    this.emit();
  }

  openForExam(examId: string, subtype?: LesionSubtype, label?: string) {
    const trimmed = examId.trim();
    const nextExamId = trimmed || this.state.examId;
    const nextSubtype = subtype ?? this.state.subtype;
    const changed = nextExamId !== this.state.examId || nextSubtype !== this.state.subtype;
    this.state = {
      ...this.state,
      examId: nextExamId,
      subtype: nextSubtype,
      examLabel: label,
      list: changed ? undefined : this.state.list,
      cached: changed ? false : this.state.cached,
      draft: changed ? undefined : this.state.draft,
      readIssue: undefined,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
      unconfirmedWrite: changed ? undefined : this.state.unconfirmedWrite,
    };
    this.emit();
    if (this.active) {
      return Promise.all([
        this.loadExam(nextExamId, false, nextSubtype),
        this.loadCatalog(false),
      ]).then(() => undefined);
    }
    return Promise.resolve();
  }

  setSubtype(subtype: LesionSubtype) {
    if (subtype === this.state.subtype) return Promise.resolve();
    this.state = {
      ...this.state,
      subtype,
      draft: undefined,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
    };
    this.emit();
    return this.restoreDraft(this.state.examId, subtype);
  }

  clearFormFeedback() {
    if (!this.state.writeIssue && !this.state.fieldErrors && !this.state.notice) return;
    this.state = { ...this.state, writeIssue: undefined, fieldErrors: undefined, notice: undefined };
    this.emit();
  }

  private async restoreDraft(examId: string, subtype: LesionSubtype) {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return;
    const generation = this.generation;
    const draft = await this.cache.loadDraft(key, scope, examId, subtype, now).catch(() => undefined);
    if (this.generation !== generation || this.access !== access) return;
    if (this.state.examId === examId && this.state.subtype === subtype) {
      this.state = { ...this.state, draft };
      this.emit();
    }
  }

  async saveDraft(examId: string, subtype: LesionSubtype, rows: LesionDetailRowInput[]): Promise<void> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;
    const draft: CachedLesionDraft = {
      examId,
      subtype,
      rows: rows.map((row) => ({ ...row })),
      savedAt: now,
    };
    const saved = await this.cache.saveDraft(key, scope, draft, current).catch(() => undefined);
    if (!current()) return;
    this.state = {
      ...this.state,
      draft: saved ?? draft,
      notice: 'Đã lưu nháp trên máy.',
      writeIssue: undefined,
    };
    this.emit();
  }

  async loadExam(examIdInput: string, force = false, subtypeHint?: LesionSubtype): Promise<void> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return;
    if (!canViewLesionDetails(scope.role)) {
      this.state = { ...this.state, list: undefined, cached: false, reading: false, readIssue: 'forbidden' };
      this.emit();
      return;
    }

    let examId: string;
    try {
      examId = normalizeExamIdInput(examIdInput);
    } catch (error) {
      const fieldErrors = error instanceof LesionDetailsError ? error.fieldErrors : undefined;
      this.state = { ...this.state, readIssue: 'validation', fieldErrors, reading: false };
      this.emit();
      return;
    }

    this.readController?.abort();
    const controller = new AbortController();
    this.readController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    const switchingExam = examId !== this.state.examId;
    const requestedSubtype = subtypeHint ?? this.state.subtype;
    this.state = {
      ...this.state,
      examId,
      subtype: requestedSubtype,
      ...(switchingExam ? { examLabel: undefined, unconfirmedWrite: undefined, list: undefined, cached: false, draft: undefined } : {}),
      reading: true,
      readIssue: undefined,
      fieldErrors: undefined,
    };
    this.emit();

    const cachedEntry = await this.cache.loadExam(key, scope, examId, now).catch(() => undefined);
    if (!current() || this.readController !== controller) return;

    const effectiveSubtype = cachedEntry?.subtype ?? requestedSubtype;
    const draft = await this.cache.loadDraft(key, scope, examId, effectiveSubtype, now).catch(() => undefined);
    if (!current() || this.readController !== controller) return;

    const displayed = cachedEntry ?? (switchingExam ? undefined : this.state.list);
    const shouldFetch = this.state.online && (force || !cachedEntry || now - cachedEntry.fetchedAt >= tableFreshness);
    this.state = {
      ...this.state,
      examId,
      subtype: effectiveSubtype,
      list: displayed,
      cached: Boolean(cachedEntry),
      draft,
      readIssue: undefined,
      fieldErrors: undefined,
      reading: shouldFetch,
    };
    this.emit();

    if (!shouldFetch) return;

    try {
      const items = await this.repository.getList(access, scope, examId, controller.signal);
      if (!current() || this.readController !== controller) return;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return;
      const resolvedSubtype = items[0]?.loaiBenhAn ?? effectiveSubtype;
      const saved = await this.cache.saveExam(key, scope, examId, resolvedSubtype, items, fetchedAt, current)
        .catch(() => ({ examId, subtype: resolvedSubtype, items, fetchedAt }));
      const nextDraft = resolvedSubtype !== effectiveSubtype
        ? await this.cache.loadDraft(key, scope, examId, resolvedSubtype, fetchedAt).catch(() => undefined)
        : draft;
      if (!current() || this.readController !== controller) return;
      this.state = {
        ...this.state,
        examId,
        subtype: resolvedSubtype,
        list: saved ?? { examId, subtype: resolvedSubtype, items, fetchedAt },
        cached: false,
        draft: nextDraft,
        reading: false,
        readIssue: undefined,
      };
      this.emit();
    } catch (error) {
      if (!current() || this.readController !== controller) return;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, reading: false };
        this.emit();
        access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        const ts = access.now() ?? now;
        await this.cache.evictExam(key, scope, examId, ts, current).catch(() => undefined);
        if (!current() || this.readController !== controller) return;
        this.state = {
          ...this.state,
          list: undefined,
          cached: false,
          reading: false,
          readIssue: issue,
        };
        this.emit();
        return;
      }
      this.state = {
        ...this.state,
        reading: false,
        readIssue: issue,
      };
      this.emit();
    } finally {
      if (this.readController === controller) this.readController = undefined;
    }
  }

  async loadCatalog(force = false): Promise<void> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return;
    if (!canViewLesionDetails(scope.role)) return;

    this.catalogController?.abort();
    const controller = new AbortController();
    this.catalogController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    const cachedCatalog = await this.cache.loadCatalog(key, scope, now).catch(() => undefined);
    if (!current() || this.catalogController !== controller) return;

    const shouldFetch = this.state.online &&
      (force || !cachedCatalog || now - cachedCatalog.fetchedAt >= catalogFreshness);
    this.state = {
      ...this.state,
      catalog: cachedCatalog ?? this.state.catalog,
      catalogCached: Boolean(cachedCatalog),
      catalogReading: shouldFetch,
      catalogIssue: undefined,
    };
    this.emit();

    if (!shouldFetch) return;

    try {
      const items = await this.repository.listWhealCatalog(access, scope, controller.signal);
      if (!current() || this.catalogController !== controller) return;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return;
      const saved = await this.cache.saveCatalog(key, scope, items, fetchedAt, current)
        .catch(() => ({ items, fetchedAt }));
      if (!current() || this.catalogController !== controller) return;
      this.state = {
        ...this.state,
        catalog: saved ?? { items, fetchedAt },
        catalogCached: false,
        catalogReading: false,
        catalogIssue: undefined,
        catalogUnsupported: false,
      };
      this.emit();
    } catch (error) {
      if (!current() || this.catalogController !== controller) return;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, catalogReading: false };
        this.emit();
        access.invalidate('expired');
        return;
      }
      if (issue === 'unsupported') {
        this.state = {
          ...this.state,
          catalogReading: false,
          catalogUnsupported: true,
          catalogIssue: 'unsupported',
        };
        this.emit();
        return;
      }
      this.state = {
        ...this.state,
        catalogReading: false,
        catalogIssue: issue,
      };
      this.emit();
    } finally {
      if (this.catalogController === controller) this.catalogController = undefined;
    }
  }

  private knownWhealIds(): ReadonlySet<string> | undefined {
    const items = this.state.catalog?.items;
    if (!items || items.length === 0) return undefined;
    return new Set(items.map((item) => item.maDacDiemSanPhu));
  }

  async addBulk(
    examIdRaw: string,
    subtypeRaw: LesionSubtype,
    rows: LesionDetailRowInput[],
  ): Promise<LesionDetailEntry[] | undefined> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return undefined;
    if (this.state.submitting || this.writeController) return undefined;
    if (!canEditLesionDetails(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }
    if (this.state.unconfirmedWrite) {
      this.state = { ...this.state, writeIssue: 'uncertain', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }

    const knownIds = this.knownWhealIds();
    let validatedExamId: string;
    let validatedSubtype: LesionSubtype;
    try {
      validatedSubtype = normalizeSubtype(subtypeRaw);
      validatedExamId = buildAddLesionDetailsBulkBody(examIdRaw, validatedSubtype, rows, knownIds).exam_id;
    } catch (error) {
      const fieldErrors = error instanceof LesionDetailsError ? error.fieldErrors : undefined;
      this.state = { ...this.state, writeIssue: 'validation', fieldErrors, notice: undefined };
      this.emit();
      return undefined;
    }

    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }

    const controller = new AbortController();
    this.writeController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    this.state = {
      ...this.state,
      submitting: true,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
    };
    this.emit();

    try {
      const added = await this.repository.addBulk(
        access, scope, validatedExamId, validatedSubtype, rows, knownIds, controller.signal,
      );
      if (!current() || this.writeController !== controller) return undefined;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return undefined;
      const merged = await this.cache.appendEntries(
        key, scope, validatedExamId, validatedSubtype, added, fetchedAt, current,
      ).catch(() => undefined);
      await this.cache.clearDraft(key, scope, validatedExamId, validatedSubtype, fetchedAt, current)
        .catch(() => undefined);
      if (!current() || this.writeController !== controller) return undefined;
      this.state = {
        ...this.state,
        examId: validatedExamId,
        subtype: added[0]?.loaiBenhAn ?? validatedSubtype,
        list: merged ?? {
          examId: validatedExamId,
          subtype: added[0]?.loaiBenhAn ?? validatedSubtype,
          items: [...(this.state.list?.examId === validatedExamId ? this.state.list.items : []), ...added],
          fetchedAt,
        },
        cached: false,
        draft: undefined,
        submitting: false,
        writeIssue: undefined,
        fieldErrors: undefined,
        unconfirmedWrite: undefined,
        notice: `Đã thêm ${added.length} dòng chi tiết tổn thương.`,
      };
      this.emit();
      return added;
    } catch (error) {
      if (!current() || this.writeController !== controller) return undefined;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, submitting: false };
        this.emit();
        access.invalidate('expired');
        return undefined;
      }
      if (issue === 'offline-after' || issue === 'timeout') {
        this.state = {
          ...this.state,
          submitting: false,
          writeIssue: issue,
          unconfirmedWrite: {
            examId: validatedExamId,
            subtype: validatedSubtype,
            operation: 'add',
            sentAt: access.now() ?? now,
          },
        };
        this.emit();
        return undefined;
      }
      this.state = { ...this.state, submitting: false, writeIssue: issue };
      this.emit();
      return undefined;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  async updateDetail(
    id: string,
    subtypeRaw: LesionSubtype,
    row: LesionDetailRowInput,
  ): Promise<LesionDetailEntry | undefined> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return undefined;
    if (this.state.submitting || this.writeController) return undefined;
    if (!canEditLesionDetails(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }
    if (this.state.unconfirmedWrite) {
      this.state = { ...this.state, writeIssue: 'uncertain', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }

    const knownIds = this.knownWhealIds();
    let subtype: LesionSubtype;
    try {
      subtype = normalizeSubtype(subtypeRaw);
      buildUpdateLesionDetailBody(subtype, row, knownIds);
    } catch (error) {
      const fieldErrors = error instanceof LesionDetailsError ? error.fieldErrors : undefined;
      this.state = { ...this.state, writeIssue: 'validation', fieldErrors, notice: undefined };
      this.emit();
      return undefined;
    }

    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }

    const controller = new AbortController();
    this.writeController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    this.state = {
      ...this.state,
      submitting: true,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
    };
    this.emit();

    try {
      const updated = await this.repository.update(
        access, scope, id, subtype, row, knownIds, controller.signal,
      );
      if (!current() || this.writeController !== controller) return undefined;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return undefined;
      const merged = await this.cache.replaceEntry(key, scope, updated, fetchedAt, current)
        .catch(() => undefined);
      if (!current() || this.writeController !== controller) return undefined;
      this.state = {
        ...this.state,
        list: merged ?? this.state.list,
        cached: false,
        submitting: false,
        writeIssue: undefined,
        fieldErrors: undefined,
        unconfirmedWrite: undefined,
        notice: 'Đã cập nhật dòng chi tiết tổn thương.',
      };
      this.emit();
      return updated;
    } catch (error) {
      if (!current() || this.writeController !== controller) return undefined;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, submitting: false };
        this.emit();
        access.invalidate('expired');
        return undefined;
      }
      if (issue === 'offline-after' || issue === 'timeout') {
        this.state = {
          ...this.state,
          submitting: false,
          writeIssue: issue,
          unconfirmedWrite: {
            examId: this.state.examId,
            subtype,
            operation: 'update',
            sentAt: access.now() ?? now,
          },
        };
        this.emit();
        return undefined;
      }
      this.state = { ...this.state, submitting: false, writeIssue: issue };
      this.emit();
      return undefined;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  async deleteDetail(id: string, subtypeRaw: LesionSubtype): Promise<boolean> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return false;
    if (this.state.submitting || this.writeController) return false;
    if (!canEditLesionDetails(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return false;
    }
    if (this.state.unconfirmedWrite) {
      this.state = { ...this.state, writeIssue: 'uncertain', fieldErrors: undefined, notice: undefined };
      this.emit();
      return false;
    }

    let subtype: LesionSubtype;
    try {
      subtype = normalizeSubtype(subtypeRaw);
    } catch (error) {
      const fieldErrors = error instanceof LesionDetailsError ? error.fieldErrors : undefined;
      this.state = { ...this.state, writeIssue: 'validation', fieldErrors, notice: undefined };
      this.emit();
      return false;
    }

    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline', fieldErrors: undefined, notice: undefined };
      this.emit();
      return false;
    }

    const controller = new AbortController();
    this.writeController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;
    const examId = this.state.examId;

    this.state = {
      ...this.state,
      submitting: true,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
    };
    this.emit();

    try {
      await this.repository.remove(access, scope, id, subtype, controller.signal);
      if (!current() || this.writeController !== controller) return false;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return false;
      const merged = await this.cache.removeEntry(key, scope, examId, id, subtype, fetchedAt, current)
        .catch(() => undefined);
      if (!current() || this.writeController !== controller) return false;
      this.state = {
        ...this.state,
        list: merged ?? (this.state.list ? {
          ...this.state.list,
          items: this.state.list.items.filter(
            (item) => !(item.lesionDetailId === id && item.loaiBenhAn === subtype),
          ),
          fetchedAt,
        } : undefined),
        cached: false,
        submitting: false,
        writeIssue: undefined,
        unconfirmedWrite: undefined,
        notice: 'Đã xóa dòng chi tiết tổn thương.',
      };
      this.emit();
      return true;
    } catch (error) {
      if (!current() || this.writeController !== controller) return false;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, submitting: false };
        this.emit();
        access.invalidate('expired');
        return false;
      }
      if (issue === 'offline-after' || issue === 'timeout') {
        this.state = {
          ...this.state,
          submitting: false,
          writeIssue: issue,
          unconfirmedWrite: {
            examId,
            subtype,
            operation: 'delete',
            sentAt: access.now() ?? now,
          },
        };
        this.emit();
        return false;
      }
      this.state = { ...this.state, submitting: false, writeIssue: issue };
      this.emit();
      return false;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  async reconcile(): Promise<boolean> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const pending = this.state.unconfirmedWrite;
    const now = access?.now();
    if (!access || !key || !scope || !pending || now === undefined) return false;
    if (this.state.submitting || this.writeController) return false;
    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline' };
      this.emit();
      return false;
    }

    const controller = new AbortController();
    this.writeController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    this.state = { ...this.state, submitting: true, writeIssue: undefined, notice: undefined };
    this.emit();

    try {
      const items = await this.repository.getList(access, scope, pending.examId, controller.signal);
      if (!current() || this.writeController !== controller) return false;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return false;
      const resolvedSubtype = items[0]?.loaiBenhAn ?? pending.subtype;
      const saved = await this.cache.saveExam(
        key, scope, pending.examId, resolvedSubtype, items, fetchedAt, current,
      ).catch(() => ({ examId: pending.examId, subtype: resolvedSubtype, items, fetchedAt }));
      if (!current() || this.writeController !== controller) return false;
      this.state = {
        ...this.state,
        examId: pending.examId,
        subtype: resolvedSubtype,
        list: saved ?? { examId: pending.examId, subtype: resolvedSubtype, items, fetchedAt },
        cached: false,
        submitting: false,
        writeIssue: undefined,
        unconfirmedWrite: undefined,
        notice: 'Đã đối soát bảng tổn thương từ hệ thống. Kiểm tra trước khi gửi tiếp.',
      };
      this.emit();
      return true;
    } catch (error) {
      if (!current() || this.writeController !== controller) return false;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, submitting: false };
        this.emit();
        access.invalidate('expired');
        return false;
      }
      this.state = { ...this.state, submitting: false, writeIssue: issue };
      this.emit();
      return false;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  async createWheal(input: WhealCharacteristicInput): Promise<WhealCharacteristic | undefined> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return undefined;
    if (this.state.submitting || this.writeController) return undefined;
    if (!canManageWhealCatalog(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }
    try {
      buildWhealCharacteristicBody(input);
    } catch (error) {
      const fieldErrors = error instanceof LesionDetailsError ? error.fieldErrors : undefined;
      this.state = { ...this.state, writeIssue: 'validation', fieldErrors, notice: undefined };
      this.emit();
      return undefined;
    }
    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }

    const controller = new AbortController();
    this.writeController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    this.state = { ...this.state, submitting: true, writeIssue: undefined, fieldErrors: undefined, notice: undefined };
    this.emit();

    try {
      const created = await this.repository.createWheal(access, scope, input, controller.signal);
      if (!current() || this.writeController !== controller) return undefined;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return undefined;
      const nextItems = [...(this.state.catalog?.items ?? []), created];
      const saved = await this.cache.saveCatalog(key, scope, nextItems, fetchedAt, current)
        .catch(() => ({ items: nextItems, fetchedAt }));
      if (!current() || this.writeController !== controller) return undefined;
      this.state = {
        ...this.state,
        catalog: saved ?? { items: nextItems, fetchedAt },
        catalogCached: false,
        submitting: false,
        notice: `Đã thêm đặc điểm "${created.tenDacDiem}".`,
      };
      this.emit();
      return created;
    } catch (error) {
      if (!current() || this.writeController !== controller) return undefined;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, submitting: false };
        this.emit();
        access.invalidate('expired');
        return undefined;
      }
      this.state = { ...this.state, submitting: false, writeIssue: issue };
      this.emit();
      return undefined;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  async updateWheal(id: string, input: WhealCharacteristicInput): Promise<WhealCharacteristic | undefined> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return undefined;
    if (this.state.submitting || this.writeController) return undefined;
    if (!canManageWhealCatalog(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }
    try {
      buildWhealCharacteristicBody(input);
    } catch (error) {
      const fieldErrors = error instanceof LesionDetailsError ? error.fieldErrors : undefined;
      this.state = { ...this.state, writeIssue: 'validation', fieldErrors, notice: undefined };
      this.emit();
      return undefined;
    }
    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }

    const controller = new AbortController();
    this.writeController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    this.state = { ...this.state, submitting: true, writeIssue: undefined, fieldErrors: undefined, notice: undefined };
    this.emit();

    try {
      const updated = await this.repository.updateWheal(access, scope, id, input, controller.signal);
      if (!current() || this.writeController !== controller) return undefined;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return undefined;
      const nextItems = (this.state.catalog?.items ?? []).map(
        (item) => (item.maDacDiemSanPhu === updated.maDacDiemSanPhu ? updated : item),
      );
      const saved = await this.cache.saveCatalog(key, scope, nextItems, fetchedAt, current)
        .catch(() => ({ items: nextItems, fetchedAt }));
      if (!current() || this.writeController !== controller) return undefined;
      this.state = {
        ...this.state,
        catalog: saved ?? { items: nextItems, fetchedAt },
        catalogCached: false,
        submitting: false,
        notice: `Đã cập nhật đặc điểm "${updated.tenDacDiem}".`,
      };
      this.emit();
      return updated;
    } catch (error) {
      if (!current() || this.writeController !== controller) return undefined;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, submitting: false };
        this.emit();
        access.invalidate('expired');
        return undefined;
      }
      this.state = { ...this.state, submitting: false, writeIssue: issue };
      this.emit();
      return undefined;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  async deleteWheal(id: string): Promise<boolean> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return false;
    if (this.state.submitting || this.writeController) return false;
    if (!canManageWhealCatalog(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return false;
    }
    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline', fieldErrors: undefined, notice: undefined };
      this.emit();
      return false;
    }

    const controller = new AbortController();
    this.writeController = controller;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && this.access.now() !== undefined;

    this.state = { ...this.state, submitting: true, writeIssue: undefined, fieldErrors: undefined, notice: undefined };
    this.emit();

    try {
      await this.repository.deleteWheal(access, scope, id, controller.signal);
      if (!current() || this.writeController !== controller) return false;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return false;
      const nextItems = (this.state.catalog?.items ?? []).filter((item) => item.maDacDiemSanPhu !== id);
      const saved = await this.cache.saveCatalog(key, scope, nextItems, fetchedAt, current)
        .catch(() => ({ items: nextItems, fetchedAt }));
      if (!current() || this.writeController !== controller) return false;
      this.state = {
        ...this.state,
        catalog: saved ?? { items: nextItems, fetchedAt },
        catalogCached: false,
        submitting: false,
        notice: 'Đã xóa đặc điểm sẩn phù.',
      };
      this.emit();
      return true;
    } catch (error) {
      if (!current() || this.writeController !== controller) return false;
      const issue = toIssue(error, this.state.online ? 'server' : 'offline');
      if (issue === 'expired') {
        this.state = { ...this.state, submitting: false };
        this.emit();
        access.invalidate('expired');
        return false;
      }
      this.state = { ...this.state, submitting: false, writeIssue: issue };
      this.emit();
      return false;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  private abortAll() {
    this.readController?.abort();
    this.readController = undefined;
    this.catalogController?.abort();
    this.catalogController = undefined;
    this.writeController?.abort();
    this.writeController = undefined;
  }

  private emit() {
    this.listeners.forEach((listener) => listener());
  }
}
