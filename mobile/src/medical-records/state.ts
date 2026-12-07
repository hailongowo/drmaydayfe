import type { CachedExamHistory, CachedRecordDetail, CachedRecordPage, MedicalRecordsCache } from './cache.ts';
import {
  buildCreateRecordBody, buildUpdateRecordBody, canAcceptRecord, canClassifyRecord, canCompleteRecord,
  canCreateOrEditRecord, canDeleteRecord, canListRecords, canViewMedicalRecords, firstRecordQuery,
  freshness, MedicalRecordError, normalizeRecordQuery, retention,
} from './contracts.ts';
import type {
  ClassifyAnswer, ClassifyQuestion, ClassifyResult, CreateRecordInput, ExamHistoryItem,
  MedicalRecord, MedicalRecordIssue, MedicalRecordsAccess, MedicalRecordsScope,
  MedicalRecordsSourceMode, RecordQuery, RecordSummary, UpdateRecordInput,
} from './contracts.ts';
import type { MedicalRecordsRepository } from './repository.ts';

type Active = { access: MedicalRecordsAccess; key: string; scope: MedicalRecordsScope };
type UnconfirmedCreate = { patientId: string; loaiBenhAn: 'CAP' | 'MAN'; knownRecordIds: Set<string> };

export type MedicalRecordsView = 'list' | 'detail' | 'history' | 'classify';

export type MedicalRecordsState = {
  source: MedicalRecordsSourceMode;
  role: string;
  view: MedicalRecordsView;
  online: boolean;
  query: RecordQuery;
  handoffPatientName?: string;
  page?: CachedRecordPage;
  cached?: boolean;
  reading?: boolean;
  issue?: MedicalRecordIssue;
  detailRecordId?: string;
  detail?: CachedRecordDetail;
  detailCached?: boolean;
  detailReading?: boolean;
  detailIssue?: MedicalRecordIssue;
  summary?: RecordSummary;
  historyPatientId?: string;
  history?: CachedExamHistory;
  historyCached?: boolean;
  historyReading?: boolean;
  historyIssue?: MedicalRecordIssue;
  selectedExam?: ExamHistoryItem;
  classifyQuestions?: ClassifyQuestion[];
  classifyResult?: ClassifyResult;
  classifyReading?: boolean;
  classifyIssue?: MedicalRecordIssue;
  busy?: boolean;
  unconfirmedCreate?: boolean;
  writeIssue?: MedicalRecordIssue;
  notice?: string;
  lastCreated?: MedicalRecord;
};

const initial = (source: MedicalRecordsSourceMode, role = '', online = true): MedicalRecordsState => ({
  source,
  role,
  view: canListRecords(role) ? 'list' : 'history',
  online,
  query: firstRecordQuery,
});

const issueFrom = (error: unknown): MedicalRecordIssue =>
  error instanceof MedicalRecordError ? error.issue : 'server';

export class MedicalRecordsFeature {
  private readonly sourceMode: MedicalRecordsSourceMode;
  private readonly environment: string;
  private readonly repository: MedicalRecordsRepository;
  private readonly cache: MedicalRecordsCache;
  private readonly listeners = new Set<() => void>();
  private state: MedicalRecordsState;
  private active?: Active;
  private visible = false;
  private denied = false;
  private invalidFilter = false;
  private listRequest?: AbortController;
  private detailRequest?: AbortController;
  private historyRequest?: AbortController;
  private viewBeforeClassify?: Exclude<MedicalRecordsView, 'classify'>;
  private classifyRequest?: AbortController;
  private writeRequest?: AbortController;
  private pendingCreate?: UnconfirmedCreate;

  constructor(
    sourceMode: MedicalRecordsSourceMode,
    environment: string,
    repository: MedicalRecordsRepository,
    cache: MedicalRecordsCache,
  ) {
    this.sourceMode = sourceMode;
    this.environment = environment;
    this.repository = repository;
    this.cache = cache;
    this.state = initial(sourceMode);
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  activate(access: MedicalRecordsAccess, key: string, online: boolean, personId?: string) {
    this.stop();
    if (!canViewMedicalRecords(access.owner.role)) return;
    this.active = {
      access,
      key,
      scope: {
        accountId: access.owner.accountId,
        role: access.owner.role,
        environment: this.environment,
        source: this.sourceMode,
        ...(personId && { personId }),
      },
    };
    const next = initial(this.sourceMode, access.owner.role, online);
    if (access.owner.role === 'benh_nhan' && personId) next.historyPatientId = personId;
    this.reset(next);
  }

  setPersonId(personId?: string) {
    if (!this.active || !personId || this.active.scope.personId === personId) return;
    this.active = { ...this.active, scope: { ...this.active.scope, personId } };
    if (this.active.scope.role === 'benh_nhan') {
      this.update({ historyPatientId: personId });
      if (this.visible && this.state.view === 'history') void this.loadHistory(personId);
    }
  }

  stop() {
    this.active = undefined;
    this.visible = false;
    this.denied = false;
    this.invalidFilter = false;
    this.pendingCreate = undefined;
    this.listRequest?.abort();
    this.detailRequest?.abort();
    this.historyRequest?.abort();
    this.classifyRequest?.abort();
    this.classifyRequest = undefined;
    this.viewBeforeClassify = undefined;
    this.writeRequest?.abort();
    this.listRequest = this.detailRequest = this.historyRequest = this.writeRequest = undefined;
    this.reset(initial(this.sourceMode));
  }

  open() {
    if (this.visible) return;
    this.visible = true;
    void this.refresh();
  }

  leave() {
    if (!this.visible) return;
    this.visible = false;
    this.listRequest?.abort();
    this.detailRequest?.abort();
    this.historyRequest?.abort();
    this.listRequest = this.detailRequest = this.historyRequest = undefined;
    this.update({ reading: false, detailReading: false, historyReading: false, classifyReading: false });
  }

  setOnline(online: boolean) {
    if (!this.active || this.state.online === online) return;
    this.update({
      online,
      cached: Boolean(this.state.page && (!online || this.state.cached)),
      detailCached: Boolean(this.state.detail && (!online || this.state.detailCached)),
      historyCached: Boolean(this.state.history && (!online || this.state.historyCached)),
    });
    if (this.visible && online) void this.refresh(true);
  }

  tick() {
    const active = this.active;
    if (!active) return;
    const now = active.access.now();
    if (now === undefined) return;
    const changes: Partial<MedicalRecordsState> = {};
    if (this.state.page && now - this.state.page.fetchedAt >= retention) changes.page = undefined;
    if (this.state.detail && now - this.state.detail.fetchedAt >= retention) {
      changes.detail = undefined;
      changes.summary = undefined;
    }
    if (this.state.history && now - this.state.history.fetchedAt >= retention) {
      changes.history = undefined;
      changes.selectedExam = undefined;
    }
    if (Object.keys(changes).length) this.update(changes);
  }

  openForPatient(patientId: string, patientName?: string) {
    const active = this.scope();
    if (!active || !canListRecords(active.scope.role)) return;
    const query: RecordQuery = { ...firstRecordQuery, patientId: patientId.trim() };
    this.invalidFilter = false;
    this.update({
      view: 'list',
      query,
      handoffPatientName: patientName,
      page: undefined,
      cached: false,
      issue: undefined,
      detailRecordId: undefined,
      detail: undefined,
      summary: undefined,
      historyPatientId: patientId.trim(),
      history: undefined,
      selectedExam: undefined,
      writeIssue: undefined,
      notice: undefined,
    });
    if (this.visible) void this.refreshList(true);
  }

  clearPatientHandoff() {
    if (!this.state.handoffPatientName) return;
    this.update({ handoffPatientName: undefined });
  }

  async search(input: RecordQuery) {
    const active = this.scope();
    if (!active || !this.visible || this.denied || !canListRecords(active.scope.role)) return;
    this.listRequest?.abort();
    this.listRequest = undefined;
    let query: RecordQuery;
    try {
      query = normalizeRecordQuery(input);
    } catch {
      this.invalidFilter = true;
      this.update({ reading: false, issue: 'validation', page: undefined });
      return;
    }
    this.invalidFilter = false;
    this.update({
      view: 'list',
      query,
      page: undefined,
      cached: false,
      issue: undefined,
      reading: false,
      writeIssue: undefined,
      notice: undefined,
    });
    await this.refreshList();
  }

  async refresh(force = false) {
    const active = this.scope();
    if (!active || !this.visible || this.denied) return;
    if (this.state.view === 'detail' && this.state.detailRecordId) {
      await this.openDetail(this.state.detailRecordId, force);
      return;
    }
    if (this.state.view === 'history') {
      const target = this.state.historyPatientId ?? active.scope.personId;
      if (target) await this.loadHistory(target, force);
      return;
    }
    if (canListRecords(active.scope.role)) {
      await this.refreshList(force);
    } else if (active.scope.personId) {
      await this.loadHistory(active.scope.personId, force);
    }
  }

  async refreshList(force = false) {
    const active = this.scope();
    if (!active || !this.visible || this.denied || this.invalidFilter || !canListRecords(active.scope.role)) return;
    this.listRequest?.abort();
    const request = new AbortController();
    this.listRequest = request;
    const current = () => this.current(active, request) && this.listRequest === request && this.visible;
    const { query, online } = this.state;
    this.tick();
    if (!current()) return;
    this.update({ reading: true, issue: undefined });
    try {
      const now = active.access.now();
      if (now === undefined) return;
      const cached = this.state.page ?? await this.cache.loadPage(active.key, active.scope, query, now).catch(() => undefined);
      if (!current()) return;
      if (cached) this.update({ page: cached, cached: true });
      if (!online || (!force && cached && now - cached.fetchedAt < freshness)) return;
      const result = await this.repository.list(active.access, active.scope, query, request.signal);
      const fetchedAt = active.access.now();
      if (!current() || fetchedAt === undefined) return;
      const page: CachedRecordPage = { ...result, fetchedAt };
      this.update({ page, cached: false });
      await this.cache.savePage(active.key, active.scope, query, page, current).catch(() => undefined);
    } catch (error) {
      if (!current()) return;
      const issue = issueFrom(error);
      if (issue === 'forbidden') {
        this.denied = true;
        this.update({ issue, page: undefined });
        await this.cache.clear(() => this.active === active).catch(() => active.access.invalidate('storage'));
      } else {
        this.report(active, issue, 'issue');
      }
    } finally {
      if (this.listRequest === request) {
        this.listRequest = undefined;
        if (this.active === active) this.update({ reading: false });
      }
    }
  }

  async openDetail(recordId: string, force = false) {
    const active = this.scope();
    if (!active || !this.visible || this.denied) return;
    this.detailRequest?.abort();
    const request = new AbortController();
    this.detailRequest = request;
    const current = () => this.current(active, request) && this.detailRequest === request && this.visible;
    const id = recordId.trim();
    this.tick();
    const same = this.state.detailRecordId === id;
    this.update({
      view: 'detail',
      detailRecordId: id,
      detail: same ? this.state.detail : undefined,
      summary: same ? this.state.summary : undefined,
      detailReading: true,
      detailIssue: undefined,
      writeIssue: undefined,
      notice: undefined,
    });
    try {
      const now = active.access.now();
      if (now === undefined) return;
      const cached = (same ? this.state.detail : undefined) ??
        await this.cache.loadDetail(active.key, active.scope, id, now).catch(() => undefined);
      if (!current()) return;
      if (cached) this.update({ detail: cached, detailCached: true });
      if (!this.state.online || (!force && cached && now - cached.fetchedAt < freshness)) return;
      const result = await this.repository.getDetail(active.access, active.scope, id, request.signal);
      const fetchedAt = active.access.now();
      if (!current() || fetchedAt === undefined) return;
      const fallbackName = this.state.page?.rows.find((row) => row.recordId === id)?.hoTen ?? cached?.record.hoTen;
      const detail: CachedRecordDetail = {
        ...result,
        record: result.record.hoTen ? result.record : { ...result.record, ...(fallbackName && { hoTen: fallbackName }) },
        fetchedAt,
      };
      this.update({ detail, detailCached: false });
      await this.cache.saveDetail(active.key, active.scope, id, detail, current).catch(() => undefined);
      if (current()) {
        const summary = this.sourceMode === 'mock'
          ? await this.repository.summary(active.access, active.scope, id, request.signal).catch(() => undefined)
          : undefined;
        if (current() && summary) this.update({ summary });
      }
    } catch (error) {
      if (!current()) return;
      const issue = issueFrom(error);
      if (issue === 'forbidden' || issue === 'missing') {
        this.update({ detail: undefined, summary: undefined, detailIssue: issue });
        const now = active.access.now();
        if (now !== undefined) {
          await this.cache.evictDetail(active.key, active.scope, id, now, () => this.active === active).catch(() => undefined);
        }
      } else {
        this.report(active, issue, 'detailIssue');
      }
    } finally {
      if (this.detailRequest === request) {
        this.detailRequest = undefined;
        if (this.active === active) this.update({ detailReading: false });
      }
    }
  }

  closeDetail() {
    this.detailRequest?.abort();
    this.detailRequest = undefined;
    const nextView: MedicalRecordsView = canListRecords(this.state.role) ? 'list' : 'history';
    this.update({ view: nextView, detailReading: false, detailIssue: undefined, writeIssue: undefined, notice: undefined });
  }

  async loadHistory(patientId: string, force = false) {
    const active = this.scope();
    if (!active || !this.visible || this.denied) return;
    this.historyRequest?.abort();
    const request = new AbortController();
    this.historyRequest = request;
    const current = () => this.current(active, request) && this.historyRequest === request && this.visible;
    const id = patientId.trim();
    this.tick();
    const same = this.state.historyPatientId === id;
    this.update({
      view: 'history',
      historyPatientId: id,
      history: same ? this.state.history : undefined,
      selectedExam: same ? this.state.selectedExam : undefined,
      historyReading: true,
      historyIssue: undefined,
    });
    try {
      const now = active.access.now();
      if (now === undefined) return;
      const cached = (same ? this.state.history : undefined) ??
        await this.cache.loadHistory(active.key, active.scope, id, now).catch(() => undefined);
      if (!current()) return;
      if (cached) this.update({ history: cached, historyCached: true });
      if (!this.state.online || (!force && cached && now - cached.fetchedAt < freshness)) return;
      const items = await this.repository.history(active.access, active.scope, id, request.signal);
      const fetchedAt = active.access.now();
      if (!current() || fetchedAt === undefined) return;
      const history: CachedExamHistory = { items, fetchedAt };
      this.update({ history, historyCached: false });
      await this.cache.saveHistory(active.key, active.scope, id, history, current).catch(() => undefined);
    } catch (error) {
      if (!current()) return;
      const issue = issueFrom(error);
      if (issue === 'forbidden' || issue === 'missing') {
        this.update({ history: undefined, selectedExam: undefined, historyIssue: issue });
        const now = active.access.now();
        if (now !== undefined) {
          await this.cache.evictHistory(active.key, active.scope, id, now, () => this.active === active).catch(() => undefined);
        }
      } else {
        this.report(active, issue, 'historyIssue');
      }
    } finally {
      if (this.historyRequest === request) {
        this.historyRequest = undefined;
        if (this.active === active) this.update({ historyReading: false });
      }
    }
  }

  clearSelectedExam() {
    this.update({ selectedExam: undefined });
  }

  selectExam(examId: string) {
    const item = this.state.history?.items.find((entry) => entry.examId === examId);
    if (item) this.update({ selectedExam: item });
  }

  openList() {
    if (!canListRecords(this.state.role)) return;
    this.update({ view: 'list', writeIssue: undefined, notice: undefined });
    if (this.visible) void this.refreshList();
  }

  async create(input: CreateRecordInput): Promise<MedicalRecord | undefined> {
    const active = this.writable(canCreateOrEditRecord);
    if (!active || this.pendingCreate) return undefined;
    let wire;
    try {
      wire = buildCreateRecordBody(input);
    } catch {
      this.update({ writeIssue: 'validation' });
      return undefined;
    }
    const request = this.beginWrite();
    const knownRecordIds = new Set(
      (this.state.page?.rows ?? [])
        .filter((row) => row.patientId === String(wire.patient_id))
        .map((row) => row.recordId),
    );
    let sent = false;
    try {
      sent = true;
      const created = await this.repository.create(active.access, active.scope, input, request.signal);
      if (!this.current(active, request)) return undefined;
      await this.afterCreate(active, created);
      return created;
    } catch (error) {
      if (!this.current(active, request)) return undefined;
      const issue = issueFrom(error);
      if (sent && (issue === 'offline-after' || issue === 'timeout' || issue === 'server')) {
        this.pendingCreate = { patientId: String(wire.patient_id), loaiBenhAn: wire.loai_benh_an, knownRecordIds };
        this.update({ unconfirmedCreate: true, writeIssue: 'uncertain' });
      } else {
        this.report(active, issue, 'writeIssue');
      }
      return undefined;
    } finally {
      this.endWrite(request);
    }
  }

  async reconcileCreate(): Promise<MedicalRecord | undefined> {
    const active = this.writable(canCreateOrEditRecord);
    const pending = this.pendingCreate;
    if (!active || !pending) return undefined;
    const request = this.beginWrite();
    try {
      const result = await this.repository.list(
        active.access,
        active.scope,
        { patientId: pending.patientId, loaiBenhAn: pending.loaiBenhAn, page: 1, size: 20 },
        request.signal,
      );
      if (!this.current(active, request)) return undefined;
      const found = result.rows.find((row) =>
        !pending.knownRecordIds.has(row.recordId) && row.trangThai !== 'completed' && row.trangThai !== 'cancelled',
      );
      this.pendingCreate = undefined;
      if (!found) {
        this.update({ unconfirmedCreate: false, writeIssue: 'unsent' });
        return undefined;
      }
      await this.afterCreate(active, found);
      return found;
    } catch (error) {
      if (this.current(active, request)) this.report(active, issueFrom(error), 'writeIssue');
      return undefined;
    } finally {
      this.endWrite(request);
    }
  }

  async updateRecord(recordId: string, input: UpdateRecordInput): Promise<MedicalRecord | undefined> {
    const active = this.writable(canCreateOrEditRecord);
    if (!active) return undefined;
    try {
      buildUpdateRecordBody(input);
    } catch {
      this.update({ writeIssue: 'validation' });
      return undefined;
    }
    const request = this.beginWrite();
    try {
      const updated = await this.repository.update(active.access, active.scope, recordId, input, request.signal);
      if (!this.current(active, request)) return undefined;
      await this.applyRecordUpdate(active, updated, 'Đã cập nhật hồ sơ.');
      return updated;
    } catch (error) {
      if (this.current(active, request)) this.report(active, issueFrom(error), 'writeIssue');
      return undefined;
    } finally {
      this.endWrite(request);
    }
  }

  async remove(recordId: string): Promise<boolean> {
    const active = this.writable(canDeleteRecord);
    if (!active) return false;
    const request = this.beginWrite();
    try {
      await this.repository.remove(active.access, active.scope, recordId, request.signal);
      if (!this.current(active, request)) return false;
      const now = active.access.now();
      if (now !== undefined) {
        await this.cache.evictDetail(active.key, active.scope, recordId, now, () => this.active === active).catch(() => undefined);
      }
      const nextRows = this.state.page?.rows.filter((row) => row.recordId !== recordId);
      this.update({
        view: 'list',
        detailRecordId: undefined,
        detail: undefined,
        summary: undefined,
        page: this.state.page && nextRows
          ? { ...this.state.page, rows: nextRows, totalElements: Math.max(0, this.state.page.totalElements - 1) }
          : this.state.page,
        notice: 'Đã xóa hồ sơ.',
      });
      return true;
    } catch (error) {
      if (this.current(active, request)) this.report(active, issueFrom(error), 'writeIssue');
      return false;
    } finally {
      this.endWrite(request);
    }
  }

  async loadClassifyQuestions() {
    const active = this.scope();
    if (!active || !this.visible || this.denied || this.state.view === 'classify') return;
    if (!canClassifyRecord(active.scope.role)) {
      this.update({ classifyIssue: 'forbidden' });
      return;
    }
    if (!this.state.online) {
      this.update({ classifyIssue: 'offline' });
      return;
    }
    const request = new AbortController();
    this.classifyRequest = request;
    this.viewBeforeClassify = this.state.view;
    this.update({ view: 'classify', classifyReading: true, classifyIssue: undefined, classifyResult: undefined });
    try {
      const questions = await this.repository.classifyQuestions(active.access, active.scope, request.signal);
      if (!this.current(active, request) || this.classifyRequest !== request) return;
      this.update({ classifyQuestions: questions, classifyReading: false });
    } catch (error) {
      if (this.current(active, request) && this.classifyRequest === request) {
        this.update({ classifyReading: false });
        this.report(active, issueFrom(error), 'classifyIssue');
      }
    }
  }

  closeClassify() {
    if (this.state.view !== 'classify') return;
    this.classifyRequest?.abort();
    this.classifyRequest = undefined;
    this.update({
      view: this.viewBeforeClassify ?? (canListRecords(this.state.role) ? 'list' : 'history'),
      classifyReading: false, classifyQuestions: undefined, classifyResult: undefined, classifyIssue: undefined,
    });
    this.viewBeforeClassify = undefined;
  }

  async classify(answers: ClassifyAnswer[]): Promise<ClassifyResult | undefined> {
    const active = this.writable(canClassifyRecord);
    if (!active) return undefined;
    if (!answers.length) {
      this.update({ classifyIssue: 'validation' });
      return undefined;
    }
    const request = this.beginWrite();
    try {
      const result = await this.repository.classify(active.access, active.scope, answers, request.signal);
      if (!this.current(active, request)) return undefined;
      this.update({ classifyResult: result, classifyIssue: undefined });
      return result;
    } catch (error) {
      if (this.current(active, request)) this.report(active, issueFrom(error), 'classifyIssue');
      return undefined;
    } finally {
      this.endWrite(request);
    }
  }

  async accept(recordId: string): Promise<boolean> {
    const active = this.writable(canAcceptRecord);
    if (!active) return false;
    const request = this.beginWrite();
    try {
      const accepted = await this.repository.accept(active.access, active.scope, recordId, request.signal);
      if (!this.current(active, request)) return false;
      const base = this.state.detail?.record ?? this.state.page?.rows.find((row) => row.recordId === recordId);
      if (base) {
        await this.applyRecordUpdate(
          active,
          { ...base, trangThai: accepted.trangThai, assignedDoctorId: accepted.assignedDoctorId },
          'Đã nhận ca thành công.',
        );
      } else {
        this.update({ notice: 'Đã nhận ca thành công.' });
      }
      return true;
    } catch (error) {
      if (this.current(active, request)) this.report(active, issueFrom(error), 'writeIssue');
      return false;
    } finally {
      this.endWrite(request);
    }
  }

  async complete(recordId: string, instructions: string): Promise<boolean> {
    const active = this.writable(canCompleteRecord);
    if (!active) return false;
    if (!instructions.trim()) {
      this.update({ writeIssue: 'validation' });
      return false;
    }
    const request = this.beginWrite();
    try {
      const completed = await this.repository.complete(active.access, active.scope, recordId, instructions, request.signal);
      if (!this.current(active, request)) return false;
      const base = this.state.detail?.record ?? this.state.page?.rows.find((row) => row.recordId === recordId);
      if (base) {
        await this.applyRecordUpdate(
          active,
          { ...base, trangThai: completed.trangThai, completedAt: completed.completedAt, instructions: completed.instructions },
          'Đã chốt hồ sơ thành công.',
        );
      } else {
        this.update({ notice: 'Đã chốt hồ sơ thành công.' });
      }
      return true;
    } catch (error) {
      if (this.current(active, request)) this.report(active, issueFrom(error), 'writeIssue');
      return false;
    } finally {
      this.endWrite(request);
    }
  }

  private async afterCreate(active: Active, created: MedicalRecord) {
    this.pendingCreate = undefined;
    const now = active.access.now();
    if (now !== undefined) {
      await this.cache.clearPages(active.key, active.scope, now, () => this.active === active).catch(() => undefined);
    }
    this.update({
      unconfirmedCreate: false,
      lastCreated: created,
      writeIssue: undefined,
      notice: `Đã tạo hồ sơ #${created.recordId}.`,
    });
    if (this.visible && canListRecords(active.scope.role)) void this.refreshList(true);
  }

  private async applyRecordUpdate(active: Active, updated: MedicalRecord, notice: string) {
    const fetchedAt = active.access.now();
    const merged: MedicalRecord = {
      ...(this.state.detail?.record.recordId === updated.recordId ? this.state.detail.record : {}),
      ...updated,
    };
    const nextDetail: CachedRecordDetail | undefined = this.state.detail && this.state.detail.record.recordId === updated.recordId && fetchedAt !== undefined
      ? { ...this.state.detail, record: merged, fetchedAt }
      : this.state.detail;
    const nextPage = this.state.page
      ? { ...this.state.page, rows: this.state.page.rows.map((row) => row.recordId === updated.recordId ? merged : row) }
      : undefined;
    this.update({ detail: nextDetail, page: nextPage, notice, writeIssue: undefined });
    if (nextDetail) {
      await this.cache.saveDetail(active.key, active.scope, updated.recordId, nextDetail, () => this.active === active).catch(() => undefined);
    }
    if (fetchedAt !== undefined) {
      await this.cache.clearPages(active.key, active.scope, fetchedAt, () => this.active === active).catch(() => undefined);
    }
  }

  applyConfirmedDiagnosis(recordId: string, diagnosis: Record<string, unknown>) {
    const active = this.scope();
    if (!active) return;
    if (this.state.detail && this.state.detail.record.recordId === recordId) {
      const fetchedAt = active.access.now() ?? this.state.detail.fetchedAt;
      const nextDetail: CachedRecordDetail = {
        ...this.state.detail,
        diagnosis: { ...diagnosis },
        fetchedAt,
      };
      this.update({ detail: nextDetail, detailCached: false });
      void this.cache.saveDetail(active.key, active.scope, recordId, nextDetail, () => this.active === active)
        .catch(() => undefined);
    }
  }

  private scope() {
    const active = this.active;
    return active && active.access.now() !== undefined ? active : undefined;
  }

  private current(active: Active, request: AbortController) {
    return !request.signal.aborted && this.active === active && active.access.now() !== undefined;
  }

  private writable(checkRole: (role: string) => boolean) {
    const active = this.scope();
    if (!active || !this.visible || this.denied || this.writeRequest) return undefined;
    if (!checkRole(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return undefined;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return undefined;
    }
    return active;
  }

  private beginWrite() {
    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined, notice: undefined });
    return request;
  }

  private endWrite(request: AbortController) {
    if (this.writeRequest !== request) return;
    this.writeRequest = undefined;
    this.update({ busy: false });
  }

  private report(
    active: Active,
    issue: MedicalRecordIssue,
    field: 'issue' | 'detailIssue' | 'historyIssue' | 'classifyIssue' | 'writeIssue',
  ) {
    if (issue === 'expired') active.access.invalidate('expired');
    else this.update({ [field]: issue });
  }

  private reset(state: MedicalRecordsState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }

  private update(change: Partial<MedicalRecordsState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
}
