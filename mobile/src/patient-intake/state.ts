import { canEditSection } from '../dynamic-forms/contracts.ts';
import type { CachedIntakeAnswers, PatientIntakeCache } from './cache.ts';
import { intakeDraftKey } from './cache.ts';
import {
  buildCreateRecordAnswers, buildIntakeSubmitPayload, buildPrefillAnswers,
  canUsePatientIntake, evaluateIntakeVisibility, hasIntakeAnswerValue,
  incompleteVisibleMessage, intakeFreshness, intakeRetention, PatientIntakeError,
  pruneIntakeHiddenAnswers, recordAnswersToIntakeMap, validateIntakeRequiredAnswers,
} from './contracts.ts';
import type {
  IntakeAnswerEntry, IntakeAnswerMap, IntakeBranch, IntakeDraft, IntakePrefillFromTriage,
  IntakeQuestion, IntakeRecordStatus, IntakeRecordSummary, IntakeSourceMode,
  IntakeTemplate, MatrixRow, PatientIntakeAccess, PatientIntakeIssue, PatientIntakeScope,
} from './contracts.ts';
import { templateById, templateForBranch } from './forms.ts';
import type { PatientIntakeRepository } from './repository.ts';

type Active = { access: PatientIntakeAccess; key: string; scope: PatientIntakeScope };

export type PatientIntakeView = 'select' | 'fill' | 'review' | 'submitted';

export type ReviewItem = {
  sectionCode: string;
  questionId: string;
  questionText: string;
  summary: string;
};

export type PatientIntakeState = {
  source: IntakeSourceMode;
  role: string;
  online: boolean;
  view: PatientIntakeView;
  records: IntakeRecordSummary[];
  recordsFetchedAt?: number;
  branch: IntakeBranch;
  template: IntakeTemplate;
  recordId?: string;
  recordStatus?: IntakeRecordStatus;
  prefilledFromTriage: boolean;
  step3AttachmentIds: string[];
  formAnswers: IntakeAnswerMap;
  confirmedAnswers?: CachedIntakeAnswers;
  answersCached?: boolean;
  answersReading?: boolean;
  answersIssue?: PatientIntakeIssue;
  draft?: IntakeDraft;
  missingRequiredIds: string[];
  busy?: boolean;
  unconfirmedSave?: boolean;
  writeIssue?: PatientIntakeIssue;
  errorMessage?: string;
  notice?: string;
  lastSavedRecordId?: string;
  lastSavedCount?: number;
};

const defaultTemplate = templateForBranch('B');

const initialState = (source: IntakeSourceMode, role = '', online = true): PatientIntakeState => ({
  source,
  role,
  online,
  view: 'select',
  records: [],
  branch: 'B',
  template: defaultTemplate,
  prefilledFromTriage: false,
  step3AttachmentIds: [],
  formAnswers: {},
  missingRequiredIds: [],
});

const issueFrom = (error: unknown): PatientIntakeIssue =>
  error instanceof PatientIntakeError ? error.issue : 'server';

export function intakeIssueMessage(issue: PatientIntakeIssue): string {
  switch (issue) {
    case 'required-answers':
    case 'validation':
      return incompleteVisibleMessage;
    case 'offline':
    case 'unsent':
      return 'Đang ngoại tuyến. Nháp đã được lưu mã hóa trên máy; hãy kết nối mạng để gửi.';
    case 'offline-after':
      return 'Mất kết nối sau khi gửi. Trạng thái chưa xác nhận — hãy bấm Đối soát trạng thái trước khi thử lại.';
    case 'expired':
      return 'Phiên đăng nhập đã hết hạn.';
    case 'forbidden':
      return 'Bạn không có quyền thực hiện thao tác này hoặc hồ sơ đã đóng.';
    case 'missing':
      return 'Không tìm thấy hồ sơ bệnh án.';
    case 'data':
      return 'Không đọc được dữ liệu từ dịch vụ. Đã giữ nguyên dữ liệu đã xác nhận.';
    case 'storage':
      return 'Không thể đọc hoặc ghi nháp mã hóa trên thiết bị.';
    default:
      return 'Dịch vụ tạm thời gián đoạn. Dữ liệu nhập vẫn được giữ, vui lòng thử lại.';
  }
}

export function formatReviewValue(question: IntakeQuestion, entry: IntakeAnswerEntry | undefined): string {
  if (!entry) return '';
  if (question.intakeControl === 'photo_upload') {
    const ids = entry.attachmentIds ?? [];
    return ids.length > 0 ? `Ảnh mô phỏng: ${ids.join(', ')}` : '';
  }
  if (question.intakeControl === 'matrix_table') {
    const rows = (entry.matrixRows ?? []).filter((row) => Object.values(row).some((v) => v.trim()));
    return rows.map((row, idx) =>
      `Dòng ${idx + 1}: ${Object.entries(row).filter(([, v]) => v.trim()).map(([k, v]) => `${k}=${v.trim()}`).join(', ')}`,
    ).join(' | ');
  }
  if (question.typeQuestion === 'radio') {
    const opt = question.options.find((o) => o.optionValue === entry.optionValue);
    return opt?.optionText ?? entry.optionValue ?? '';
  }
  if (question.typeQuestion === 'checkbox') {
    const values = entry.selectedValues ?? [];
    return values
      .map((val) => question.options.find((o) => o.optionValue === val)?.optionText ?? val)
      .join(', ');
  }
  return entry.answerText?.trim() ?? '';
}

export class PatientIntakeFeature {
  private readonly sourceMode: IntakeSourceMode;
  private readonly environment: string;
  private readonly repository: PatientIntakeRepository;
  private readonly cache: PatientIntakeCache;
  private readonly listeners = new Set<() => void>();
  private state: PatientIntakeState;
  private active?: Active;
  private visible = false;
  private generation = 0;
  private readRequest?: AbortController;
  private writeRequest?: AbortController;

  constructor(
    sourceMode: IntakeSourceMode,
    environment: string,
    repository: PatientIntakeRepository,
    cache: PatientIntakeCache,
  ) {
    this.sourceMode = sourceMode;
    this.environment = environment;
    this.repository = repository;
    this.cache = cache;
    this.state = initialState(sourceMode);
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  activate(access: PatientIntakeAccess, key: string, online: boolean) {
    this.stop();
    if (!canUsePatientIntake(access.owner.role)) return;
    this.generation += 1;
    const scope: PatientIntakeScope = {
      accountId: access.owner.accountId,
      role: access.owner.role,
      environment: this.environment,
      source: this.sourceMode,
      authorize: access.authorize,
    };
    this.active = { access, key, scope };
    const known = this.repository.listKnownRecords(scope);
    const now = access.now();
    this.update({
      ...initialState(this.sourceMode, access.owner.role, online),
      records: known,
      ...(now !== undefined ? { recordsFetchedAt: now } : {}),
    });
    if (now !== undefined && known.length > 0) {
      const gen = this.generation;
      void this.cache.saveRecords(key, scope, known, now, () => this.isCurrent(gen)).catch(() => undefined);
    }
  }

  stop() {
    this.generation += 1;
    this.active = undefined;
    this.visible = false;
    this.readRequest?.abort();
    this.readRequest = undefined;
    this.writeRequest?.abort();
    this.writeRequest = undefined;
    this.update(initialState(this.sourceMode));
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.update({ ...this.state, online });
    if (online && this.visible && this.state.recordId) {
      void this.loadRecordAnswers(this.state.recordId, false);
    }
  }

  open() {
    this.visible = true;
    const ctx = this.currentContext();
    if (!ctx) return;
    this.refreshRecords();
    if (this.state.recordId) {
      void this.loadRecordAnswers(this.state.recordId, false);
    }
  }

  refreshRecords() {
    const ctx = this.currentContext();
    if (ctx) void this.restoreRecordsCache(ctx);
  }

  leave() {
    this.visible = false;
    this.readRequest?.abort();
    this.readRequest = undefined;
  }

  async refresh() {
    if (!this.visible) return;
    if (this.state.recordId) {
      await this.loadRecordAnswers(this.state.recordId, true);
    }
  }

  tick() {
    const ctx = this.currentContext();
    if (!ctx) return;
    const now = ctx.access.now();
    if (now === undefined) return;
    if (this.state.confirmedAnswers && now - this.state.confirmedAnswers.fetchedAt >= intakeRetention) {
      this.update({ ...this.state, confirmedAnswers: undefined, answersCached: false });
    }
    if (this.state.draft && now - this.state.draft.savedAt >= intakeRetention) {
      this.update({ ...this.state, draft: undefined });
    }
  }

  backToSelect() {
    if (this.state.busy) return;
    this.update({
      ...this.state,
      view: 'select',
      missingRequiredIds: [],
      errorMessage: undefined,
      writeIssue: undefined,
      notice: undefined,
    });
  }

  async startNew(branch: IntakeBranch) {
    const ctx = this.currentContext();
    if (!ctx || this.state.busy) return;
    const template = templateForBranch(branch);
    const key = intakeDraftKey(branch);
    const now = ctx.access.now();
    const gen = this.generation;

    let restoredDraft: IntakeDraft | undefined;
    if (now !== undefined) {
      restoredDraft = await this.cache.loadDraft(ctx.key, ctx.scope, key, now).catch(() => undefined);
    }
    if (!this.isCurrent(gen)) return;

    this.update({
      ...this.state,
      view: 'fill',
      branch,
      template,
      recordId: undefined,
      recordStatus: 'draft',
      prefilledFromTriage: false,
      step3AttachmentIds: [],
      formAnswers: restoredDraft ? { ...restoredDraft.answers } : {},
      confirmedAnswers: undefined,
      answersCached: false,
      answersIssue: undefined,
      draft: restoredDraft,
      missingRequiredIds: [],
      unconfirmedSave: false,
      writeIssue: undefined,
      errorMessage: undefined,
      notice: restoredDraft ? 'Đã khôi phục nháp trên máy.' : undefined,
    });
  }

  async startFromTriage(handoff: IntakePrefillFromTriage) {
    const ctx = this.currentContext();
    if (!ctx || this.state.busy) return;
    const template = templateForBranch(handoff.branch);
    const prefilled = buildPrefillAnswers(handoff);
    const now = ctx.access.now() ?? Date.now();
    const draft: IntakeDraft = {
      draftKey: intakeDraftKey(handoff.branch),
      branch: handoff.branch,
      templateId: template.templateId,
      templateVersion: template.version,
      answers: prefilled,
      savedAt: now,
    };

    this.update({
      ...this.state,
      view: 'fill',
      branch: handoff.branch,
      template,
      recordId: undefined,
      recordStatus: 'draft',
      prefilledFromTriage: true,
      step3AttachmentIds: handoff.step3AttachmentIds ? [...handoff.step3AttachmentIds] : [],
      formAnswers: prefilled,
      confirmedAnswers: undefined,
      answersCached: false,
      answersIssue: undefined,
      draft,
      missingRequiredIds: [],
      unconfirmedSave: false,
      writeIssue: undefined,
      errorMessage: undefined,
      notice: 'Đã điền trước thông tin từ bước 2–3 sàng lọc. Vui lòng kiểm tra lại trước khi gửi.',
    });

    const gen = this.generation;
    await this.cache.saveDraft(ctx.key, ctx.scope, draft, () => this.isCurrent(gen)).catch(() => undefined);
  }

  async openExistingRecord(recordId: string, branch?: IntakeBranch, status?: IntakeRecordStatus) {
    const ctx = this.currentContext();
    if (!ctx || this.state.busy) return;
    const known = this.state.records.find((r) => r.recordId === recordId);
    const resolvedBranch = branch ?? known?.branch ?? 'B';
    const resolvedStatus = status ?? known?.status ?? 'pending';
    const template = known ? templateById(known.templateId) : templateForBranch(resolvedBranch);

    this.update({
      ...this.state,
      view: 'fill',
      branch: template.branch,
      template,
      recordId,
      recordStatus: resolvedStatus,
      prefilledFromTriage: false,
      formAnswers: {},
      confirmedAnswers: undefined,
      answersCached: false,
      answersIssue: undefined,
      draft: undefined,
      missingRequiredIds: [],
      unconfirmedSave: false,
      writeIssue: undefined,
      errorMessage: undefined,
      notice: undefined,
    });

    await this.loadRecordAnswers(recordId, true);
  }

  async loadRecordAnswers(recordId: string, force: boolean) {
    const ctx = this.currentContext();
    if (!ctx) return;
    const now = ctx.access.now();
    if (now === undefined) return;
    const gen = this.generation;
    const template = this.state.template;

    const [cached, draft] = await Promise.all([
      this.cache.loadAnswers(ctx.key, ctx.scope, recordId, now).catch(() => undefined),
      this.cache.loadDraft(ctx.key, ctx.scope, intakeDraftKey(template.branch, recordId), now).catch(() => undefined),
    ]);
    if (!this.isCurrent(gen) || this.state.recordId !== recordId) return;

    if (cached) {
      const serverMap = recordAnswersToIntakeMap(template.sections, cached.items);
      this.update({
        ...this.state,
        confirmedAnswers: cached,
        answersCached: true,
        draft,
        formAnswers: draft ? { ...serverMap, ...draft.answers } : serverMap,
      });
    } else if (draft) {
      this.update({ ...this.state, draft, formAnswers: { ...draft.answers } });
    }

    if (!this.state.online) return;
    if (!force && cached && now - cached.fetchedAt < intakeFreshness) return;

    this.readRequest?.abort();
    const controller = new AbortController();
    this.readRequest = controller;
    this.update({ ...this.state, answersReading: true, answersIssue: undefined });

    try {
      const items = await this.repository.getAnswers(ctx.scope, recordId, controller.signal);
      if (!this.isCurrent(gen) || this.readRequest !== controller || this.state.recordId !== recordId) return;
      const fetchedAt = ctx.access.now();
      if (fetchedAt === undefined) return;
      const saved: CachedIntakeAnswers = {
        recordId,
        templateId: template.templateId,
        templateVersion: template.version,
        items,
        fetchedAt,
      };
      await this.cache.saveAnswers(ctx.key, ctx.scope, saved, () => this.isCurrent(gen)).catch(() => undefined);
      if (!this.isCurrent(gen) || this.state.recordId !== recordId) return;
      const serverMap = recordAnswersToIntakeMap(template.sections, items);
      const currentDraft = this.state.draft;
      this.update({
        ...this.state,
        confirmedAnswers: saved,
        answersCached: false,
        answersReading: false,
        answersIssue: undefined,
        formAnswers: currentDraft ? { ...serverMap, ...currentDraft.answers } : serverMap,
      });
    } catch (error) {
      if (!this.isCurrent(gen) || this.readRequest !== controller) return;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        ctx.access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        const ts = ctx.access.now() ?? now;
        await this.cache.evictAnswers(ctx.key, ctx.scope, recordId, ts, () => this.isCurrent(gen)).catch(() => undefined);
        if (!this.isCurrent(gen)) return;
        this.update({
          ...this.state,
          confirmedAnswers: undefined,
          answersCached: false,
          answersReading: false,
          answersIssue: issue,
          errorMessage: intakeIssueMessage(issue),
        });
        return;
      }
      this.update({
        ...this.state,
        answersReading: false,
        answersIssue: issue,
        errorMessage: intakeIssueMessage(issue),
      });
    } finally {
      if (this.readRequest === controller) this.readRequest = undefined;
    }
  }

  setRadio(questionId: string, optionValue: string, questionOptionId?: number) {
    this.editAnswer(questionId, {
      ...this.state.formAnswers[questionId],
      optionValue,
      ...(questionOptionId !== undefined ? { questionOptionId } : {}),
    });
  }

  toggleCheckbox(questionId: string, optionValue: string) {
    const prev = this.state.formAnswers[questionId]?.selectedValues ?? [];
    let next: string[];
    if (prev.includes(optionValue)) {
      next = prev.filter((item) => item !== optionValue);
    } else if (optionValue === 'khong_co') {
      next = ['khong_co'];
    } else {
      next = [...prev.filter((item) => item !== 'khong_co'), optionValue];
    }
    this.editAnswer(questionId, { ...this.state.formAnswers[questionId], selectedValues: next });
  }

  setText(questionId: string, answerText: string) {
    this.editAnswer(questionId, { ...this.state.formAnswers[questionId], answerText });
  }

  toggleSimulatedPhoto(questionId: string, attachmentId: string) {
    const prev = this.state.formAnswers[questionId]?.attachmentIds ?? [];
    const next = prev.includes(attachmentId)
      ? prev.filter((id) => id !== attachmentId)
      : [...prev, attachmentId];
    this.editAnswer(questionId, { ...this.state.formAnswers[questionId], attachmentIds: next });
  }

  setMatrixCell(questionId: string, rowIndex: number, column: string, value: string, columns: readonly string[]) {
    const existing = this.state.formAnswers[questionId]?.matrixRows ?? [];
    const rows: MatrixRow[] = existing.map((r) => ({ ...r }));
    while (rows.length <= rowIndex) {
      rows.push(Object.fromEntries(columns.map((c) => [c, ''])));
    }
    rows[rowIndex] = { ...rows[rowIndex], [column]: value };
    this.editAnswer(questionId, { ...this.state.formAnswers[questionId], matrixRows: rows });
  }

  addMatrixRow(questionId: string, columns: readonly string[]) {
    const existing = this.state.formAnswers[questionId]?.matrixRows ?? [];
    const next = [...existing.map((r) => ({ ...r })), Object.fromEntries(columns.map((c) => [c, '']))];
    this.editAnswer(questionId, { ...this.state.formAnswers[questionId], matrixRows: next });
  }

  removeMatrixRow(questionId: string, rowIndex: number) {
    const existing = this.state.formAnswers[questionId]?.matrixRows ?? [];
    const next = existing.filter((_, idx) => idx !== rowIndex).map((r) => ({ ...r }));
    this.editAnswer(questionId, { ...this.state.formAnswers[questionId], matrixRows: next });
  }

  getVisibleQuestionIds(): Set<string> {
    return evaluateIntakeVisibility(this.state.template.sections, this.state.formAnswers);
  }

  getReviewItems(): ReviewItem[] {
    const pruned = pruneIntakeHiddenAnswers(this.state.template.sections, this.state.formAnswers);
    const visible = evaluateIntakeVisibility(this.state.template.sections, pruned);
    const items: ReviewItem[] = [];
    for (const section of this.state.template.sections) {
      for (const question of section.questions) {
        if (question.intakeControl === 'system_output') continue;
        if (!visible.has(question.questionId)) continue;
        const entry = pruned[question.questionId];
        if (!hasIntakeAnswerValue(question, entry)) continue;
        items.push({
          sectionCode: section.code,
          questionId: question.questionId,
          questionText: question.questionText,
          summary: formatReviewValue(question, entry),
        });
      }
    }
    return items;
  }

  getMissingRequiredIds(sectionId?: string): string[] {
    const ctx = this.currentContext();
    if (!ctx) return [];
    const missing = validateIntakeRequiredAnswers(
      this.state.template.sections, this.state.formAnswers, ctx.scope.role, this.state.recordStatus,
    );
    if (sectionId === undefined) return missing;
    const section = this.state.template.sections.find((item) => item.sectionId === sectionId);
    return missing.filter((id) => section?.questions.some((question) => question.questionId === id));
  }

  validateSection(sectionId: string): boolean {
    const missing = this.getMissingRequiredIds(sectionId);
    if (!missing.length && this.state.writeIssue !== 'required-answers') return true;
    this.update({
      ...this.state,
      missingRequiredIds: missing,
      writeIssue: missing.length ? 'required-answers' : undefined,
      errorMessage: missing.length ? incompleteVisibleMessage : undefined,
    });
    return missing.length === 0;
  }

  goToReview(): boolean {
    const ctx = this.currentContext();
    if (!ctx || this.state.busy) return false;
    if (this.state.recordStatus === 'completed' || this.state.recordStatus === 'cancelled') {
      this.update({ ...this.state, writeIssue: 'forbidden', errorMessage: intakeIssueMessage('forbidden') });
      return false;
    }
    const missing = this.getMissingRequiredIds();
    if (missing.length > 0) {
      this.update({
        ...this.state,
        missingRequiredIds: missing,
        writeIssue: 'required-answers',
        errorMessage: incompleteVisibleMessage,
      });
      return false;
    }
    this.update({
      ...this.state,
      view: 'review',
      missingRequiredIds: [],
      writeIssue: undefined,
      errorMessage: undefined,
    });
    return true;
  }

  backToFill() {
    if (this.state.busy) return;
    this.update({ ...this.state, view: 'fill', errorMessage: undefined, writeIssue: undefined });
  }

  async ensureDraftForPhoto() {
    const ctx = this.currentContext();
    if (!ctx || !this.state.online || this.state.busy) return;
    if (this.state.recordId) return this.state.recordId;
    const gen = this.generation;
    const controller = new AbortController();
    this.writeRequest = controller;
    this.update({ ...this.state, busy: true, writeIssue: undefined });
    try {
      const records = await this.repository.listRecords(ctx.scope, controller.signal);
      const branch = this.state.branch;
      const found = records.find(row => row.branch === branch && row.status === 'draft');
      const result = found ?? await this.repository.createMyRecord(ctx.scope, {
        template_id: this.state.template.templateId,
        answers: buildCreateRecordAnswers(branch, this.state.formAnswers),
      }, controller.signal);
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return;
      this.update({ ...this.state, recordId: result.recordId, recordStatus: result.status });
      return result.recordId;
    } catch (error) {
      if (this.isCurrent(gen)) this.update({ ...this.state, writeIssue: issueFrom(error) });
    } finally {
      if (this.writeRequest === controller) {
        this.writeRequest = undefined;
        this.update({ ...this.state, busy: false });
      }
    }
  }

  async submit(): Promise<boolean> {
    const ctx = this.currentContext();
    if (!ctx || this.writeRequest || this.state.busy) return false;
    if (this.state.unconfirmedSave) {
      this.update({ ...this.state, writeIssue: 'offline-after', errorMessage: intakeIssueMessage('offline-after') });
      return false;
    }
    if (this.state.recordStatus === 'completed' || this.state.recordStatus === 'cancelled') {
      this.update({ ...this.state, writeIssue: 'forbidden', errorMessage: intakeIssueMessage('forbidden') });
      return false;
    }

    const missing = validateIntakeRequiredAnswers(
      this.state.template.sections,
      this.state.formAnswers,
      ctx.scope.role,
      this.state.recordStatus,
    );
    if (missing.length > 0) {
      this.update({
        ...this.state,
        missingRequiredIds: missing,
        writeIssue: 'required-answers',
        errorMessage: incompleteVisibleMessage,
      });
      return false;
    }

    if (!this.state.online) {
      this.update({ ...this.state, writeIssue: 'unsent', errorMessage: intakeIssueMessage('unsent') });
      return false;
    }

    let payload;
    try {
      payload = buildIntakeSubmitPayload(
        this.state.template.sections,
        this.state.formAnswers,
        ctx.scope.role,
        this.state.recordStatus,
      );
    } catch (error) {
      const issue = issueFrom(error);
      this.update({ ...this.state, writeIssue: issue, errorMessage: intakeIssueMessage(issue) });
      return false;
    }

    const gen = this.generation;
    const controller = new AbortController();
    this.writeRequest = controller;
    const draftKeyBefore = intakeDraftKey(this.state.branch, this.state.recordId);
    this.update({
      ...this.state,
      busy: true,
      missingRequiredIds: [],
      writeIssue: undefined,
      errorMessage: undefined,
      notice: undefined,
    });

    let targetRecordId = this.state.recordId;
    try {
      if (!targetRecordId) {
        const created = await this.repository.createMyRecord(
          ctx.scope,
          {
            template_id: this.state.template.templateId,
            answers: buildCreateRecordAnswers(this.state.branch, this.state.formAnswers),
          },
          controller.signal,
        );
        if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;
        targetRecordId = created.recordId;
        this.update({
          ...this.state,
          recordId: created.recordId,
          recordStatus: created.status,
        });
      }

      const count = await this.repository.putAnswers(ctx.scope, targetRecordId, payload, controller.signal);
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;

      const confirmedItems = await this.repository.getAnswers(ctx.scope, targetRecordId, controller.signal)
        .catch(() => undefined);
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;

      const now = ctx.access.now();
      if (now === undefined) return false;

      const updatedRecords = await this.repository.listRecords(ctx.scope, controller.signal).catch(() => this.state.records);
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;
      const cachedAnswers: CachedIntakeAnswers | undefined = confirmedItems
        ? {
            recordId: targetRecordId,
            templateId: this.state.template.templateId,
            templateVersion: this.state.template.version,
            items: confirmedItems,
            fetchedAt: now,
          }
        : undefined;

      await Promise.all([
        this.cache.removeDraft(ctx.key, ctx.scope, draftKeyBefore, now, () => this.isCurrent(gen)),
        this.cache.removeDraft(ctx.key, ctx.scope, intakeDraftKey(this.state.branch, targetRecordId), now, () => this.isCurrent(gen)),
        this.cache.saveRecords(ctx.key, ctx.scope, updatedRecords, now, () => this.isCurrent(gen)),
        ...(cachedAnswers
          ? [this.cache.saveAnswers(ctx.key, ctx.scope, cachedAnswers, () => this.isCurrent(gen))]
          : []),
      ]).catch(() => undefined);
      if (!this.isCurrent(gen)) return false;

      const finalAnswers = confirmedItems
        ? recordAnswersToIntakeMap(this.state.template.sections, confirmedItems)
        : pruneIntakeHiddenAnswers(this.state.template.sections, this.state.formAnswers);

      this.update({
        ...this.state,
        view: 'submitted',
        busy: false,
        records: updatedRecords,
        recordsFetchedAt: now,
        recordId: targetRecordId,
        recordStatus: updatedRecords.find((record) => record.recordId === targetRecordId)?.status ?? this.state.recordStatus,
        formAnswers: finalAnswers,
        confirmedAnswers: cachedAnswers ?? this.state.confirmedAnswers,
        answersCached: false,
        draft: undefined,
        unconfirmedSave: false,
        writeIssue: undefined,
        errorMessage: undefined,
        lastSavedRecordId: targetRecordId,
        lastSavedCount: count,
        notice: `Đã gửi hồ sơ #${targetRecordId} (${count} câu trả lời).`,
      });
      return true;
    } catch (error) {
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        this.update({ ...this.state, busy: false });
        ctx.access.invalidate('expired');
        return false;
      }
      if (issue === 'offline-after') {
        this.update({
          ...this.state,
          busy: false,
          recordId: targetRecordId,
          unconfirmedSave: true,
          writeIssue: 'offline-after',
          errorMessage: intakeIssueMessage('offline-after'),
        });
        return false;
      }
      if ((issue === 'forbidden' || issue === 'missing') && targetRecordId) {
        const ts = ctx.access.now();
        if (ts !== undefined) {
          await this.cache.evictAnswers(ctx.key, ctx.scope, targetRecordId, ts, () => this.isCurrent(gen))
            .catch(() => undefined);
        }
      }
      if (!this.isCurrent(gen)) return false;
      this.update({
        ...this.state,
        busy: false,
        writeIssue: issue,
        errorMessage: intakeIssueMessage(issue),
      });
      return false;
    } finally {
      if (this.writeRequest === controller) this.writeRequest = undefined;
    }
  }

  async reconcileUnconfirmed(): Promise<boolean> {
    const ctx = this.currentContext();
    if (!ctx || this.state.busy || !this.state.unconfirmedSave) return false;
    if (!this.state.online) {
      this.update({ ...this.state, errorMessage: intakeIssueMessage('offline') });
      return false;
    }

    const gen = this.generation;
    const controller = new AbortController();
    this.writeRequest = controller;
    this.update({ ...this.state, busy: true, errorMessage: undefined });

    try {
      let targetRecordId = this.state.recordId;
      const latestRecords = await this.repository.listRecords(ctx.scope, controller.signal);
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;
      if (!targetRecordId) {
        const matched = latestRecords.find((r) => r.branch === this.state.branch && r.status === 'draft');
        targetRecordId = matched?.recordId;
      }

      if (!targetRecordId) {
        if (!this.isCurrent(gen)) return false;
        this.update({
          ...this.state,
          busy: false,
          unconfirmedSave: false,
          writeIssue: undefined,
          notice: 'Chưa thấy bản ghi mới trên máy chủ. Bạn có thể gửi lại.',
        });
        return false;
      }

      const items = await this.repository.getAnswers(ctx.scope, targetRecordId, controller.signal);
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;
      const now = ctx.access.now();
      if (now === undefined) return false;

      if (items.length > 0) {
        const cachedAnswers: CachedIntakeAnswers = {
          recordId: targetRecordId,
          templateId: this.state.template.templateId,
          templateVersion: this.state.template.version,
          items,
          fetchedAt: now,
        };
        await Promise.all([
          this.cache.saveAnswers(ctx.key, ctx.scope, cachedAnswers, () => this.isCurrent(gen)),
          this.cache.removeDraft(ctx.key, ctx.scope, intakeDraftKey(this.state.branch, targetRecordId), now, () => this.isCurrent(gen)),
          this.cache.removeDraft(ctx.key, ctx.scope, intakeDraftKey(this.state.branch), now, () => this.isCurrent(gen)),
        ]).catch(() => undefined);
        if (!this.isCurrent(gen)) return false;

        this.update({
          ...this.state,
          view: 'submitted',
          busy: false,
          records: latestRecords,
          recordsFetchedAt: now,
          recordId: targetRecordId,
          recordStatus: latestRecords.find((record) => record.recordId === targetRecordId)?.status ?? this.state.recordStatus,
          confirmedAnswers: cachedAnswers,
          answersCached: false,
          formAnswers: recordAnswersToIntakeMap(this.state.template.sections, items),
          draft: undefined,
          unconfirmedSave: false,
          writeIssue: undefined,
          lastSavedRecordId: targetRecordId,
          lastSavedCount: items.length,
          notice: `Đối soát thành công: máy chủ đã lưu ${items.length} câu trả lời cho hồ sơ #${targetRecordId}.`,
        });
        return true;
      }

      this.update({
        ...this.state,
        busy: false,
        recordId: targetRecordId,
        unconfirmedSave: false,
        writeIssue: undefined,
        notice: `Hồ sơ #${targetRecordId} chưa có câu trả lời trên máy chủ. Bạn có thể gửi lại.`,
      });
      return false;
    } catch (error) {
      if (!this.isCurrent(gen) || this.writeRequest !== controller) return false;
      const issue = issueFrom(error);
      if (issue === 'expired') {
        this.update({ ...this.state, busy: false });
        ctx.access.invalidate('expired');
        return false;
      }
      this.update({
        ...this.state,
        busy: false,
        writeIssue: issue,
        errorMessage: intakeIssueMessage(issue),
      });
      return false;
    } finally {
      if (this.writeRequest === controller) this.writeRequest = undefined;
    }
  }

  private editAnswer(questionId: string, entry: IntakeAnswerEntry) {
    const ctx = this.currentContext();
    if (!ctx || this.state.busy) return;
    if (this.state.recordStatus === 'completed' || this.state.recordStatus === 'cancelled') return;

    const section = this.state.template.sections.find((sec) =>
      sec.questions.some((q) => q.questionId === questionId),
    );
    if (section && !canEditSection(ctx.scope.role, section.filledBy, this.state.recordStatus)) return;

    const nextAnswers: IntakeAnswerMap = { ...this.state.formAnswers, [questionId]: entry };
    const now = ctx.access.now() ?? Date.now();
    const draft: IntakeDraft = {
      draftKey: intakeDraftKey(this.state.branch, this.state.recordId),
      ...(this.state.recordId ? { recordId: this.state.recordId } : {}),
      branch: this.state.branch,
      templateId: this.state.template.templateId,
      templateVersion: this.state.template.version,
      answers: nextAnswers,
      savedAt: now,
    };

    this.update({
      ...this.state,
      formAnswers: nextAnswers,
      draft,
      missingRequiredIds: this.state.missingRequiredIds.filter((id) => id !== questionId),
      errorMessage: undefined,
      writeIssue: undefined,
    });

    const gen = this.generation;
    void this.cache.saveDraft(ctx.key, ctx.scope, draft, () => this.isCurrent(gen)).catch(() => undefined);
  }

  private async restoreRecordsCache(ctx: Active) {
    const now = ctx.access.now();
    if (now === undefined) return;
    const gen = this.generation;
    const cached = await this.cache.loadRecords(ctx.key, ctx.scope, now).catch(() => undefined);
    if (!this.isCurrent(gen)) return;
    if (cached && this.state.records.length === 0) {
      this.update({ ...this.state, records: cached.items, recordsFetchedAt: cached.fetchedAt });
    }
    if (this.sourceMode === 'remote' && this.state.online) {
      const records = await this.repository.listRecords(ctx.scope, new AbortController().signal).catch(() => undefined);
      if (records && this.isCurrent(gen)) {
        this.update({ ...this.state, records, recordsFetchedAt: now });
        await this.cache.saveRecords(ctx.key, ctx.scope, records, now, () => this.isCurrent(gen)).catch(() => undefined);
      }
    }
  }

  private currentContext(): Active | undefined {
    const active = this.active;
    if (!active || active.access.now() === undefined) return undefined;
    return active;
  }

  private isCurrent(gen: number): boolean {
    return this.generation === gen && this.currentContext() !== undefined;
  }

  private update(next: PatientIntakeState) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}
