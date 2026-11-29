import { ProfileError } from '../profile/contracts.ts';
import type { CachedVitalSignsExam, VitalSignsCache } from './cache.ts';
import {
  buildAddVitalSignsBody, canAddVitalSigns, canViewVitalSigns, freshness, normalizeExamIdInput,
  retention, VitalSignsError,
} from './contracts.ts';
import type {
  AddVitalSignInput, ExamFeverContext, VitalSignEntry, VitalSignFieldErrors, VitalSignsAccess,
  VitalSignsIssue, VitalSignsScope, VitalSignsSourceMode,
} from './contracts.ts';
import type { VitalSignsRepository } from './repository.ts';

export type UnconfirmedVitalSignAdd = {
  examId: string;
  sentAt: number;
};

export type VitalSignsSnapshot = {
  source: VitalSignsSourceMode;
  role: string;
  online: boolean;
  examId: string;
  examLabel?: string;
  fever?: ExamFeverContext;
  list?: CachedVitalSignsExam;
  cached: boolean;
  reading: boolean;
  readIssue?: VitalSignsIssue;
  submitting: boolean;
  writeIssue?: VitalSignsIssue;
  fieldErrors?: VitalSignFieldErrors;
  notice?: string;
  unconfirmedAdd?: UnconfirmedVitalSignAdd;
};

const initial = (source: VitalSignsSourceMode): VitalSignsSnapshot => ({
  source,
  role: '',
  online: true,
  examId: source === 'mock' ? '83' : '',
  cached: false,
  reading: false,
  submitting: false,
});

function toIssue(error: unknown, fallback: VitalSignsIssue): VitalSignsIssue {
  if (error instanceof VitalSignsError) return error.issue;
  if (error instanceof ProfileError) return error.kind === 'offline' ? 'offline' : 'expired';
  return fallback;
}

export class VitalSignsFeature {
  private readonly mode: VitalSignsSourceMode;
  private readonly environment: string;
  private readonly repository: VitalSignsRepository;
  private readonly cache: VitalSignsCache;
  private readonly listeners = new Set<() => void>();
  private state: VitalSignsSnapshot;
  private access?: VitalSignsAccess;
  private key?: string;
  private scope?: VitalSignsScope;
  private generation = 0;
  private active = false;
  private readController?: AbortController;
  private writeController?: AbortController;

  constructor(
    mode: VitalSignsSourceMode,
    environment: string,
    repository: VitalSignsRepository,
    cache: VitalSignsCache,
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

  activate(access: VitalSignsAccess, key: string, online: boolean, personId?: string) {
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
    if (online && this.active) void this.loadExam(this.state.examId, false);
  }

  open() {
    this.active = true;
    void this.loadExam(this.state.examId, false);
  }

  leave() {
    this.active = false;
  }

  async refresh(force = false): Promise<void> {
    if (!this.active) return;
    await this.loadExam(this.state.examId, force);
  }

  tick() {
    const now = this.access?.now();
    if (now === undefined || !this.state.list) return;
    if (now - this.state.list.fetchedAt >= retention) {
      this.state = { ...this.state, list: undefined, cached: false };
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

  openForExam(examId: string, label?: string, fever?: ExamFeverContext) {
    const trimmed = examId.trim();
    const nextExamId = trimmed || this.state.examId;
    const changed = nextExamId !== this.state.examId;
    this.state = {
      ...this.state,
      examId: nextExamId,
      examLabel: label,
      fever,
      list: changed ? undefined : this.state.list,
      cached: changed ? false : this.state.cached,
      readIssue: undefined,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
      unconfirmedAdd: changed ? undefined : this.state.unconfirmedAdd,
    };
    this.emit();
    if (this.active) return this.loadExam(nextExamId, false);
    return Promise.resolve();
  }

  clearFormFeedback() {
    if (!this.state.writeIssue && !this.state.fieldErrors && !this.state.notice) return;
    this.state = { ...this.state, writeIssue: undefined, fieldErrors: undefined, notice: undefined };
    this.emit();
  }

  async loadExam(examIdInput: string, force = false): Promise<void> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return;
    if (!canViewVitalSigns(scope.role)) {
      this.state = { ...this.state, list: undefined, cached: false, reading: false, readIssue: 'forbidden' };
      this.emit();
      return;
    }

    let examId: string;
    try {
      examId = normalizeExamIdInput(examIdInput);
    } catch (error) {
      const fieldErrors = error instanceof VitalSignsError ? error.fieldErrors : undefined;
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
    this.state = {
      ...this.state,
      examId,
      ...(switchingExam ? { examLabel: undefined, fever: undefined, unconfirmedAdd: undefined, list: undefined, cached: false } : {}),
      reading: true,
      readIssue: undefined,
      fieldErrors: undefined,
    };
    this.emit();

    let cachedEntry: CachedVitalSignsExam | undefined;
    try {
      cachedEntry = await this.cache.loadExam(key, scope, examId, now);
    } catch {
      cachedEntry = undefined;
    }
    if (!current() || this.readController !== controller) return;

    const displayed = cachedEntry ?? (switchingExam ? undefined : this.state.list);
    const shouldFetch = this.state.online && (force || !cachedEntry || now - cachedEntry.fetchedAt >= freshness);
    this.state = {
      ...this.state,
      examId,
      list: displayed,
      cached: Boolean(cachedEntry),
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
      const saved = await this.cache.saveExam(key, scope, examId, items, fetchedAt, current)
        .catch(() => ({ examId, items, fetchedAt }));
      if (!current() || this.readController !== controller) return;
      this.state = {
        ...this.state,
        list: saved ?? { examId, items, fetchedAt },
        cached: false,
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

  async addVitalSign(input: AddVitalSignInput): Promise<VitalSignEntry | undefined> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return undefined;
    if (this.state.submitting || this.writeController) return undefined;
    if (!canAddVitalSigns(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }
    if (this.state.unconfirmedAdd) {
      this.state = { ...this.state, writeIssue: 'uncertain', fieldErrors: undefined, notice: undefined };
      this.emit();
      return undefined;
    }

    // Validate before touching network so invalid inputs emit 0 mutations.
    let validatedExamId: string;
    try {
      validatedExamId = buildAddVitalSignsBody(input).exam_id;
    } catch (error) {
      const fieldErrors = error instanceof VitalSignsError ? error.fieldErrors : undefined;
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
      const created = await this.repository.add(access, scope, input, controller.signal);
      if (!current() || this.writeController !== controller) return undefined;
      const fetchedAt = access.now();
      if (fetchedAt === undefined) return undefined;
      const merged = await this.cache.appendEntry(key, scope, created, fetchedAt, current)
        .catch(() => ({
          examId: created.examId,
          items: [
            ...(this.state.list?.examId === created.examId ? this.state.list.items : [])
              .filter((item) => item.vitalSignId !== created.vitalSignId),
            created,
          ].sort((a, b) => Date.parse(a.thoiDiemDo) - Date.parse(b.thoiDiemDo)),
          fetchedAt,
        }));
      if (!current() || this.writeController !== controller) return undefined;
      this.state = {
        ...this.state,
        examId: created.examId,
        list: merged ?? this.state.list,
        cached: false,
        submitting: false,
        writeIssue: undefined,
        fieldErrors: undefined,
        unconfirmedAdd: undefined,
        notice: 'Đã ghi nhận lần đo sinh hiệu.',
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
      if (issue === 'offline-after' || issue === 'timeout') {
        this.state = {
          ...this.state,
          submitting: false,
          writeIssue: issue,
          unconfirmedAdd: { examId: validatedExamId, sentAt: access.now() ?? now },
        };
        this.emit();
        return undefined;
      }
      this.state = {
        ...this.state,
        submitting: false,
        writeIssue: issue,
      };
      this.emit();
      return undefined;
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  async reconcileAdd(): Promise<boolean> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const pending = this.state.unconfirmedAdd;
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
      const saved = await this.cache.saveExam(key, scope, pending.examId, items, fetchedAt, current)
        .catch(() => ({ examId: pending.examId, items, fetchedAt }));
      if (!current() || this.writeController !== controller) return false;
      this.state = {
        ...this.state,
        examId: pending.examId,
        list: saved ?? { examId: pending.examId, items, fetchedAt },
        cached: false,
        submitting: false,
        writeIssue: undefined,
        unconfirmedAdd: undefined,
        notice: 'Đã đối soát danh sách sinh hiệu từ hệ thống. Kiểm tra trước khi thêm lần mới.',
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
    this.writeController?.abort();
    this.writeController = undefined;
  }

  private emit() {
    this.listeners.forEach((listener) => listener());
  }
}
