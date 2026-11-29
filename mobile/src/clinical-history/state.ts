import { ProfileError } from '../profile/contracts.ts';
import type { CachedRecordHistory, ClinicalHistoryCache } from './cache.ts';
import {
  canEditClinicalHistory, canViewClinicalHistory, ClinicalHistoryError, freshness,
  parseSafeIntId, retention,
} from './contracts.ts';
import type {
  AllergyContextInput, ClinicalHistoryAccess, ClinicalHistoryGroup, ClinicalHistoryIssue,
  ClinicalHistoryScope, ClinicalHistorySourceMode, ClinicalHistoryStep, FamilyHistoryInput,
  InfectionStatusInput, PreviousEpisodesInput, SelfHistoryInput,
} from './contracts.ts';
import type { ClinicalHistoryRepository } from './repository.ts';

export type ClinicalHistorySnapshot = {
  source: ClinicalHistorySourceMode;
  role: string;
  online: boolean;
  recordId: string;
  recordLabel?: string;
  step: ClinicalHistoryStep;
  history?: CachedRecordHistory;
  cached: boolean;
  reading: boolean;
  readIssue?: ClinicalHistoryIssue;
  busyGroup?: ClinicalHistoryGroup;
  writeIssue?: ClinicalHistoryIssue;
  notice?: string;
  unconfirmedGroup?: ClinicalHistoryGroup;
};

const initial = (source: ClinicalHistorySourceMode): ClinicalHistorySnapshot => ({
  source,
  role: '',
  online: true,
  recordId: source === 'mock' ? '61' : '',
  step: 'overview',
  cached: false,
  reading: false,
});

function toIssue(error: unknown, fallback: ClinicalHistoryIssue): ClinicalHistoryIssue {
  if (error instanceof ClinicalHistoryError) return error.issue;
  if (error instanceof ProfileError) return error.kind === 'offline' ? 'offline' : 'expired';
  return fallback;
}

export class ClinicalHistoryFeature {
  private readonly mode: ClinicalHistorySourceMode;
  private readonly environment: string;
  private readonly repository: ClinicalHistoryRepository;
  private readonly cache: ClinicalHistoryCache;
  private readonly listeners = new Set<() => void>();
  private state: ClinicalHistorySnapshot;
  private access?: ClinicalHistoryAccess;
  private key?: string;
  private scope?: ClinicalHistoryScope;
  private generation = 0;
  private active = false;
  private readController?: AbortController;
  private writeController?: AbortController;

  constructor(
    mode: ClinicalHistorySourceMode,
    environment: string,
    repository: ClinicalHistoryRepository,
    cache: ClinicalHistoryCache,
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

  activate(access: ClinicalHistoryAccess, key: string, online: boolean, personId?: string) {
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
    if (online && this.active) void this.loadRecord(this.state.recordId, false);
  }

  open() {
    this.active = true;
    void this.loadRecord(this.state.recordId, false);
  }

  leave() {
    this.active = false;
  }

  async refresh(force = false): Promise<void> {
    if (!this.active) return;
    await this.loadRecord(this.state.recordId, force);
  }

  tick() {
    const now = this.access?.now();
    if (now === undefined || !this.state.history) return;
    if (now - this.state.history.fetchedAt >= retention) {
      this.state = { ...this.state, history: undefined, cached: false };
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

  setStep(step: ClinicalHistoryStep) {
    this.state = { ...this.state, step, writeIssue: undefined };
    this.emit();
  }

  openForRecord(recordId: string, label?: string) {
    const trimmed = recordId.trim();
    this.state = {
      ...this.state,
      recordId: trimmed || this.state.recordId,
      recordLabel: label,
      step: 'overview',
      history: undefined,
      cached: false,
      readIssue: undefined,
      writeIssue: undefined,
      notice: undefined,
      unconfirmedGroup: undefined,
    };
    this.emit();
    return this.loadRecord(trimmed, false);
  }

  async loadRecord(recordId = this.state.recordId, force = false): Promise<boolean> {
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return false;
    if (!canViewClinicalHistory(scope.role)) {
      this.state = { ...this.state, readIssue: 'forbidden', reading: false };
      this.emit();
      return false;
    }

    let normalizedId: string;
    try {
      normalizedId = String(parseSafeIntId(recordId));
    } catch {
      this.state = { ...this.state, readIssue: 'validation', reading: false };
      this.emit();
      return false;
    }

    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && access.now() !== undefined;

    this.readController?.abort();
    const controller = new AbortController();
    this.readController = controller;

    this.state = {
      ...this.state,
      recordId: normalizedId,
      reading: true,
      readIssue: undefined,
    };
    this.emit();

    const cachedEntry = await this.cache.loadRecord(key, scope, normalizedId, now).catch(() => undefined);
    if (!current() || this.readController !== controller) return false;

    if (cachedEntry) {
      this.state = { ...this.state, history: cachedEntry, cached: true };
      this.emit();
    }

    const fresh = cachedEntry && now - cachedEntry.fetchedAt < freshness;
    if (!this.state.online || (!force && fresh)) {
      this.state = { ...this.state, reading: false };
      this.emit();
      return Boolean(cachedEntry);
    }

    try {
      const bundle = await this.repository.loadBundle(access, scope, normalizedId, controller.signal);
      if (!current() || this.readController !== controller) return false;
      const fetchedAt = access.now() ?? now;
      const saved = await this.cache.saveBundle(key, scope, bundle, fetchedAt, current);
      if (!current() || this.readController !== controller) return false;
      this.state = {
        ...this.state,
        history: saved,
        cached: false,
        reading: false,
        readIssue: undefined,
      };
      this.emit();
      return true;
    } catch (error) {
      if (!current() || this.readController !== controller) return false;
      const issue = toIssue(error, 'server');
      if (issue === 'expired') {
        this.state = { ...this.state, reading: false, busyGroup: undefined };
        this.emit();
        access.invalidate('expired');
        return false;
      }
      if (issue === 'forbidden' || issue === 'missing') {
        await this.cache.evictRecord(key, scope, normalizedId, access.now() ?? now, current).catch(() => undefined);
        if (!current() || this.readController !== controller) return false;
        this.state = { ...this.state, history: undefined, cached: false, reading: false, readIssue: issue };
      } else {
        this.state = { ...this.state, reading: false, readIssue: issue };
      }
      this.emit();
      return false;
    } finally {
      if (this.readController === controller) this.readController = undefined;
    }
  }

  saveSelfHistory(input: SelfHistoryInput) {
    return this.runGroupMutation('selfHistory', 'Đã lưu tiền sử bản thân.', async (access, scope, recordId, signal) => {
      const result = await this.repository.upsertSelfHistory(access, scope, recordId, input, signal);
      return result.data;
    });
  }

  saveFamilyHistory(input: FamilyHistoryInput) {
    return this.runGroupMutation('familyHistory', 'Đã lưu tiền sử gia đình.', (access, scope, recordId, signal) =>
      this.repository.updateFamilyHistory(access, scope, recordId, input, signal),
    );
  }

  saveAllergyContext(input: AllergyContextInput) {
    return this.runGroupMutation('allergyContext', 'Đã lưu hoàn cảnh dị ứng.', (access, scope, recordId, signal) =>
      this.repository.upsertAllergyContext(access, scope, recordId, input, signal),
    );
  }

  savePreviousEpisodes(input: PreviousEpisodesInput) {
    return this.runGroupMutation('previousEpisodes', 'Đã lưu đợt bệnh trước.', (access, scope, recordId, signal) =>
      this.repository.upsertPreviousEpisodes(access, scope, recordId, input, signal),
    );
  }

  saveInfectionStatus(input: InfectionStatusInput) {
    return this.runGroupMutation('infectionStatus', 'Đã lưu tình trạng nhiễm trùng.', (access, scope, recordId, signal) =>
      this.repository.upsertInfectionStatus(access, scope, recordId, input, signal),
    );
  }

  async reconcile(): Promise<boolean> {
    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline' };
      this.emit();
      return false;
    }
    const ok = await this.loadRecord(this.state.recordId, true);
    if (ok) {
      this.state = {
        ...this.state,
        unconfirmedGroup: undefined,
        writeIssue: undefined,
        notice: 'Đã đối soát dữ liệu bệnh sử từ hệ thống.',
      };
      this.emit();
    }
    return ok;
  }

  private async runGroupMutation<G extends ClinicalHistoryGroup>(
    group: G,
    successNotice: string,
    work: (
      access: ClinicalHistoryAccess,
      scope: ClinicalHistoryScope,
      recordId: string,
      signal: AbortSignal,
    ) => Promise<
      G extends 'selfHistory' ? NonNullable<CachedRecordHistory['selfHistory']>['data']
        : G extends 'allergyContext' ? NonNullable<CachedRecordHistory['allergyContext']>['data']
        : G extends 'previousEpisodes' ? NonNullable<CachedRecordHistory['previousEpisodes']>['data']
        : G extends 'infectionStatus' ? NonNullable<CachedRecordHistory['infectionStatus']>['data']
        : NonNullable<CachedRecordHistory['familyHistory']>['data']
    >,
  ): Promise<boolean> {
    if (this.state.busyGroup) return false;
    const access = this.access;
    const key = this.key;
    const scope = this.scope;
    const now = access?.now();
    if (!access || !key || !scope || now === undefined) return false;
    if (!canEditClinicalHistory(scope.role)) {
      this.state = { ...this.state, writeIssue: 'forbidden', notice: undefined };
      this.emit();
      return false;
    }
    if (!this.state.online) {
      this.state = { ...this.state, writeIssue: 'offline', notice: undefined };
      this.emit();
      return false;
    }

    const recordId = this.state.recordId;
    const generation = this.generation;
    const current = () => this.generation === generation && this.access === access && access.now() !== undefined;

    this.writeController?.abort();
    const controller = new AbortController();
    this.writeController = controller;

    this.state = { ...this.state, busyGroup: group, writeIssue: undefined, notice: undefined };
    this.emit();

    try {
      const savedData = await work(access, scope, recordId, controller.signal);
      if (!current() || this.writeController !== controller) return false;
      const fetchedAt = access.now() ?? now;
      const meta = this.state.history
        ? {
            recordId: this.state.history.recordId,
            patientId: this.state.history.patientId,
            loaiBenhAn: this.state.history.loaiBenhAn,
            hoTen: this.state.history.hoTen,
          }
        : {
            recordId,
            patientId: scope.personId ?? scope.accountId,
            loaiBenhAn: (group === 'infectionStatus' ? 'CAP' : 'MAN') as 'CAP' | 'MAN',
          };
      const updated = await this.cache.saveGroup(key, scope, meta, group, savedData, fetchedAt, current);
      if (!current() || this.writeController !== controller) return false;
      this.state = {
        ...this.state,
        history: updated ?? this.state.history,
        cached: false,
        busyGroup: undefined,
        writeIssue: undefined,
        unconfirmedGroup: undefined,
        notice: successNotice,
      };
      this.emit();
      return true;
    } catch (error) {
      if (!current() || this.writeController !== controller) return false;
      const issue = toIssue(error, 'server');
      if (issue === 'expired') {
        this.state = { ...this.state, reading: false, busyGroup: undefined };
        this.emit();
        access.invalidate('expired');
        return false;
      }
      this.state = {
        ...this.state,
        busyGroup: undefined,
        writeIssue: issue,
        ...(issue === 'offline-after' ? { unconfirmedGroup: group } : {}),
      };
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
