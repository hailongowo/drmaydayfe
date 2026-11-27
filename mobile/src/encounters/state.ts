import type {
  CachedExamDetail, CachedExamList, CachedPatientFollowUp, EncountersCache,
} from './cache.ts';
import {
  buildCreateExamBody, buildPatientFollowUpBody, buildUpdateExamBody,
  canManageEncounters, canSubmitPatientFollowUp, canViewEncounters,
  EncounterError, freshness, retention, sanitizeExamDetailForRole,
} from './contracts.ts';
import type {
  CreateExamInput, DoctorTab, EncounterIssue, EncountersAccess, EncountersScope,
  EncountersSourceMode, ExamDetail, ExamDraft, FollowUpDraft, PatientFollowUpInput,
  UpdateExamInput,
} from './contracts.ts';
import type { EncountersRepository } from './repository.ts';

type Active = { access: EncountersAccess; key: string; scope: EncountersScope };
type UnconfirmedCreate = { recordId: string; lanKhamThu?: number; knownExamIds: Set<string> };
type UnconfirmedUpdate = { examId: string };
type UnconfirmedFollowUp = { examId: string };

export type EncountersView = 'list' | 'detail';

export type EncountersState = {
  source: EncountersSourceMode;
  role: string;
  view: EncountersView;
  activeTab: DoctorTab;
  online: boolean;
  recordId: string;
  recordLabel?: string;
  list?: CachedExamList;
  listCached?: boolean;
  listReading?: boolean;
  listIssue?: EncounterIssue;
  examId?: string;
  detail?: CachedExamDetail;
  detailCached?: boolean;
  detailReading?: boolean;
  detailIssue?: EncounterIssue;
  followUp?: CachedPatientFollowUp;
  followUpCached?: boolean;
  followUpReading?: boolean;
  followUpIssue?: EncounterIssue;
  examDraft?: ExamDraft;
  followUpDraft?: FollowUpDraft;
  busy?: boolean;
  unconfirmedCreate?: boolean;
  unconfirmedUpdate?: boolean;
  unconfirmedFollowUp?: boolean;
  writeIssue?: EncounterIssue;
  notice?: string;
  lastCreated?: ExamDetail;
};

const initial = (source: EncountersSourceMode, role = '', online = true): EncountersState => ({
  source,
  role,
  view: 'list',
  activeTab: 'A',
  online,
  recordId: '61',
});

const issueFrom = (error: unknown): EncounterIssue =>
  error instanceof EncounterError ? error.issue : 'server';

export const createDraftKey = (recordId: string) => `exam:new:${recordId}`;
export const editDraftKey = (examId: string) => `exam:edit:${examId}`;
export const followUpDraftKey = (examId: string) => `followup:${examId}`;

export class EncountersFeature {
  private readonly sourceMode: EncountersSourceMode;
  private readonly environment: string;
  private readonly repository: EncountersRepository;
  private readonly cache: EncountersCache;
  private readonly listeners = new Set<() => void>();
  private state: EncountersState;
  private active?: Active;
  private visible = false;
  private listRequest?: AbortController;
  private detailRequest?: AbortController;
  private followUpRequest?: AbortController;
  private writeRequest?: AbortController;
  private pendingCreate?: UnconfirmedCreate;
  private pendingUpdate?: UnconfirmedUpdate;
  private pendingFollowUp?: UnconfirmedFollowUp;

  constructor(
    sourceMode: EncountersSourceMode,
    environment: string,
    repository: EncountersRepository,
    cache: EncountersCache,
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

  activate(access: EncountersAccess, key: string, online: boolean) {
    this.stop();
    if (!canViewEncounters(access.owner.role)) return;
    this.active = {
      access,
      key,
      scope: {
        accountId: access.owner.accountId,
        role: access.owner.role,
        environment: this.environment,
        source: this.sourceMode,
      },
    };
    this.reset(initial(this.sourceMode, access.owner.role, online));
  }

  stop() {
    this.active = undefined;
    this.visible = false;
    this.pendingCreate = undefined;
    this.pendingUpdate = undefined;
    this.pendingFollowUp = undefined;
    this.abortAll();
    this.reset(initial(this.sourceMode));
  }

  setOnline(online: boolean) {
    if (!this.active || this.state.online === online) return;
    this.update({ online });
    if (online && this.visible) void this.refresh();
  }

  open() {
    if (!this.active) return;
    this.visible = true;
    if (this.state.view === 'detail' && this.state.examId) {
      void this.openExam(this.state.examId, this.state.recordId);
    } else if (this.state.recordId) {
      void this.loadList(this.state.recordId);
    }
  }

  leave() {
    this.visible = false;
  }

  setTab(tab: DoctorTab) {
    if (this.state.activeTab === tab) return;
    this.update({ activeTab: tab });
  }

  openForRecord(recordId: string, label?: string) {
    const clean = recordId.trim();
    if (!clean) return;
    this.pendingCreate = undefined;
    this.update({
      view: 'list',
      recordId: clean,
      recordLabel: label,
      examId: undefined,
      detail: undefined,
      detailIssue: undefined,
      followUp: undefined,
      followUpIssue: undefined,
      writeIssue: undefined,
      notice: undefined,
      unconfirmedCreate: false,
      unconfirmedUpdate: false,
      unconfirmedFollowUp: false,
    });
    if (this.active) void this.loadList(clean);
  }

  async openExam(examId: string, recordId?: string, force = false) {
    const clean = examId.trim();
    if (!clean) return;
    this.pendingUpdate = undefined;
    this.pendingFollowUp = undefined;
    this.update({
      view: 'detail',
      examId: clean,
      ...(recordId?.trim() ? { recordId: recordId.trim() } : {}),
      detail: this.state.examId === clean ? this.state.detail : undefined,
      detailCached: false,
      detailIssue: undefined,
      followUp: this.state.examId === clean ? this.state.followUp : undefined,
      followUpCached: false,
      followUpIssue: undefined,
      examDraft: undefined,
      followUpDraft: undefined,
      writeIssue: undefined,
      notice: undefined,
      unconfirmedUpdate: false,
      unconfirmedFollowUp: false,
    });
    const active = this.active;
    if (!active) return;
    await Promise.all([
      this.loadDetail(clean, force),
      this.loadFollowUp(clean, force),
      this.loadDraftsForExam(clean),
    ]);
  }

  backToList() {
    this.pendingUpdate = undefined;
    this.pendingFollowUp = undefined;
    this.update({
      view: 'list',
      examId: undefined,
      detailIssue: undefined,
      followUpIssue: undefined,
      writeIssue: undefined,
      notice: undefined,
      unconfirmedUpdate: false,
      unconfirmedFollowUp: false,
    });
    if (this.active && this.state.recordId) void this.loadList(this.state.recordId);
  }

  async refresh(force = false) {
    if (!this.active) return;
    if (this.state.view === 'detail' && this.state.examId) {
      await Promise.all([
        this.loadDetail(this.state.examId, force),
        this.loadFollowUp(this.state.examId, force),
      ]);
      return;
    }
    if (this.state.recordId) await this.loadList(this.state.recordId, force);
  }

  tick() {
    const now = this.active?.access.now();
    if (now === undefined) return;
    const changes: Partial<EncountersState> = {};
    if (this.state.list && now - this.state.list.fetchedAt >= retention) {
      changes.list = undefined;
      changes.listCached = false;
    }
    if (this.state.detail && now - this.state.detail.fetchedAt >= retention) {
      changes.detail = undefined;
      changes.detailCached = false;
    }
    if (this.state.followUp && now - this.state.followUp.fetchedAt >= retention) {
      changes.followUp = undefined;
      changes.followUpCached = false;
    }
    if (this.state.examDraft && now - this.state.examDraft.savedAt >= retention) {
      changes.examDraft = undefined;
    }
    if (this.state.followUpDraft && now - this.state.followUpDraft.savedAt >= retention) {
      changes.followUpDraft = undefined;
    }
    if (Object.keys(changes).length > 0) this.update(changes);
  }

  async loadList(recordId: string, force = false) {
    const active = this.active;
    const clean = recordId.trim();
    if (!active || !clean) return;
    const now = this.now(active);
    if (now === undefined) return;

    this.listRequest?.abort();
    const request = new AbortController();
    this.listRequest = request;

    let cached: CachedExamList | undefined;
    try {
      cached = await this.cache.loadList(active.key, active.scope, clean, now);
    } catch {
      if (this.current(active) && this.listRequest === request) this.update({ listIssue: 'storage' });
    }
    if (!this.current(active) || this.listRequest !== request) return;

    let createDraft: ExamDraft | undefined;
    try {
      const stored = await this.cache.loadDraft(active.key, active.scope, createDraftKey(clean), now);
      if (stored?.kind === 'exam') createDraft = stored;
    } catch { /* ignore draft load error */ }
    if (!this.current(active) || this.listRequest !== request) return;

    const fresh = cached && now - cached.fetchedAt < freshness;
    this.update({
      recordId: clean,
      list: cached,
      listCached: Boolean(cached),
      examDraft: createDraft,
      listIssue: undefined,
      listReading: this.state.online && (force || !fresh),
    });
    if (!this.state.online || (!force && fresh)) return;

    try {
      const items = await this.repository.listExams(active.scope, clean, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.listRequest !== request) return;
      const result: CachedExamList = { items, fetchedAt };
      this.update({ list: result, listCached: false, listReading: false, listIssue: undefined });
      try {
        await this.cache.saveList(active.key, active.scope, clean, result, () => this.current(active));
      } catch {
        if (this.current(active)) this.update({ listIssue: 'storage' });
      }
    } catch (error) {
      if (!this.current(active) || this.listRequest !== request) return;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        this.update({ list: undefined, listCached: false, listReading: false, listIssue: issue });
        return;
      }
      this.update({ listReading: false, listIssue: issue });
    }
  }

  private async loadDetail(examId: string, force = false) {
    const active = this.active;
    if (!active) return;
    const now = this.now(active);
    if (now === undefined) return;

    this.detailRequest?.abort();
    const request = new AbortController();
    this.detailRequest = request;

    let cached: CachedExamDetail | undefined;
    try {
      cached = await this.cache.loadDetail(active.key, active.scope, examId, now);
    } catch {
      if (this.current(active) && this.detailRequest === request) this.update({ detailIssue: 'storage' });
    }
    if (!this.current(active) || this.detailRequest !== request) return;

    const fresh = cached && now - cached.fetchedAt < freshness;
    this.update({
      detail: cached,
      detailCached: Boolean(cached),
      ...(cached ? { recordId: cached.recordId } : {}),
      detailIssue: undefined,
      detailReading: this.state.online && (force || !fresh),
    });
    if (!this.state.online || (!force && fresh)) return;

    try {
      const detail = await this.repository.getExamDetail(active.scope, examId, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.detailRequest !== request) return;
      const result: CachedExamDetail = { ...sanitizeExamDetailForRole(detail, active.scope.role), fetchedAt };
      this.update({
        detail: result,
        recordId: result.recordId,
        detailCached: false,
        detailReading: false,
        detailIssue: undefined,
      });
      try {
        await this.cache.saveDetail(active.key, active.scope, examId, result, () => this.current(active));
      } catch {
        if (this.current(active)) this.update({ detailIssue: 'storage' });
      }
    } catch (error) {
      if (!this.current(active) || this.detailRequest !== request) return;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        this.update({ detail: undefined, detailCached: false, detailReading: false, detailIssue: issue });
        void this.cache.evictDetail(active.key, active.scope, examId, now, () => this.current(active)).catch(() => undefined);
        return;
      }
      this.update({ detailReading: false, detailIssue: issue });
    }
  }

  private async loadFollowUp(examId: string, force = false) {
    const active = this.active;
    if (!active) return;
    const now = this.now(active);
    if (now === undefined) return;

    this.followUpRequest?.abort();
    const request = new AbortController();
    this.followUpRequest = request;

    let cached: CachedPatientFollowUp | undefined;
    try {
      cached = await this.cache.loadFollowUp(active.key, active.scope, examId, now);
    } catch { /* ignore */ }
    if (!this.current(active) || this.followUpRequest !== request) return;

    const fresh = cached && now - cached.fetchedAt < freshness;
    this.update({
      followUp: cached,
      followUpCached: Boolean(cached),
      followUpIssue: undefined,
      followUpReading: this.state.online && (force || !fresh),
    });
    if (!this.state.online || (!force && fresh)) return;

    try {
      const followUp = await this.repository.getPatientFollowUp(active.scope, examId, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.followUpRequest !== request) return;
      const result: CachedPatientFollowUp = { ...followUp, fetchedAt };
      this.update({ followUp: result, followUpCached: false, followUpReading: false, followUpIssue: undefined });
      try {
        await this.cache.saveFollowUp(active.key, active.scope, examId, result, () => this.current(active));
      } catch { /* ignore */ }
    } catch (error) {
      if (!this.current(active) || this.followUpRequest !== request) return;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return;
      }
      if (issue === 'missing') {
        // Exam simply has no patient follow-up submitted yet.
        this.update({ followUp: undefined, followUpCached: false, followUpReading: false, followUpIssue: undefined });
        return;
      }
      this.update({ followUpReading: false, followUpIssue: issue });
    }
  }

  private async loadDraftsForExam(examId: string) {
    const active = this.active;
    if (!active) return;
    const now = this.now(active);
    if (now === undefined) return;
    try {
      const [examDraft, followUpDraft] = await Promise.all([
        this.cache.loadDraft(active.key, active.scope, editDraftKey(examId), now),
        this.cache.loadDraft(active.key, active.scope, followUpDraftKey(examId), now),
      ]);
      if (!this.current(active) || this.state.examId !== examId) return;
      this.update({
        examDraft: examDraft?.kind === 'exam' ? examDraft : undefined,
        followUpDraft: followUpDraft?.kind === 'follow-up' ? followUpDraft : undefined,
      });
    } catch { /* ignore */ }
  }

  async saveExamDraft(draftKey: string, draft: Omit<ExamDraft, 'kind' | 'savedAt'>) {
    const active = this.active;
    if (!active || !canManageEncounters(active.scope.role)) return false;
    const now = this.now(active);
    if (now === undefined) return false;
    const next: ExamDraft = { ...draft, kind: 'exam', savedAt: now };
    this.update({ examDraft: next, notice: 'Đã lưu nháp trên máy.' });
    try {
      await this.cache.saveDraft(active.key, active.scope, draftKey, next, () => this.current(active));
      return true;
    } catch {
      if (this.current(active)) this.update({ writeIssue: 'storage' });
      return false;
    }
  }

  async saveFollowUpDraft(examId: string, draft: Omit<FollowUpDraft, 'kind' | 'examId' | 'savedAt'>) {
    const active = this.active;
    if (!active || !canSubmitPatientFollowUp(active.scope.role)) return false;
    const now = this.now(active);
    if (now === undefined) return false;
    const next: FollowUpDraft = { ...draft, kind: 'follow-up', examId, savedAt: now };
    this.update({ followUpDraft: next, notice: 'Đã lưu nháp tự khai trên máy.' });
    try {
      await this.cache.saveDraft(active.key, active.scope, followUpDraftKey(examId), next, () => this.current(active));
      return true;
    } catch {
      if (this.current(active)) this.update({ writeIssue: 'storage' });
      return false;
    }
  }

  async createExam(input: CreateExamInput): Promise<ExamDetail | undefined> {
    const active = this.active;
    if (!active || this.state.busy || this.pendingCreate) return undefined;
    if (!canManageEncounters(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return undefined;
    }
    const now = this.now(active);
    if (now === undefined) return undefined;

    let body;
    try {
      body = buildCreateExamBody(input, now);
    } catch (error) {
      this.update({ writeIssue: issueFrom(error) });
      return undefined;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return undefined;
    }

    const knownExamIds = new Set((this.state.list?.items ?? []).map((item) => item.examId));
    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined, notice: undefined });

    try {
      const created = await this.repository.createExam(active.scope, body, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.writeRequest !== request) return undefined;
      const cachedDetail: CachedExamDetail = { ...sanitizeExamDetailForRole(created, active.scope.role), fetchedAt };
      this.update({
        busy: false,
        lastCreated: created,
        examId: created.examId,
        detail: cachedDetail,
        detailCached: false,
        examDraft: undefined,
        notice: `Đã khởi tạo phiên khám #${created.examId} (Lần ${created.lanKhamThu}).`,
      });
      await this.cache.saveDetail(active.key, active.scope, created.examId, cachedDetail, () => this.current(active))
        .catch(() => undefined);
      await this.cache.removeDraft(active.key, active.scope, createDraftKey(body.record_id), fetchedAt, () => this.current(active))
        .catch(() => undefined);
      await this.loadList(body.record_id, true);
      return created;
    } catch (error) {
      if (!this.current(active) || this.writeRequest !== request) return undefined;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return undefined;
      }
      if (issue === 'offline-after') {
        this.pendingCreate = { recordId: body.record_id, lanKhamThu: body.lan_kham_thu, knownExamIds };
        this.update({ busy: false, unconfirmedCreate: true, writeIssue: 'offline-after' });
        return undefined;
      }
      this.update({ busy: false, writeIssue: issue });
      return undefined;
    }
  }

  async reconcileCreate(): Promise<boolean> {
    const active = this.active;
    const pending = this.pendingCreate;
    if (!active || !pending || this.state.busy) return false;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }
    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined });

    try {
      const items = await this.repository.listExams(active.scope, pending.recordId, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.writeRequest !== request) return false;
      const matched = items.find((item) =>
        !pending.knownExamIds.has(item.examId) &&
        (pending.lanKhamThu === undefined || item.lanKhamThu === pending.lanKhamThu));
      const listResult: CachedExamList = { items, fetchedAt };
      this.pendingCreate = undefined;
      this.update({
        busy: false,
        unconfirmedCreate: false,
        list: listResult,
        listCached: false,
        notice: matched
          ? `Đã đối soát: phiên khám #${matched.examId} (Lần ${matched.lanKhamThu}) đã được lưu trên hệ thống.`
          : 'Không thấy phiên khám mới trên hệ thống. Bạn có thể gửi lại.',
      });
      await this.cache.saveList(active.key, active.scope, pending.recordId, listResult, () => this.current(active))
        .catch(() => undefined);
      return Boolean(matched);
    } catch (error) {
      if (!this.current(active) || this.writeRequest !== request) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return false;
      }
      this.update({ busy: false, writeIssue: issue });
      return false;
    }
  }

  async updateExam(examId: string, input: UpdateExamInput): Promise<ExamDetail | undefined> {
    const active = this.active;
    if (!active || this.state.busy || this.pendingUpdate) return undefined;
    if (!canManageEncounters(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return undefined;
    }
    const currentNgayKham = this.state.detail?.ngayKham ?? input.ngayKham ?? '';
    let body;
    try {
      body = buildUpdateExamBody(input, currentNgayKham);
    } catch (error) {
      this.update({ writeIssue: issueFrom(error) });
      return undefined;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return undefined;
    }

    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined, notice: undefined });

    try {
      const updated = await this.repository.updateExam(active.scope, examId, body, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.writeRequest !== request) return undefined;
      const merged: CachedExamDetail = {
        ...sanitizeExamDetailForRole(updated, active.scope.role),
        ...(this.state.detail?.chiTietLamSang ? { chiTietLamSang: this.state.detail.chiTietLamSang } : {}),
        fetchedAt,
      };
      this.update({
        busy: false,
        detail: merged,
        detailCached: false,
        examDraft: undefined,
        notice: 'Đã cập nhật phiên khám.',
      });
      await this.cache.saveDetail(active.key, active.scope, examId, merged, () => this.current(active))
        .catch(() => undefined);
      await this.cache.removeDraft(active.key, active.scope, editDraftKey(examId), fetchedAt, () => this.current(active))
        .catch(() => undefined);
      return updated;
    } catch (error) {
      if (!this.current(active) || this.writeRequest !== request) return undefined;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return undefined;
      }
      if (issue === 'offline-after') {
        this.pendingUpdate = { examId };
        this.update({ busy: false, unconfirmedUpdate: true, writeIssue: 'offline-after' });
        return undefined;
      }
      this.update({ busy: false, writeIssue: issue });
      return undefined;
    }
  }

  async reconcileUpdate(): Promise<boolean> {
    const active = this.active;
    const pending = this.pendingUpdate;
    if (!active || !pending || this.state.busy) return false;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }
    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined });

    try {
      const detail = await this.repository.getExamDetail(active.scope, pending.examId, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.writeRequest !== request) return false;
      const cachedDetail: CachedExamDetail = { ...sanitizeExamDetailForRole(detail, active.scope.role), fetchedAt };
      this.pendingUpdate = undefined;
      this.update({
        busy: false,
        unconfirmedUpdate: false,
        detail: cachedDetail,
        detailCached: false,
        notice: 'Đã tải lại phiên khám để đối soát kết quả cập nhật.',
      });
      await this.cache.saveDetail(active.key, active.scope, pending.examId, cachedDetail, () => this.current(active))
        .catch(() => undefined);
      return true;
    } catch (error) {
      if (!this.current(active) || this.writeRequest !== request) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return false;
      }
      this.update({ busy: false, writeIssue: issue });
      return false;
    }
  }

  async savePatientFollowUp(examId: string, input: PatientFollowUpInput): Promise<boolean> {
    const active = this.active;
    if (!active || this.state.busy || this.pendingFollowUp) return false;
    if (!canSubmitPatientFollowUp(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return false;
    }
    let body;
    try {
      body = buildPatientFollowUpBody(input);
    } catch (error) {
      this.update({ writeIssue: issueFrom(error) });
      return false;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }

    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined, notice: undefined });

    try {
      const saved = await this.repository.upsertPatientFollowUp(active.scope, examId, body, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.writeRequest !== request) return false;
      const cached: CachedPatientFollowUp = { ...saved, fetchedAt };
      this.update({
        busy: false,
        followUp: cached,
        followUpCached: false,
        followUpDraft: undefined,
        notice: 'Đã gửi thông tin tự khai tái khám.',
      });
      await this.cache.saveFollowUp(active.key, active.scope, examId, cached, () => this.current(active))
        .catch(() => undefined);
      await this.cache.removeDraft(active.key, active.scope, followUpDraftKey(examId), fetchedAt, () => this.current(active))
        .catch(() => undefined);
      return true;
    } catch (error) {
      if (!this.current(active) || this.writeRequest !== request) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return false;
      }
      if (issue === 'offline-after') {
        this.pendingFollowUp = { examId };
        this.update({ busy: false, unconfirmedFollowUp: true, writeIssue: 'offline-after' });
        return false;
      }
      this.update({ busy: false, writeIssue: issue });
      return false;
    }
  }

  async reconcileFollowUp(): Promise<boolean> {
    const active = this.active;
    const pending = this.pendingFollowUp;
    if (!active || !pending || this.state.busy) return false;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }
    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined });

    try {
      const followUp = await this.repository.getPatientFollowUp(active.scope, pending.examId, request.signal);
      const fetchedAt = this.now(active);
      if (fetchedAt === undefined || this.writeRequest !== request) return false;
      const cached: CachedPatientFollowUp = { ...followUp, fetchedAt };
      this.pendingFollowUp = undefined;
      this.update({
        busy: false,
        unconfirmedFollowUp: false,
        followUp: cached,
        followUpCached: false,
        notice: 'Đã đối soát thông tin tự khai tái khám từ hệ thống.',
      });
      await this.cache.saveFollowUp(active.key, active.scope, pending.examId, cached, () => this.current(active))
        .catch(() => undefined);
      return true;
    } catch (error) {
      if (!this.current(active) || this.writeRequest !== request) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        active.access.invalidate('expired');
        return false;
      }
      this.update({ busy: false, writeIssue: issue });
      return false;
    }
  }

  private now(active: Active) {
    return this.active === active ? active.access.now() : undefined;
  }

  private current(active: Active) {
    return this.now(active) !== undefined;
  }

  private abortAll() {
    this.listRequest?.abort();
    this.detailRequest?.abort();
    this.followUpRequest?.abort();
    this.writeRequest?.abort();
    this.listRequest = undefined;
    this.detailRequest = undefined;
    this.followUpRequest = undefined;
    this.writeRequest = undefined;
  }

  private update(changes: Partial<EncountersState>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  private reset(next: EncountersState) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}
