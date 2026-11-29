import { ProfileError } from '../profile/contracts.ts';
import type { CachedExamFindings, ExamFindingsCache } from './cache.ts';
import {
  buildAcuteFindingsBody, buildChronicFindingsBody, canManageExamFindings, ExamFindingsError,
  freshness, normalizeExamIdInput, retention, sanitizeAcuteInput, sanitizeChronicInput,
} from './contracts.ts';
import type {
  AcuteExamFindingsInput, ChronicExamFindingsInput, ExamFindingsAccess, ExamFindingsDraft,
  ExamFindingsFieldErrors, ExamFindingsIssue, ExamFindingsRecord, ExamFindingsScope,
  ExamFindingsSourceMode, ExamSubtype,
} from './contracts.ts';
import type { ExamFindingsRepository } from './repository.ts';

export type UnconfirmedExamFindingsWrite = {
  examId: string;
  subtype: ExamSubtype;
  sentAt: number;
};

export type ExamFindingsSnapshot = {
  source: ExamFindingsSourceMode;
  role: string;
  online: boolean;
  examId: string;
  examLabel?: string;
  subtype?: ExamSubtype;
  confirmed?: CachedExamFindings;
  draft?: ExamFindingsDraft;
  emptyConfirmed: boolean;
  cached: boolean;
  reading: boolean;
  readIssue?: ExamFindingsIssue;
  submitting: boolean;
  writeIssue?: ExamFindingsIssue;
  fieldErrors?: ExamFindingsFieldErrors;
  notice?: string;
  unconfirmedWrite?: UnconfirmedExamFindingsWrite;
};

const initial = (source: ExamFindingsSourceMode): ExamFindingsSnapshot => ({
  source,
  role: '',
  online: true,
  examId: source === 'mock' ? '83' : '',
  subtype: source === 'remote' ? 'CAP' : undefined,
  emptyConfirmed: false,
  cached: false,
  reading: false,
  submitting: false,
});

function toIssue(error: unknown, fallback: ExamFindingsIssue): ExamFindingsIssue {
  if (error instanceof ExamFindingsError) return error.issue;
  if (error instanceof ProfileError) return error.kind === 'offline' ? 'offline' : 'expired';
  return fallback;
}

export class ExamFindingsFeature {
  private readonly mode: ExamFindingsSourceMode;
  private readonly environment: string;
  private readonly repository: ExamFindingsRepository;
  private readonly cache: ExamFindingsCache;
  private readonly listeners = new Set<() => void>();
  private state: ExamFindingsSnapshot;
  private access?: ExamFindingsAccess;
  private key?: string;
  private scope?: ExamFindingsScope;
  private generation = 0;
  private active = false;
  private readController?: AbortController;
  private writeController?: AbortController;

  constructor(
    mode: ExamFindingsSourceMode,
    environment: string,
    repository: ExamFindingsRepository,
    cache: ExamFindingsCache,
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

  activate(access: ExamFindingsAccess, key: string, online: boolean) {
    this.abortAll();
    this.generation += 1;
    this.access = access;
    this.key = key;
    this.scope = {
      accountId: access.owner.accountId,
      role: access.owner.role,
      environment: this.environment,
      source: this.mode,
    };
    this.active = false;
    this.state = {
      ...initial(this.mode),
      role: access.owner.role,
      online,
    };
    this.emit();
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.state = { ...this.state, online };
    this.emit();
    if (online && this.active && this.repository.supportsLookup) {
      void this.loadExam(this.state.examId, false, this.state.subtype);
    }
  }

  open() {
    this.active = true;
    void this.loadExam(this.state.examId, false, this.state.subtype);
  }

  leave() {
    this.active = false;
  }

  async refresh(force = false): Promise<void> {
    if (!this.active) return;
    await this.loadExam(this.state.examId, force, this.state.subtype);
  }

  tick() {
    const now = this.access?.now();
    if (now === undefined) return;
    let changed = false;
    let next = this.state;
    if (next.confirmed && now - next.confirmed.fetchedAt >= retention) {
      next = { ...next, confirmed: undefined, cached: false };
      changed = true;
    }
    if (next.draft && now - next.draft.savedAt >= retention) {
      next = { ...next, draft: undefined };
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

  openForExam(examId: string, subtype?: ExamSubtype, label?: string): Promise<void> {
    const trimmed = examId.trim() || this.state.examId;
    const examChanged = trimmed !== this.state.examId;
    const subtypeChanged = subtype !== undefined && subtype !== this.state.subtype;
    if (examChanged || subtypeChanged) {
      this.readController?.abort();
      this.readController = undefined;
    }
    // Clear previous form & subtype before loading the new exam so CAP/MAN never bleed across exams.
    this.state = {
      ...this.state,
      examId: trimmed,
      examLabel: label ?? (examChanged ? undefined : this.state.examLabel),
      subtype: subtype ?? (examChanged ? (this.repository.supportsLookup ? undefined : this.state.subtype) : this.state.subtype),
      confirmed: examChanged || subtypeChanged ? undefined : this.state.confirmed,
      draft: examChanged || subtypeChanged ? undefined : this.state.draft,
      emptyConfirmed: false,
      cached: false,
      readIssue: undefined,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
      unconfirmedWrite: examChanged || subtypeChanged ? undefined : this.state.unconfirmedWrite,
    };
    this.emit();
    return this.loadExam(trimmed, true, subtype);
  }

  setSubtype(subtype: ExamSubtype): Promise<void> {
    if (this.state.subtype === subtype) return Promise.resolve();
    return this.openForExam(this.state.examId, subtype, this.state.examLabel);
  }

  async loadExam(examIdInput: string, force = false, explicitSubtype?: ExamSubtype): Promise<void> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const generation = this.generation;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return;
    if (!canManageExamFindings(scope.role)) {
      this.state = {
        ...this.state,
        reading: false,
        readIssue: 'forbidden',
        confirmed: undefined,
        draft: undefined,
      };
      this.emit();
      return;
    }

    let normalizedExamId: string;
    try {
      normalizedExamId = normalizeExamIdInput(examIdInput);
    } catch (error) {
      const fieldErrors = error instanceof ExamFindingsError ? error.fieldErrors : undefined;
      this.state = {
        ...this.state,
        examId: examIdInput,
        reading: false,
        readIssue: 'validation',
        fieldErrors,
      };
      this.emit();
      return;
    }

    const switchingExam = normalizedExamId !== this.state.examId;
    const targetSubtype = explicitSubtype ?? (switchingExam ? undefined : this.state.subtype);

    this.readController?.abort();
    const controller = new AbortController();
    this.readController = controller;

    this.state = {
      ...this.state,
      examId: normalizedExamId,
      subtype: switchingExam && this.repository.supportsLookup ? undefined : (targetSubtype ?? this.state.subtype),
      confirmed: switchingExam ? undefined : this.state.confirmed,
      draft: switchingExam ? undefined : this.state.draft,
      emptyConfirmed: false,
      reading: true,
      readIssue: undefined,
      fieldErrors: undefined,
    };
    this.emit();

    let restoredEntry: CachedExamFindings | undefined;
    let restoredDraft: ExamFindingsDraft | undefined;
    try {
      const loaded = await this.cache.loadExam(key, scope, normalizedExamId, targetSubtype, now);
      restoredEntry = loaded.entry;
      restoredDraft = loaded.draft;
    } catch {
      restoredEntry = undefined;
      restoredDraft = undefined;
    }
    if (!this.isCurrent(generation, controller)) return;

    const resolvedSubtype = targetSubtype ?? restoredEntry?.subtype ?? restoredDraft?.subtype ?? this.state.subtype;
    if (restoredEntry || restoredDraft) {
      this.state = {
        ...this.state,
        subtype: resolvedSubtype,
        confirmed: restoredEntry,
        draft: restoredDraft,
        cached: Boolean(restoredEntry),
        emptyConfirmed: false,
      };
      this.emit();
    } else if (resolvedSubtype) {
      this.state = { ...this.state, subtype: resolvedSubtype };
      this.emit();
    }

    // Remote ExamFindingsController has no GET endpoint; rely on encrypted cache + F08/user subtype context.
    if (!this.repository.supportsLookup) {
      this.state = {
        ...this.state,
        subtype: resolvedSubtype ?? 'CAP',
        reading: false,
        cached: Boolean(restoredEntry),
      };
      if (this.readController === controller) this.readController = undefined;
      this.emit();
      return;
    }

    if (!this.state.online) {
      this.state = {
        ...this.state,
        reading: false,
        cached: Boolean(restoredEntry),
      };
      if (this.readController === controller) this.readController = undefined;
      this.emit();
      return;
    }

    if (!force && restoredEntry && now - restoredEntry.fetchedAt < freshness) {
      this.state = {
        ...this.state,
        reading: false,
        cached: true,
      };
      if (this.readController === controller) this.readController = undefined;
      this.emit();
      return;
    }

    try {
      const result = await this.repository.lookupExam(access, scope, normalizedExamId, controller.signal);
      if (!this.isCurrent(generation, controller)) return;
      const doneAt = access.now();
      if (doneAt === undefined || !result) return;

      if (result.findings) {
        const saved = await this.cache.saveEntry(
          key, scope, result.findings, doneAt, () => this.generation === generation,
        );
        if (!this.isCurrent(generation, controller)) return;
        const confirmed = saved ?? {
          examId: result.examId,
          subtype: result.loaiBenhAn,
          data: result.findings,
          fetchedAt: doneAt,
        };
        const reloadedDraft = restoredDraft?.subtype === result.loaiBenhAn ? restoredDraft : undefined;
        this.state = {
          ...this.state,
          examId: result.examId,
          subtype: result.loaiBenhAn,
          confirmed,
          draft: reloadedDraft,
          emptyConfirmed: false,
          cached: false,
          reading: false,
          readIssue: undefined,
          unconfirmedWrite: undefined,
        };
      } else {
        const draftCheck = await this.cache.loadExam(key, scope, result.examId, result.loaiBenhAn, doneAt)
          .catch(() => ({ entry: undefined, draft: undefined }));
        if (!this.isCurrent(generation, controller)) return;
        this.state = {
          ...this.state,
          examId: result.examId,
          subtype: result.loaiBenhAn,
          confirmed: undefined,
          draft: draftCheck.draft,
          emptyConfirmed: true,
          cached: false,
          reading: false,
          readIssue: undefined,
          unconfirmedWrite: undefined,
        };
      }
      if (this.readController === controller) this.readController = undefined;
      this.emit();
    } catch (error) {
      if (!this.isCurrent(generation, controller)) return;
      if (this.readController === controller) this.readController = undefined;
      const issue = toIssue(error, 'server');
      if (issue === 'expired') {
        access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        const ts = access.now();
        if (ts !== undefined) {
          void this.cache.evictExam(key, scope, normalizedExamId, ts, () => this.generation === generation);
        }
        this.state = {
          ...this.state,
          confirmed: undefined,
          draft: undefined,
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
    }
  }

  async saveDraft(
    subtype: 'CAP',
    input: AcuteExamFindingsInput,
  ): Promise<ExamFindingsDraft | undefined>;
  async saveDraft(
    subtype: 'MAN',
    input: ChronicExamFindingsInput,
  ): Promise<ExamFindingsDraft | undefined>;
  async saveDraft(
    subtype: ExamSubtype,
    input: AcuteExamFindingsInput | ChronicExamFindingsInput,
  ): Promise<ExamFindingsDraft | undefined> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const generation = this.generation;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return undefined;
    if (!canManageExamFindings(scope.role)) return undefined;

    let normalizedExamId: string;
    try {
      normalizedExamId = normalizeExamIdInput(input.examId);
    } catch {
      normalizedExamId = this.state.examId;
    }

    const draft: ExamFindingsDraft = subtype === 'CAP'
      ? {
          subtype: 'CAP',
          examId: normalizedExamId,
          input: sanitizeAcuteInput({ ...(input as AcuteExamFindingsInput), examId: normalizedExamId }),
          savedAt: now,
        }
      : {
          subtype: 'MAN',
          examId: normalizedExamId,
          input: sanitizeChronicInput({ ...(input as ChronicExamFindingsInput), examId: normalizedExamId }),
          savedAt: now,
        };

    try {
      const saved = await this.cache.saveDraft(key, scope, draft, () => this.generation === generation);
      if (this.generation !== generation || !saved) return undefined;
      this.state = {
        ...this.state,
        draft: saved,
        notice: 'Đã lưu nháp cục bộ trên thiết bị.',
        writeIssue: undefined,
        fieldErrors: undefined,
      };
      this.emit();
      return saved;
    } catch {
      if (this.generation !== generation) return undefined;
      this.state = { ...this.state, writeIssue: 'storage' };
      this.emit();
      return undefined;
    }
  }

  async saveAcute(input: AcuteExamFindingsInput): Promise<ExamFindingsRecord | undefined> {
    return this.submit('CAP', input);
  }

  async saveChronic(input: ChronicExamFindingsInput): Promise<ExamFindingsRecord | undefined> {
    return this.submit('MAN', input);
  }

  private async submit(
    subtype: ExamSubtype,
    input: AcuteExamFindingsInput | ChronicExamFindingsInput,
  ): Promise<ExamFindingsRecord | undefined> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const generation = this.generation;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return undefined;
    if (!canManageExamFindings(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }
    if (this.state.submitting) return undefined;

    // Validate before any network mutation so invalid input causes 0 requests.
    try {
      if (subtype === 'CAP') {
        buildAcuteFindingsBody(input as AcuteExamFindingsInput);
      } else {
        buildChronicFindingsBody(input as ChronicExamFindingsInput);
      }
    } catch (error) {
      const fieldErrors = error instanceof ExamFindingsError ? error.fieldErrors : undefined;
      this.state = {
        ...this.state,
        writeIssue: 'validation',
        fieldErrors,
        notice: undefined,
      };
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
    this.state = {
      ...this.state,
      submitting: true,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
    };
    this.emit();

    try {
      const saved = subtype === 'CAP'
        ? await this.repository.upsertAcute(access, scope, input as AcuteExamFindingsInput, controller.signal)
        : await this.repository.upsertChronic(access, scope, input as ChronicExamFindingsInput, controller.signal);

      if (this.generation !== generation || controller.signal.aborted) return undefined;
      if (this.writeController === controller) this.writeController = undefined;
      const doneAt = access.now();
      if (doneAt === undefined) return undefined;

      const cached = await this.cache.saveEntry(key, scope, saved, doneAt, () => this.generation === generation);
      if (this.generation !== generation) return undefined;
      const confirmed: CachedExamFindings = cached ?? {
        examId: saved.examId,
        subtype: saved.loaiBenhAn,
        data: saved,
        fetchedAt: doneAt,
      };
      this.state = {
        ...this.state,
        examId: saved.examId,
        subtype: saved.loaiBenhAn,
        confirmed,
        draft: undefined,
        emptyConfirmed: false,
        cached: false,
        submitting: false,
        writeIssue: undefined,
        fieldErrors: undefined,
        unconfirmedWrite: undefined,
        notice: 'Đã lưu biểu hiện khám thực thể.',
      };
      this.emit();
      return saved;
    } catch (error) {
      if (this.generation !== generation || controller.signal.aborted) return undefined;
      if (this.writeController === controller) this.writeController = undefined;
      const issue = toIssue(error, 'server');
      const fieldErrors = error instanceof ExamFindingsError ? error.fieldErrors : undefined;
      if (issue === 'expired') {
        access.invalidate('expired');
        return undefined;
      }
      if (issue === 'offline-after' || issue === 'timeout') {
        const sentAt = access.now() ?? now;
        this.state = {
          ...this.state,
          submitting: false,
          writeIssue: issue,
          fieldErrors: undefined,
          unconfirmedWrite: {
            examId: input.examId.trim() || this.state.examId,
            subtype,
            sentAt,
          },
          notice: undefined,
        };
        this.emit();
        return undefined;
      }
      this.state = {
        ...this.state,
        submitting: false,
        writeIssue: issue,
        fieldErrors,
        notice: undefined,
      };
      this.emit();
      return undefined;
    }
  }

  async reconcile(): Promise<void> {
    const pending = this.state.unconfirmedWrite;
    if (!pending) return;
    if (!this.repository.supportsLookup) {
      // Remote has no GET endpoint yet; user manually confirms state before retrying.
      this.state = {
        ...this.state,
        unconfirmedWrite: undefined,
        writeIssue: undefined,
        notice: 'Đã xóa trạng thái chưa xác nhận. Kiểm tra dữ liệu trước khi gửi lại.',
      };
      this.emit();
      return;
    }
    await this.loadExam(pending.examId, true, pending.subtype);
  }

  private isCurrent(generation: number, controller: AbortController): boolean {
    return this.generation === generation && !controller.signal.aborted;
  }

  private abortAll() {
    this.readController?.abort();
    this.readController = undefined;
    this.writeController?.abort();
    this.writeController = undefined;
  }

  private emit() {
    this.listeners.forEach((listener) => listener());
  }
}
