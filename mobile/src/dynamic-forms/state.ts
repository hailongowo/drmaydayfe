import type {
  CachedRecordAnswers, CachedTemplateDetail, CachedTemplateList, DynamicFormsCache,
} from './cache.ts';
import {
  answerFreshness, answerRetention, answersToMap, buildSubmitAnswersPayload,
  canDesignTemplates, canViewDynamicForms, DynamicFormError, formatFlag,
  parseOrder, reconcileDraftWithTemplate, templateFreshness, templateRetention,
  validateTemplateGraph, validateVisibleRequiredAnswers,
} from './contracts.ts';
import type {
  AnswerDraft, AnswerMap, AnswerValueEntry, DraftMigrationReport, DynamicFormIssue,
  DynamicFormsAccess, DynamicFormsScope, DynamicFormsSourceMode, FilledBy, FormQuestion,
  FormSection, OptionWireBody, QuestionType, QuestionWireBody, SectionWireBody,
  TemplateDetail, TemplateWireBody,
} from './contracts.ts';
import type { DynamicFormsRepository } from './repository.ts';

type Active = { access: DynamicFormsAccess; key: string; scope: DynamicFormsScope };

export type DynamicFormsView = 'templates' | 'form' | 'history' | 'design';

export type DynamicFormsState = {
  source: DynamicFormsSourceMode;
  role: string;
  view: DynamicFormsView;
  online: boolean;
  recordId: string;
  recordStatus?: string;
  recordLabel?: string;
  selectedTemplateId: string;
  templateList?: CachedTemplateList;
  templateListCached?: boolean;
  templateListReading?: boolean;
  templateListIssue?: DynamicFormIssue;
  template?: CachedTemplateDetail;
  templateCached?: boolean;
  templateReading?: boolean;
  templateIssue?: DynamicFormIssue;
  historyTemplate?: CachedTemplateDetail;
  answers?: CachedRecordAnswers;
  answersCached?: boolean;
  answersReading?: boolean;
  answersIssue?: DynamicFormIssue;
  formAnswers: AnswerMap;
  draft?: AnswerDraft;
  migrationReport?: DraftMigrationReport;
  missingRequiredIds: string[];
  busy?: boolean;
  unconfirmedSave?: boolean;
  writeIssue?: DynamicFormIssue;
  notice?: string;
  lastSavedCount?: number;
};

const initial = (source: DynamicFormsSourceMode, role = '', online = true): DynamicFormsState => ({
  source,
  role,
  view: 'templates',
  online,
  recordId: source === 'mock' ? '61' : '',
  selectedTemplateId: source === 'mock' ? '1' : '',
  formAnswers: {},
  missingRequiredIds: [],
});

const issueFrom = (error: unknown): DynamicFormIssue =>
  error instanceof DynamicFormError ? error.issue : 'server';

export class DynamicFormsFeature {
  private readonly sourceMode: DynamicFormsSourceMode;
  private readonly environment: string;
  private readonly repository: DynamicFormsRepository;
  private readonly cache: DynamicFormsCache;
  private readonly listeners = new Set<() => void>();
  private state: DynamicFormsState;
  private active?: Active;
  private visible = false;
  private listRequest?: AbortController;
  private templateRequest?: AbortController;
  private answersRequest?: AbortController;
  private writeRequest?: AbortController;

  constructor(
    sourceMode: DynamicFormsSourceMode,
    environment: string,
    repository: DynamicFormsRepository,
    cache: DynamicFormsCache,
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

  activate(access: DynamicFormsAccess, key: string, online: boolean) {
    this.stop();
    if (!canViewDynamicForms(access.owner.role)) return;
    this.active = {
      access,
      key,
      scope: {
        accountId: access.owner.accountId,
        role: access.owner.role,
        environment: this.environment,
        source: this.sourceMode,
        authorize: access.authorize,
      },
    };
    this.reset(initial(this.sourceMode, access.owner.role, online));
  }

  stop() {
    this.active = undefined;
    this.visible = false;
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
    void this.loadTemplates();
    if (this.state.view === 'form' || this.state.view === 'design') {
      void this.selectTemplate(this.state.selectedTemplateId);
      if (this.state.view === 'form') void this.loadAnswers(this.state.recordId);
    } else if (this.state.view === 'history') {
      void this.openHistory(this.state.recordId);
    }
  }

  leave() {
    this.visible = false;
  }

  setView(view: DynamicFormsView) {
    if (!this.active) return;
    if (view === 'design' && !canDesignTemplates(this.active.scope.role)) return;
    this.update({ view, writeIssue: undefined, notice: undefined });
    if (view === 'templates') void this.loadTemplates();
    if (view === 'form') {
      void this.selectTemplate(this.state.selectedTemplateId);
      void this.loadAnswers(this.state.recordId);
    }
    if (view === 'design') void this.selectTemplate(this.state.selectedTemplateId);
    if (view === 'history') void this.openHistory(this.state.recordId);
  }

  openForRecord(recordId: string, templateId?: string, label?: string, recordStatus?: string) {
    const cleanRecord = recordId.trim() || (this.state.source === 'mock' ? '61' : '');
    const nextTemplateId = templateId?.trim() || this.state.selectedTemplateId;
    this.update({
      recordId: cleanRecord,
      recordLabel: label,
      recordStatus,
      selectedTemplateId: nextTemplateId,
      view: 'form',
      answers: undefined,
      draft: undefined,
      migrationReport: undefined,
      missingRequiredIds: [],
      unconfirmedSave: false,
      writeIssue: undefined,
      notice: undefined,
    });
    if (this.active && this.visible) {
      void this.selectTemplate(nextTemplateId);
      void this.loadAnswers(cleanRecord);
    }
  }

  async refresh(force = false) {
    if (!this.active) return;
    await this.loadTemplates(force);
    if (this.state.view === 'form' || this.state.view === 'design') {
      await this.selectTemplate(this.state.selectedTemplateId, force);
      if (this.state.view === 'form') await this.loadAnswers(this.state.recordId, force);
    } else if (this.state.view === 'history') {
      await this.openHistory(this.state.recordId, force);
    }
  }

  tick() {
    const current = this.active;
    if (!current) return;
    const now = current.access.now();
    if (now === undefined) return;
    const patch: Partial<DynamicFormsState> = {};
    if (this.state.templateList && now - this.state.templateList.fetchedAt >= templateRetention) {
      patch.templateList = undefined;
      patch.templateListCached = undefined;
    }
    if (this.state.template && now - this.state.template.fetchedAt >= templateRetention) {
      patch.template = undefined;
      patch.templateCached = undefined;
    }
    if (this.state.answers && now - this.state.answers.fetchedAt >= answerRetention) {
      patch.answers = undefined;
      patch.answersCached = undefined;
    }
    if (this.state.draft && now - this.state.draft.savedAt >= answerRetention) {
      patch.draft = undefined;
      patch.migrationReport = undefined;
    }
    if (Object.keys(patch).length > 0) this.update(patch);
  }

  async loadTemplates(force = false) {
    const current = this.active;
    if (!current) return;
    const now = current.access.now();
    if (now === undefined) return;

    this.listRequest?.abort();
    const request = new AbortController();
    this.listRequest = request;

    let cached = this.state.templateList;
    if (!cached) {
      cached = await this.cache.loadTemplateList(current.key, current.scope, now).catch(() => undefined);
      if (this.stale(current, request)) return;
      if (cached) this.update({ templateList: cached, templateListCached: true, templateListIssue: undefined });
    }

    if (!this.state.online) {
      this.update({ templateListReading: false, templateListCached: Boolean(cached) });
      return;
    }
    if (!force && cached && now - cached.fetchedAt < templateFreshness) {
      this.update({ templateListReading: false, templateListCached: false });
      return;
    }

    this.update({ templateListReading: true, templateListIssue: undefined });
    try {
      const activeFilter = current.scope.role === 'benh_nhan' ? '1' : undefined;
      const items = await this.repository.listTemplates({ ...current.scope, recordId: this.state.recordId || undefined },
        activeFilter, request.signal);
      const fetchedAt = current.access.now();
      if (this.stale(current, request) || fetchedAt === undefined) return;
      const result: CachedTemplateList = { items, fetchedAt };
      this.update({ templateList: result, templateListCached: false, templateListReading: false, templateListIssue: undefined });
      await this.cache.saveTemplateList(current.key, current.scope, result, () => this.active === current).catch(() => undefined);
    } catch (error) {
      if (this.stale(current, request)) return;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        current.access.invalidate('expired');
        return;
      }
      this.update({ templateListReading: false, templateListIssue: issue });
    } finally {
      if (this.listRequest === request) this.listRequest = undefined;
    }
  }

  async selectTemplate(templateId: string, force = false) {
    const current = this.active;
    if (!current) return;
    const now = current.access.now();
    if (now === undefined) return;

    this.templateRequest?.abort();
    const request = new AbortController();
    this.templateRequest = request;

    const cleanId = templateId.trim() || (this.state.source === 'mock' ? '1' : '');
    if (!cleanId) return;
    this.update({ selectedTemplateId: cleanId, templateIssue: undefined });

    const cached = await this.cache.loadTemplate(current.key, current.scope, cleanId, undefined, now).catch(() => undefined);
    if (this.stale(current, request)) return;
    if (cached) {
      this.update({ template: cached, templateCached: true, templateIssue: undefined });
      await this.hydrateDraftAndAnswers(current, cached, now);
    }

    if (!this.state.online) {
      this.update({ templateReading: false, templateCached: Boolean(cached) });
      return;
    }
    if (!force && cached && now - cached.fetchedAt < templateFreshness) {
      this.update({ templateReading: false, templateCached: false });
      return;
    }

    this.update({ templateReading: true, templateIssue: undefined });
    try {
      const detail = await this.repository.getTemplate({ ...current.scope, recordId: this.state.recordId || undefined },
        cleanId, request.signal);
      const fetchedAt = current.access.now();
      if (this.stale(current, request) || fetchedAt === undefined) return;
      const nextCached: CachedTemplateDetail = { ...detail, fetchedAt };
      this.update({ template: nextCached, templateCached: false, templateReading: false, templateIssue: undefined });
      await this.cache.saveTemplate(current.key, current.scope, nextCached, () => this.active === current).catch(() => undefined);
      if (this.stale(current, request)) return;
      await this.hydrateDraftAndAnswers(current, nextCached, fetchedAt);
    } catch (error) {
      if (this.stale(current, request)) return;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        current.access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        await this.cache.evictTemplate(current.key, current.scope, cleanId, now, () => this.active === current).catch(() => undefined);
        this.update({ template: undefined, templateCached: undefined, templateReading: false, templateIssue: issue });
        return;
      }
      this.update({ templateReading: false, templateIssue: issue });
    } finally {
      if (this.templateRequest === request) this.templateRequest = undefined;
    }
  }

  async loadAnswers(recordId = this.state.recordId, force = false) {
    const current = this.active;
    if (!current) return;
    const now = current.access.now();
    if (now === undefined) return;

    this.answersRequest?.abort();
    const request = new AbortController();
    this.answersRequest = request;

    const cleanRecord = recordId.trim() || (this.state.source === 'mock' ? '61' : '');
    this.update({ recordId: cleanRecord, answersIssue: undefined });
    if (!cleanRecord) {
      this.update({ answers: undefined, answersCached: false, answersReading: false });
      return;
    }

    const cached = await this.cache.loadAnswers(current.key, current.scope, cleanRecord, now).catch(() => undefined);
    if (this.stale(current, request)) return;
    if (cached) {
      this.update({ answers: cached, answersCached: true, answersIssue: undefined });
      if (this.state.template) await this.hydrateDraftAndAnswers(current, this.state.template, now, cached);
    }

    if (!this.state.online) {
      this.update({ answersReading: false, answersCached: Boolean(cached) });
      return;
    }
    if (!force && cached && now - cached.fetchedAt < answerFreshness) {
      this.update({ answersReading: false, answersCached: false });
      return;
    }

    this.update({ answersReading: true, answersIssue: undefined });
    try {
      const items = await this.repository.getAnswers(current.scope, cleanRecord, request.signal);
      const fetchedAt = current.access.now();
      if (this.stale(current, request) || fetchedAt === undefined) return;
      const templateId = cached?.templateId ?? this.state.template?.templateId ?? this.state.selectedTemplateId;
      const templateVersion = cached?.templateVersion ?? this.state.template?.version ?? '1.0';
      const nextAnswers: CachedRecordAnswers = {
        recordId: cleanRecord,
        templateId,
        templateVersion,
        items,
        fetchedAt,
      };
      this.update({ answers: nextAnswers, answersCached: false, answersReading: false, answersIssue: undefined });
      await this.cache.saveAnswers(current.key, current.scope, nextAnswers, () => this.active === current).catch(() => undefined);
      if (this.stale(current, request)) return;
      if (this.state.template) await this.hydrateDraftAndAnswers(current, this.state.template, fetchedAt, nextAnswers);
    } catch (error) {
      if (this.stale(current, request)) return;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        current.access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        await this.cache.evictAnswers(current.key, current.scope, cleanRecord, now, () => this.active === current).catch(() => undefined);
        this.update({ answers: undefined, answersCached: undefined, answersReading: false, answersIssue: issue });
        return;
      }
      this.update({ answersReading: false, answersIssue: issue });
    } finally {
      if (this.answersRequest === request) this.answersRequest = undefined;
    }
  }

  async openHistory(recordId = this.state.recordId, force = false) {
    const current = this.active;
    if (!current) return;
    const now = current.access.now();
    if (now === undefined) return;

    this.update({ view: 'history', recordId: recordId.trim() || (this.state.source === 'mock' ? '61' : '') });
    await this.loadAnswers(recordId, force);
    if (this.active !== current) return;

    const answers = this.state.answers;
    if (!answers) return;
    const versioned = await this.cache
      .loadTemplate(current.key, current.scope, answers.templateId, answers.templateVersion, now)
      .catch(() => undefined);
    if (this.active !== current) return;
    if (versioned) {
      this.update({ historyTemplate: versioned });
    } else if (this.state.template && this.state.template.templateId === answers.templateId) {
      this.update({ historyTemplate: this.state.template });
    } else if (this.state.online) {
      await this.selectTemplate(answers.templateId, force);
      if (this.active === current && this.state.template) {
        this.update({ historyTemplate: this.state.template });
      }
    }
  }

  setAnswer(questionId: string, entry: AnswerValueEntry) {
    const current = this.active;
    const template = this.state.template;
    if (!current || !template) return;
    const now = current.access.now();
    if (now === undefined) return;

    const nextAnswers: AnswerMap = { ...this.state.formAnswers, [questionId]: entry };
    const nextMissing = this.state.missingRequiredIds.filter((id) => id !== questionId);

    // Do not overwrite an un-migrated v1 draft until user resolves migrationReport.
    if (this.state.migrationReport) {
      this.update({ formAnswers: nextAnswers, missingRequiredIds: nextMissing, writeIssue: undefined });
      return;
    }

    const draft: AnswerDraft = {
      recordId: this.state.recordId,
      templateId: template.templateId,
      templateVersion: template.version,
      answers: nextAnswers,
      savedAt: now,
    };
    this.update({ formAnswers: nextAnswers, draft, missingRequiredIds: nextMissing, writeIssue: undefined });
    void this.cache.saveDraft(current.key, current.scope, draft, () => this.active === current).catch(() => undefined);
  }

  acceptMigration() {
    const current = this.active;
    const template = this.state.template;
    const report = this.state.migrationReport;
    if (!current || !template || !report) return;
    const now = current.access.now();
    if (now === undefined) return;

    const draft: AnswerDraft = {
      recordId: this.state.recordId,
      templateId: template.templateId,
      templateVersion: template.version,
      answers: report.migratedAnswers,
      savedAt: now,
    };
    this.update({
      formAnswers: report.migratedAnswers,
      draft,
      migrationReport: undefined,
      notice: `Đã chuyển ${report.matchedQuestionIds.length} câu trả lời khớp từ v${report.fromVersion} sang v${report.toVersion}.`,
    });
    void this.cache.saveDraft(current.key, current.scope, draft, () => this.active === current).catch(() => undefined);
  }

  async discardDraft() {
    const current = this.active;
    const template = this.state.template;
    if (!current || !template) return;
    const now = current.access.now();
    if (now === undefined) return;

    await this.cache.removeDraft(current.key, current.scope, this.state.recordId, template.templateId, now, () => this.active === current).catch(() => undefined);
    if (this.active !== current) return;
    const restored = this.state.answers ? answersToMap(template.sections, this.state.answers.items) : {};
    this.update({
      draft: undefined,
      migrationReport: undefined,
      formAnswers: restored,
      missingRequiredIds: [],
      notice: 'Đã hủy nháp cục bộ.',
    });
  }

  async submitAnswers(): Promise<boolean> {
    const current = this.active;
    const template = this.state.template;
    if (!current || !template || !this.state.recordId || this.state.busy || this.state.unconfirmedSave) return false;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline', notice: undefined });
      return false;
    }

    const missing = validateVisibleRequiredAnswers(
      template.sections,
      this.state.formAnswers,
      current.scope.role,
      this.state.recordStatus,
    );
    if (missing.length > 0) {
      this.update({ missingRequiredIds: missing, writeIssue: 'required-answers', notice: undefined });
      return false;
    }

    let payload;
    try {
      payload = buildSubmitAnswersPayload(
        template.sections,
        this.state.formAnswers,
        current.scope.role,
        this.state.recordStatus,
      );
    } catch (error) {
      this.update({ writeIssue: issueFrom(error), notice: undefined });
      return false;
    }

    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined, missingRequiredIds: [], notice: undefined });
    try {
      const body = this.sourceMode === 'remote'
        ? { ...payload, template_id: template.templateId, template_version: template.version } : payload;
      const count = await this.repository.putAnswers(current.scope, this.state.recordId, body, request.signal);
      const now = current.access.now();
      if (this.stale(current, request) || now === undefined) return false;

      await this.cache.removeDraft(current.key, current.scope, this.state.recordId, template.templateId, now, () => this.active === current).catch(() => undefined);
      if (this.stale(current, request)) return false;

      this.update({
        busy: false,
        draft: undefined,
        migrationReport: undefined,
        lastSavedCount: count,
        notice: `Đã lưu ${count} câu trả lời.`,
      });
      await this.loadAnswers(this.state.recordId, true);
      return true;
    } catch (error) {
      if (this.stale(current, request)) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        current.access.invalidate('expired');
        return false;
      }
      if (issue === 'offline-after') {
        this.update({ busy: false, unconfirmedSave: true, writeIssue: 'offline-after', notice: undefined });
        return false;
      }
      this.update({ busy: false, writeIssue: issue, notice: undefined });
      return false;
    } finally {
      if (this.writeRequest === request) this.writeRequest = undefined;
    }
  }

  async reconcileSave(): Promise<boolean> {
    const current = this.active;
    const template = this.state.template;
    if (!current || !template || this.state.busy || !this.state.unconfirmedSave) return false;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }
    this.update({ busy: true, writeIssue: undefined });
    try {
      const items = await this.repository.getAnswers(current.scope, this.state.recordId, new AbortController().signal);
      const now = current.access.now();
      if (this.active !== current || now === undefined) return false;
      const nextAnswers: CachedRecordAnswers = {
        recordId: this.state.recordId,
        templateId: template.templateId,
        templateVersion: template.version,
        items,
        fetchedAt: now,
      };
      await this.cache.saveAnswers(current.key, current.scope, nextAnswers, () => this.active === current).catch(() => undefined);
      await this.cache.removeDraft(current.key, current.scope, this.state.recordId, template.templateId, now, () => this.active === current).catch(() => undefined);
      if (this.active !== current) return false;
      this.update({
        busy: false,
        unconfirmedSave: false,
        answers: nextAnswers,
        answersCached: false,
        draft: undefined,
        formAnswers: answersToMap(template.sections, items),
        notice: `Đã đối soát với máy chủ (${items.length} câu trả lời đã lưu).`,
      });
      return true;
    } catch (error) {
      if (this.active !== current) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        current.access.invalidate('expired');
        return false;
      }
      this.update({ busy: false, writeIssue: issue });
      return false;
    }
  }

  async createTemplate(input: { codeTemplate: string; name: string; description: string; version: string; isActive: boolean }): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    const existingCodes = (this.state.templateList?.items ?? []).map((item) => item.codeTemplate);
    try {
      validateTemplateGraph([], { existingCodes, candidateCode: input.codeTemplate });
      if (!input.name.trim() || !input.version.trim()) throw new DynamicFormError('validation');
    } catch (error) {
      this.update({ writeIssue: issueFrom(error), notice: undefined });
      return false;
    }

    const body: TemplateWireBody = {
      code_template: input.codeTemplate.trim(),
      name: input.name.trim(),
      description: input.description.trim(),
      version: input.version.trim(),
      is_active: formatFlag(input.isActive),
    };
    return this.runDesignMutation(current, async (signal) => {
      const created = await this.repository.createTemplate(current.scope, body, signal);
      await this.loadTemplates(true);
      await this.selectTemplate(created.templateId, true);
      this.update({ notice: `Đã tạo mẫu ${created.codeTemplate} (v${created.version}).` });
    });
  }

  async updateTemplate(
    templateId: string,
    input: { codeTemplate: string; name: string; description: string; version: string; isActive: boolean },
  ): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    const existingCodes = (this.state.templateList?.items ?? [])
      .filter((item) => item.templateId !== templateId)
      .map((item) => item.codeTemplate);
    try {
      validateTemplateGraph([], { existingCodes, candidateCode: input.codeTemplate });
      if (!input.name.trim() || !input.version.trim()) throw new DynamicFormError('validation');
    } catch (error) {
      this.update({ writeIssue: issueFrom(error), notice: undefined });
      return false;
    }

    const body: TemplateWireBody = {
      code_template: input.codeTemplate.trim(),
      name: input.name.trim(),
      description: input.description.trim(),
      version: input.version.trim(),
      is_active: formatFlag(input.isActive),
    };
    return this.runDesignMutation(current, async (signal) => {
      const updated = await this.repository.updateTemplate(current.scope, templateId, body, signal);
      await this.loadTemplates(true);
      await this.selectTemplate(updated.templateId, true);
      this.update({ notice: `Đã cập nhật mẫu ${updated.codeTemplate} (v${updated.version}).` });
    });
  }

  async deleteTemplate(templateId: string): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    return this.runDesignMutation(current, async (signal) => {
      await this.repository.deleteTemplate(current.scope, templateId, signal);
      const now = current.access.now();
      if (now !== undefined) {
        await this.cache.evictTemplate(current.key, current.scope, templateId, now, () => this.active === current).catch(() => undefined);
      }
      await this.loadTemplates(true);
      if (this.state.selectedTemplateId === templateId) {
        this.update({ template: undefined, selectedTemplateId: this.state.templateList?.items[0]?.templateId ?? '' });
      }
      this.update({ notice: `Đã xóa mẫu #${templateId}.` });
    });
  }

  async createSection(
    templateId: string,
    input: { title: string; order: string; isRequired: boolean; filledBy: FilledBy },
  ): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    try {
      const order = parseOrder(input.order);
      const existingSections = this.state.template?.templateId === templateId ? this.state.template.sections : [];
      const candidateSection: FormSection = {
        sectionId: '__new__',
        templateId,
        title: input.title.trim(),
        order,
        isRequired: input.isRequired,
        filledBy: input.filledBy,
        questions: [],
      };
      validateTemplateGraph([...existingSections, candidateSection]);
    } catch {
      this.update({ writeIssue: 'validation', notice: undefined });
      return false;
    }

    const body: SectionWireBody = {
      title: input.title.trim(),
      order: input.order.trim(),
      is_required: formatFlag(input.isRequired),
      filled_by: input.filledBy,
    };
    return this.runDesignMutation(current, async (signal) => {
      await this.repository.createSection(current.scope, templateId, body, signal);
      await this.selectTemplate(templateId, true);
      this.update({ notice: `Đã thêm phần "${body.title}".` });
    });
  }

  async updateSection(
    sectionId: string,
    input: { title: string; order: string; isRequired: boolean; filledBy: FilledBy },
  ): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    try {
      const order = parseOrder(input.order);
      if (this.state.template) {
        const nextSections = this.state.template.sections.map((section) =>
          section.sectionId === sectionId
            ? { ...section, title: input.title.trim(), order, isRequired: input.isRequired, filledBy: input.filledBy }
            : section,
        );
        validateTemplateGraph(nextSections);
      }
    } catch {
      this.update({ writeIssue: 'validation', notice: undefined });
      return false;
    }

    const body: SectionWireBody = {
      title: input.title.trim(),
      order: input.order.trim(),
      is_required: formatFlag(input.isRequired),
      filled_by: input.filledBy,
    };
    return this.runDesignMutation(current, async (signal) => {
      await this.repository.updateSection(current.scope, sectionId, body, signal);
      await this.selectTemplate(this.state.selectedTemplateId, true);
      this.update({ notice: `Đã cập nhật phần #${sectionId}.` });
    });
  }

  async deleteSection(sectionId: string): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    if (this.state.template) {
      try {
        validateTemplateGraph(this.state.template.sections.filter((s) => s.sectionId !== sectionId));
      } catch {
        this.update({ writeIssue: 'validation', notice: undefined });
        return false;
      }
    }
    return this.runDesignMutation(current, async (signal) => {
      await this.repository.deleteSection(current.scope, sectionId, signal);
      await this.selectTemplate(this.state.selectedTemplateId, true);
      this.update({ notice: `Đã xóa phần #${sectionId}.` });
    });
  }

  async createQuestion(
    sectionId: string,
    input: {
      questionId: string;
      questionText: string;
      typeQuestion: QuestionType;
      order: string;
      isRequired: boolean;
      parentQuestionId: string | null;
      showIfAnswer: string | null;
      allowImage: boolean;
      options: OptionWireBody[];
    },
  ): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    try {
      const order = parseOrder(input.order);
      if (this.state.template) {
        const candidate: FormQuestion = {
          sectionId,
          questionId: input.questionId.trim(),
          questionText: input.questionText.trim(),
          typeQuestion: input.typeQuestion,
          order,
          isRequired: input.isRequired,
          parentQuestionId: input.parentQuestionId?.trim() || null,
          showIfAnswer: input.showIfAnswer?.trim() || null,
          allowImage: input.allowImage,
          options: [],
        };
        const nextSections = this.state.template.sections.map((section) =>
          section.sectionId === sectionId
            ? { ...section, questions: [...section.questions, candidate] }
            : section,
        );
        validateTemplateGraph(nextSections);
      }
    } catch {
      this.update({ writeIssue: 'validation', notice: undefined });
      return false;
    }

    const body: QuestionWireBody = {
      question_id: input.questionId.trim(),
      question_text: input.questionText.trim(),
      type_question: input.typeQuestion,
      order: input.order.trim(),
      is_required: formatFlag(input.isRequired),
      parent_question_id: input.parentQuestionId?.trim() || null,
      show_if_answer: input.showIfAnswer?.trim() || null,
      allow_image: formatFlag(input.allowImage),
      options: input.options,
    };
    return this.runDesignMutation(current, async (signal) => {
      await this.repository.createQuestion(current.scope, sectionId, body, signal);
      await this.selectTemplate(this.state.selectedTemplateId, true);
      this.update({ notice: `Đã thêm câu hỏi ${body.question_id}.` });
    });
  }

  async updateQuestion(
    questionKey: string,
    input: {
      questionId: string;
      questionText: string;
      typeQuestion: QuestionType;
      order: string;
      isRequired: boolean;
      parentQuestionId: string | null;
      showIfAnswer: string | null;
      allowImage: boolean;
      options: OptionWireBody[];
    },
  ): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    try {
      const order = parseOrder(input.order);
      if (this.state.template) {
        const nextSections = this.state.template.sections.map((section) => ({
          ...section,
          questions: section.questions.map((question) =>
            question.id === questionKey || question.questionId === questionKey
              ? {
                  ...question,
                  questionId: input.questionId.trim(),
                  questionText: input.questionText.trim(),
                  typeQuestion: input.typeQuestion,
                  order,
                  isRequired: input.isRequired,
                  parentQuestionId: input.parentQuestionId?.trim() || null,
                  showIfAnswer: input.showIfAnswer?.trim() || null,
                  allowImage: input.allowImage,
                }
              : question,
          ),
        }));
        validateTemplateGraph(nextSections);
      }
    } catch {
      this.update({ writeIssue: 'validation', notice: undefined });
      return false;
    }

    const body: QuestionWireBody = {
      question_id: input.questionId.trim(),
      question_text: input.questionText.trim(),
      type_question: input.typeQuestion,
      order: input.order.trim(),
      is_required: formatFlag(input.isRequired),
      parent_question_id: input.parentQuestionId?.trim() || null,
      show_if_answer: input.showIfAnswer?.trim() || null,
      allow_image: formatFlag(input.allowImage),
      options: input.options,
    };
    return this.runDesignMutation(current, async (signal) => {
      await this.repository.updateQuestion(current.scope, questionKey, body, signal);
      await this.selectTemplate(this.state.selectedTemplateId, true);
      this.update({ notice: `Đã cập nhật câu hỏi ${body.question_id}.` });
    });
  }

  async deleteQuestion(questionKey: string): Promise<boolean> {
    const current = this.active;
    if (!current || !canDesignTemplates(current.scope.role) || this.state.busy) return false;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return false; }

    if (this.state.template) {
      try {
        const nextSections = this.state.template.sections.map((section) => ({
          ...section,
          questions: section.questions.filter((q) => q.id !== questionKey && q.questionId !== questionKey),
        }));
        validateTemplateGraph(nextSections);
      } catch {
        this.update({ writeIssue: 'validation', notice: undefined });
        return false;
      }
    }
    return this.runDesignMutation(current, async (signal) => {
      await this.repository.deleteQuestion(current.scope, questionKey, signal);
      await this.selectTemplate(this.state.selectedTemplateId, true);
      this.update({ notice: `Đã xóa câu hỏi ${questionKey}.` });
    });
  }

  private async runDesignMutation(current: Active, work: (signal: AbortSignal) => Promise<void>): Promise<boolean> {
    const request = new AbortController();
    this.writeRequest = request;
    this.update({ busy: true, writeIssue: undefined, notice: undefined });
    try {
      await work(request.signal);
      if (this.stale(current, request)) return false;
      this.update({ busy: false });
      return true;
    } catch (error) {
      if (this.stale(current, request)) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        current.access.invalidate('expired');
        return false;
      }
      this.update({ busy: false, writeIssue: issue, notice: undefined });
      return false;
    } finally {
      if (this.writeRequest === request) this.writeRequest = undefined;
    }
  }

  private async hydrateDraftAndAnswers(
    current: Active,
    template: TemplateDetail,
    now: number,
    explicitAnswers?: CachedRecordAnswers,
  ) {
    const draft = await this.cache
      .loadDraft(current.key, current.scope, this.state.recordId, template.templateId, now)
      .catch(() => undefined);
    if (this.active !== current) return;

    const answers = explicitAnswers ?? this.state.answers;
    const serverMap = answers ? answersToMap(template.sections, answers.items) : {};

    if (draft) {
      if (draft.templateVersion !== template.version) {
        const report = reconcileDraftWithTemplate(draft, template);
        this.update({
          draft,
          migrationReport: report,
          formAnswers: serverMap,
        });
        return;
      }
      this.update({
        draft,
        migrationReport: undefined,
        formAnswers: { ...serverMap, ...draft.answers },
      });
      return;
    }

    this.update({ draft: undefined, migrationReport: undefined, formAnswers: serverMap });
  }

  private stale(current: Active, request: AbortController) {
    return this.active !== current || request.signal.aborted;
  }

  private abortAll() {
    this.listRequest?.abort();
    this.listRequest = undefined;
    this.templateRequest?.abort();
    this.templateRequest = undefined;
    this.answersRequest?.abort();
    this.answersRequest = undefined;
    this.writeRequest?.abort();
    this.writeRequest = undefined;
  }

  private update(patch: Partial<DynamicFormsState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private reset(next: DynamicFormsState) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}
