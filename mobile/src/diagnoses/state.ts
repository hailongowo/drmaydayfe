import { ProfileError } from '../profile/contracts.ts';
import type { CachedDiagnosis, DiagnosesCache } from './cache.ts';
import {
  buildAcuteDiagnosisBody, buildChronicDiagnosisBody, canManageDiagnoses, DiagnosesError,
  freshness, normalizeRecordIdInput, retention, sanitizeChronicInput,
} from './contracts.ts';
import type {
  AcuteDiagnosisInput, ChronicDiagnosisInput, DecisionSupportResult, DiagnosesAccess,
  DiagnosesFieldErrors, DiagnosesIssue, DiagnosesScope, DiagnosesSourceMode, DiagnosisDraft,
  DiagnosisRecord, DiagnosisRecordType,
} from './contracts.ts';
import type { DiagnosesRepository } from './repository.ts';

export type UnconfirmedDiagnosisWrite = {
  recordId: string;
  loaiBenhAn: DiagnosisRecordType;
  sentAt: number;
};

export type DiagnosesSnapshot = {
  source: DiagnosesSourceMode;
  role: string;
  online: boolean;
  recordId: string;
  recordLabel?: string;
  loaiBenhAn?: DiagnosisRecordType;
  confirmed?: CachedDiagnosis;
  draft?: DiagnosisDraft;
  emptyConfirmed: boolean;
  cached: boolean;
  reading: boolean;
  readIssue?: DiagnosesIssue;
  submitting: boolean;
  writeIssue?: DiagnosesIssue;
  fieldErrors?: DiagnosesFieldErrors;
  notice?: string;
  unconfirmedWrite?: UnconfirmedDiagnosisWrite;
  examId?: string;
  decisionSupport?: DecisionSupportResult;
  cdssReading: boolean;
  cdssIssue?: DiagnosesIssue;
};

const initial = (source: DiagnosesSourceMode): DiagnosesSnapshot => ({
  source,
  role: '',
  online: true,
  recordId: '61',
  emptyConfirmed: false,
  cached: false,
  reading: false,
  submitting: false,
  cdssReading: false,
});

function toIssue(error: unknown, fallback: DiagnosesIssue): DiagnosesIssue {
  if (error instanceof DiagnosesError) return error.issue;
  if (error instanceof ProfileError) return error.kind === 'offline' ? 'offline' : 'expired';
  return fallback;
}

export class DiagnosesFeature {
  private readonly mode: DiagnosesSourceMode;
  private readonly environment: string;
  private readonly repository: DiagnosesRepository;
  private readonly cache: DiagnosesCache;
  private readonly onConfirmed?: (recordId: string, diagnosis: DiagnosisRecord) => void;
  private readonly listeners = new Set<() => void>();
  private state: DiagnosesSnapshot;
  private access?: DiagnosesAccess;
  private key?: string;
  private scope?: DiagnosesScope;
  private generation = 0;
  private active = false;
  private readController?: AbortController;
  private writeController?: AbortController;
  private cdssController?: AbortController;

  constructor(
    mode: DiagnosesSourceMode,
    environment: string,
    repository: DiagnosesRepository,
    cache: DiagnosesCache,
    onConfirmed?: (recordId: string, diagnosis: DiagnosisRecord) => void,
  ) {
    this.mode = mode;
    this.environment = environment;
    this.repository = repository;
    this.cache = cache;
    this.onConfirmed = onConfirmed;
    this.state = initial(mode);
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  activate(access: DiagnosesAccess, key: string, online: boolean) {
    this.stop();
    if (!canManageDiagnoses(access.owner.role)) return;
    this.generation += 1;
    this.access = access;
    this.key = key;
    this.scope = {
      accountId: access.owner.accountId,
      role: access.owner.role,
      environment: this.environment,
      source: this.mode,
    };
    this.reset({
      ...initial(this.mode),
      role: access.owner.role,
      online,
    });
  }

  stop() {
    this.generation += 1;
    this.active = false;
    this.access = undefined;
    this.key = undefined;
    this.scope = undefined;
    this.readController?.abort();
    this.writeController?.abort();
    this.cdssController?.abort();
    this.readController = this.writeController = this.cdssController = undefined;
    this.reset(initial(this.mode));
  }

  open() {
    if (!this.access || !this.scope) return;
    this.active = true;
    void this.refresh(false);
  }

  leave() {
    this.active = false;
    this.readController?.abort();
    this.cdssController?.abort();
    this.readController = this.cdssController = undefined;
    if (this.state.reading || this.state.cdssReading) {
      this.update({ reading: false, cdssReading: false });
    }
  }

  setOnline(online: boolean) {
    if (!this.access || this.state.online === online) return;
    this.update({ online });
    if (online && this.active) {
      void this.refresh(Boolean(this.state.unconfirmedWrite));
    }
  }

  tick() {
    if (!this.access || !this.scope) return;
    const now = this.access.now();
    if (now === undefined) return;
    let changed = false;
    let confirmed = this.state.confirmed;
    let draft = this.state.draft;
    if (confirmed && now - confirmed.fetchedAt >= retention) {
      confirmed = undefined;
      changed = true;
    }
    if (draft && now - draft.savedAt >= retention) {
      draft = undefined;
      changed = true;
    }
    if (changed) {
      this.update({ confirmed, draft, cached: Boolean(confirmed) && this.state.cached });
    }
  }

  async openForRecord(
    recordId: string,
    loaiBenhAn?: DiagnosisRecordType,
    label?: string,
    examId?: string,
  ) {
    if (!this.access || !this.scope) return;
    let normalized = recordId;
    try {
      normalized = normalizeRecordIdInput(recordId);
    } catch {
      this.update({
        writeIssue: 'validation',
        fieldErrors: { recordId: 'Nhập mã hồ sơ hợp lệ.' },
      });
      return;
    }
    this.readController?.abort();
    this.cdssController?.abort();
    this.update({
      recordId: normalized,
      recordLabel: label,
      loaiBenhAn,
      examId,
      confirmed: undefined,
      draft: undefined,
      emptyConfirmed: false,
      cached: false,
      readIssue: undefined,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
      unconfirmedWrite: undefined,
      decisionSupport: undefined,
      cdssIssue: undefined,
    });
    await this.refresh(true);
    if (examId) void this.loadDecisionSupport(examId);
  }

  async selectRecord(rawRecordId: string) {
    await this.openForRecord(rawRecordId);
  }

  async refresh(force = false) {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    if (!access || !key || !scope) return;
    const now = access.now();
    if (now === undefined) return;

    const generation = this.generation;
    const recordId = this.state.recordId;
    const isCurrent = () => this.generation === generation && this.access === access && access.now() !== undefined;

    this.update({ reading: true, readIssue: undefined });

    let cachedEntry: CachedDiagnosis | undefined;
    let cachedDraft: DiagnosisDraft | undefined;
    try {
      const loaded = await this.cache.loadRecord(key, scope, recordId, now);
      if (!isCurrent() || this.state.recordId !== recordId) return;
      cachedEntry = loaded.entry;
      cachedDraft = loaded.draft;
    } catch {
      if (!isCurrent()) return;
    }

    if (cachedEntry || cachedDraft) {
      this.update({
        ...(cachedEntry ? {
          confirmed: cachedEntry,
          loaiBenhAn: this.state.loaiBenhAn ?? cachedEntry.loaiBenhAn,
          emptyConfirmed: !cachedEntry.data,
          cached: true,
        } : {}),
        ...(cachedDraft ? { draft: cachedDraft } : {}),
      });
    }

    const fresh = cachedEntry !== undefined && now - cachedEntry.fetchedAt < freshness;
    if (!this.state.online) {
      this.update({ reading: false, readIssue: undefined });
      return;
    }
    if (!force && fresh && !this.state.unconfirmedWrite) {
      this.update({ reading: false, readIssue: undefined });
      return;
    }

    this.readController?.abort();
    const controller = new AbortController();
    this.readController = controller;
    this.update({ reading: true, readIssue: undefined });

    try {
      const loaded = await this.repository.loadRecordDiagnosis(access, scope, recordId, controller.signal);
      if (!isCurrent() || this.readController !== controller || this.state.recordId !== recordId) return;
      const fetchedAt = access.now() ?? now;
      const entry: CachedDiagnosis = {
        recordId: loaded.recordId,
        loaiBenhAn: loaded.loaiBenhAn,
        ...(loaded.diagnosis ? { data: loaded.diagnosis } : {}),
        fetchedAt,
      };
      await this.cache.saveEntry(key, scope, entry, false, isCurrent).catch(() => undefined);
      if (!isCurrent() || this.readController !== controller) return;

      const hadUnconfirmed = Boolean(this.state.unconfirmedWrite && this.state.unconfirmedWrite.recordId === recordId);
      const keepDraft = this.state.draft && this.state.draft.loaiBenhAn === loaded.loaiBenhAn
        ? this.state.draft
        : undefined;
      this.update({
        loaiBenhAn: loaded.loaiBenhAn,
        confirmed: entry,
        draft: keepDraft,
        emptyConfirmed: !loaded.diagnosis,
        cached: false,
        reading: false,
        readIssue: undefined,
        unconfirmedWrite: hadUnconfirmed ? undefined : this.state.unconfirmedWrite,
        ...(hadUnconfirmed ? {
          writeIssue: undefined,
          notice: 'Đã đối soát kết luận hiện hành từ máy chủ.',
        } : {}),
      });
    } catch (error) {
      if (!isCurrent() || this.readController !== controller) return;
      const issue = toIssue(error, 'server');
      if (issue === 'expired') {
        this.update({ reading: false });
        access.invalidate('expired');
        return;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        void this.cache.evictRecord(key, scope, recordId, access.now() ?? now, isCurrent).catch(() => undefined);
        this.update({
          confirmed: undefined,
          draft: undefined,
          emptyConfirmed: false,
          cached: false,
          reading: false,
          readIssue: issue,
        });
        return;
      }
      this.update({ reading: false, readIssue: issue });
    } finally {
      if (this.readController === controller) this.readController = undefined;
    }
  }

  async loadDecisionSupport(rawExamId?: string) {
    const access = this.access;
    const scope = this.scope;
    if (!access || !scope) return;
    const examId = (rawExamId ?? this.state.examId ?? '').trim();
    if (!examId) return;

    if (this.mode === 'remote') {
      this.update({
        examId,
        decisionSupport: undefined,
        cdssReading: false,
        cdssIssue: 'unsupported',
      });
      return;
    }

    if (!this.state.online) {
      this.update({ examId, cdssReading: false, cdssIssue: 'offline' });
      return;
    }

    const generation = this.generation;
    const isCurrent = () => this.generation === generation && this.access === access && access.now() !== undefined;
    this.cdssController?.abort();
    const controller = new AbortController();
    this.cdssController = controller;
    this.update({ examId, cdssReading: true, cdssIssue: undefined });

    try {
      const result = await this.repository.loadDecisionSupport(access, scope, examId, controller.signal);
      if (!isCurrent() || this.cdssController !== controller) return;
      this.update({ decisionSupport: result, cdssReading: false, cdssIssue: undefined });
    } catch (error) {
      if (!isCurrent() || this.cdssController !== controller) return;
      const issue = toIssue(error, 'server');
      if (issue === 'expired') {
        this.update({ cdssReading: false });
        access.invalidate('expired');
        return;
      }
      this.update({ decisionSupport: undefined, cdssReading: false, cdssIssue: issue });
    } finally {
      if (this.cdssController === controller) this.cdssController = undefined;
    }
  }

  async saveDraft(
    draft:
      | { loaiBenhAn: 'CAP'; recordId: string; input: AcuteDiagnosisInput }
      | { loaiBenhAn: 'MAN'; recordId: string; input: ChronicDiagnosisInput },
  ) {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    if (!access || !key || !scope) return;
    const now = access.now();
    if (now === undefined) return;
    const generation = this.generation;
    const isCurrent = () => this.generation === generation && this.access === access && access.now() !== undefined;

    const normalizedDraft: DiagnosisDraft = draft.loaiBenhAn === 'MAN'
      ? { loaiBenhAn: 'MAN', recordId: draft.recordId, input: sanitizeChronicInput(draft.input), savedAt: now }
      : { loaiBenhAn: 'CAP', recordId: draft.recordId, input: draft.input, savedAt: now };

    this.update({ draft: normalizedDraft, notice: 'Đã lưu nháp trên máy (chưa gửi).' });
    await this.cache.saveDraft(key, scope, normalizedDraft, isCurrent).catch(() => undefined);
  }

  async discardDraft() {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const draft = this.state.draft;
    if (!access || !key || !scope || !draft) return;
    const now = access.now();
    if (now === undefined) return;
    const generation = this.generation;
    const isCurrent = () => this.generation === generation && this.access === access && access.now() !== undefined;
    this.update({ draft: undefined, notice: 'Đã hủy nháp trên máy.' });
    await this.cache.clearDraft(key, scope, draft.recordId, draft.loaiBenhAn, now, isCurrent).catch(() => undefined);
  }

  submitAcute(input: AcuteDiagnosisInput) {
    return this.submit('CAP', () => buildAcuteDiagnosisBody(input, this.state.loaiBenhAn), input.recordId);
  }

  submitChronic(input: ChronicDiagnosisInput) {
    return this.submit('MAN', () => buildChronicDiagnosisBody(input, this.state.loaiBenhAn), input.recordId);
  }

  private async submit(
    targetType: DiagnosisRecordType,
    build: () => ReturnType<typeof buildAcuteDiagnosisBody> | ReturnType<typeof buildChronicDiagnosisBody>,
    rawRecordId: string,
  ) {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    if (!access || !key || !scope) return;
    if (!canManageDiagnoses(scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return;
    }
    // Prevent double-submit while a mutation is already in flight.
    if (this.state.submitting || this.writeController) return;
    if (this.state.unconfirmedWrite) {
      this.update({
        writeIssue: 'offline-after',
        notice: 'Đang có kết quả lưu chưa xác nhận. Hãy tải lại để đối soát trước khi gửi tiếp.',
      });
      return;
    }

    let body: ReturnType<typeof buildAcuteDiagnosisBody> | ReturnType<typeof buildChronicDiagnosisBody>;
    try {
      body = build();
    } catch (error) {
      if (error instanceof DiagnosesError) {
        this.update({
          writeIssue: 'validation',
          fieldErrors: error.fieldErrors,
          notice: undefined,
        });
      }
      return;
    }

    if (!this.state.online) {
      this.update({ writeIssue: 'offline', fieldErrors: undefined, notice: undefined });
      return;
    }

    const now = access.now();
    if (now === undefined) return;
    const generation = this.generation;
    const isCurrent = () => this.generation === generation && this.access === access && access.now() !== undefined;
    const controller = new AbortController();
    this.writeController = controller;
    const recordId = String(body.record_id || rawRecordId);

    this.update({
      submitting: true,
      writeIssue: undefined,
      fieldErrors: undefined,
      notice: undefined,
    });

    try {
      const saved: DiagnosisRecord = targetType === 'CAP'
        ? await this.repository.saveAcuteDiagnosis(
            access,
            scope,
            body as ReturnType<typeof buildAcuteDiagnosisBody>,
            controller.signal,
          )
        : await this.repository.saveChronicDiagnosis(
            access,
            scope,
            body as ReturnType<typeof buildChronicDiagnosisBody>,
            controller.signal,
          );

      if (!isCurrent() || this.writeController !== controller) return;
      const fetchedAt = access.now() ?? now;
      const entry: CachedDiagnosis = {
        recordId: saved.recordId,
        loaiBenhAn: saved.loaiBenhAn,
        data: saved,
        fetchedAt,
      };
      await this.cache.saveEntry(key, scope, entry, true, isCurrent).catch(() => undefined);
      if (!isCurrent() || this.writeController !== controller) return;

      this.update({
        recordId: saved.recordId,
        loaiBenhAn: saved.loaiBenhAn,
        confirmed: entry,
        draft: undefined,
        emptyConfirmed: false,
        cached: false,
        submitting: false,
        writeIssue: undefined,
        fieldErrors: undefined,
        unconfirmedWrite: undefined,
        notice: 'Đã lưu chẩn đoán và cập nhật tóm tắt A0.',
      });
      this.onConfirmed?.(saved.recordId, saved);
    } catch (error) {
      if (!isCurrent() || this.writeController !== controller) return;
      const issue = toIssue(error, 'server');
      if (issue === 'expired') {
        this.update({ submitting: false });
        access.invalidate('expired');
        return;
      }
      if (issue === 'offline-after') {
        this.update({
          submitting: false,
          writeIssue: 'offline-after',
          unconfirmedWrite: { recordId, loaiBenhAn: targetType, sentAt: access.now() ?? now },
          notice: 'Chưa xác nhận kết quả lưu. Kết nối lại để đối soát từ máy chủ.',
        });
        return;
      }
      if (issue === 'type-mismatch') {
        // Keep existing confirmed conclusion intact and reload actual record type from server.
        this.update({
          submitting: false,
          writeIssue: 'type-mismatch',
          notice: 'Hồ sơ không khớp loại chẩn đoán. Đang tải lại loại hồ sơ từ máy chủ.',
        });
        this.writeController = undefined;
        await this.reloadRecordTypeAfterMismatch(recordId);
        return;
      }
      this.update({
        submitting: false,
        writeIssue: issue,
        notice: undefined,
      });
    } finally {
      if (this.writeController === controller) this.writeController = undefined;
    }
  }

  private async reloadRecordTypeAfterMismatch(recordId: string) {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    if (!access || !key || !scope || !this.state.online) return;
    const generation = this.generation;
    const isCurrent = () => this.generation === generation && this.access === access && access.now() !== undefined;
    const controller = new AbortController();
    this.readController?.abort();
    this.readController = controller;
    this.update({ reading: true });
    try {
      const loaded = await this.repository.loadRecordDiagnosis(access, scope, recordId, controller.signal);
      if (!isCurrent() || this.readController !== controller) return;
      const fetchedAt = access.now() ?? Date.now();
      const entry: CachedDiagnosis = {
        recordId: loaded.recordId,
        loaiBenhAn: loaded.loaiBenhAn,
        ...(loaded.diagnosis ? { data: loaded.diagnosis } : {}),
        fetchedAt,
      };
      await this.cache.saveEntry(key, scope, entry, false, isCurrent).catch(() => undefined);
      if (!isCurrent() || this.readController !== controller) return;
      this.update({
        loaiBenhAn: loaded.loaiBenhAn,
        confirmed: entry,
        emptyConfirmed: !loaded.diagnosis,
        cached: false,
        reading: false,
        readIssue: undefined,
        notice: `Đã tải lại loại hồ sơ thực (${loaded.loaiBenhAn}). Giữ nguyên kết luận hiện hành.`,
      });
    } catch {
      if (!isCurrent() || this.readController !== controller) return;
      this.update({ reading: false });
    } finally {
      if (this.readController === controller) this.readController = undefined;
    }
  }

  private reset(state: DiagnosesSnapshot) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }

  private update(change: Partial<DiagnosesSnapshot>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
}
