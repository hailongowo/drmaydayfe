import { ProfileCache } from './cache.ts';
import type { CacheState, Draft, Edit, PendingWrite } from './cache.ts';
import { freshness, ProfileError, profileSection } from './contracts.ts';
import type { Confirmed, HisProfile, Owner, ProfileAccess, Section, Source } from './contracts.ts';
import { editableFields, recent, validateChanges } from './fields.ts';
import type { MockProfileSource } from './mock.ts';
import { mockHisTarget } from './mock.ts';
import type { ProfileRepository } from './repository.ts';

type Run = {
  access: ProfileAccess;
  key: string;
  scope: string;
  extension: Exclude<Section, 'person'>;
  opened: boolean;
  ready: Promise<void>;
  nextReadAt: number;
  read?: AbortController;
  write?: AbortController;
  hisRequest?: AbortController;
};

type WriteStatus = { kind: 'saved' | 'failed' | 'unknown'; message?: string };
type His = HisProfile & { fetchedAt: number };
export type ProfileState = CacheState & {
  online: boolean;
  restoring: boolean;
  reading?: Section;
  saving: boolean;
  reads: Partial<Record<Section, ProfileError>>;
  writes: Partial<Record<Section, WriteStatus>>;
  errors: Record<string, string>;
  writeIssue?: string;
  storageIssue?: boolean;
  his?: His;
  hisPending?: boolean;
  hisIssue?: ProfileError;
};

function initial(online: boolean): ProfileState {
  return { online, restoring: false, saving: false, reads: {}, writes: {}, errors: {} };
}

function asError(error: unknown) {
  return error instanceof ProfileError ? error : new ProfileError('network');
}

export function profileMessage(error: ProfileError): string {
  if (error.status !== undefined && error.status >= 500) return 'Dịch vụ tạm thời gián đoạn.';
  switch (error.status) {
    case 400: return error.code === '2004' ? 'Kiểm tra số điện thoại.' : 'Kiểm tra dữ liệu của phần này.';
    case 403: return 'Bạn không có quyền truy cập phần này.';
    case 404: return error.code === '3007' ? 'Không tìm thấy người của tài khoản.' : 'Chưa có dữ liệu.';
    case 409: return 'Dữ liệu bị trùng hoặc đã thay đổi.';
  }
  switch (error.kind) {
    case 'data': return 'Không đọc được dữ liệu hồ sơ.';
    case 'offline': return 'Cần kết nối mạng để tiếp tục.';
    case 'timeout': return 'Kết nối quá thời gian chờ.';
    case 'storage': return 'Không thể cập nhật dữ liệu đã lưu trên thiết bị.';
    case 'scope': return 'Kiểm tra cấu hình và quyền của phiên.';
    default: return 'Không thể kết nối với dịch vụ.';
  }
}

export function hisProfileMessage(error: ProfileError): string {
  if (error.code === '3016') return 'Hồ sơ chưa liên kết HIS.';
  if (error.status === 404) return 'Không có hồ sơ HIS đã lưu.';
  return profileMessage(error);
}

export class ProfileFeature {
  private state = initial(true);
  private run?: Run;
  private readonly listeners = new Set<() => void>();
  private readonly source: Source;
  private readonly environment: string;
  private readonly repository: ProfileRepository;
  private readonly cache: ProfileCache;
  private readonly mock?: MockProfileSource;

  constructor(source: Source, environment: string, repository: ProfileRepository, cache: ProfileCache,
              mock?: MockProfileSource) {
    this.source = source;
    this.environment = environment;
    this.repository = repository;
    this.cache = cache;
    this.mock = mock;
  }

  getSnapshot = () => this.state;
  snapshotFor(owner: Owner) {
    return this.run?.access.owner === owner ? this.state : undefined;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(patch: Partial<ProfileState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  activate(access: ProfileAccess, key: string, online: boolean) {
    this.stop();
    const extension = profileSection(access.owner.role);
    if (!extension) return;
    const scope = JSON.stringify([1, this.environment, this.source, access.owner.accountId, access.owner.role]);
    const run: Run = { access, key, scope, extension, opened: false, ready: Promise.resolve(), nextReadAt: 0 };
    this.run = run;
    this.update({ ...initial(online), restoring: true });
    run.ready = this.restore(run);
    void this.refresh();
  }

  private async restore(run: Run) {
    const now = this.time(run);
    if (now === undefined) return;
    try {
      const data = await this.cache.read(run.key, run.scope, run.extension, Math.floor(now));
      if (this.time(run) !== undefined) this.update({ ...data, restoring: false });
    } catch {
      // A previously published journal may have been lost along with the cache.
      if (this.time(run) !== undefined) this.update({ restoring: false, storageIssue: true, blockedWrites: true });
    }
  }

  stop() {
    const previous = this.run;
    this.run = undefined;
    previous?.read?.abort();
    previous?.write?.abort();
    previous?.hisRequest?.abort();
    this.state = initial(this.state.online);
    this.listeners.forEach((listener) => listener());
  }

  private time(run: Run, signal?: AbortSignal) {
    return this.run === run && !signal?.aborted ? run.access.now() : undefined;
  }

  private persist(run: Run) {
    const { person, details, draft, pending, blockedWrites } = this.state;
    return this.cache.write(run.key, run.scope, { person, details, draft, pending, blockedWrites },
      () => this.time(run) !== undefined);
  }

  private async tryPersist(run: Run) {
    try {
      await this.persist(run);
      if (this.time(run) === undefined) return false;
      if (this.state.storageIssue && !this.state.blockedWrites) this.update({ storageIssue: undefined });
      return true;
    } catch {
      if (this.time(run) !== undefined) this.update({ storageIssue: true });
      return false;
    }
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    if (!online) {
      this.run?.hisRequest?.abort();
      if (this.run) this.run.hisRequest = undefined;
      this.update({ online, his: undefined, hisPending: false, hisIssue: undefined });
    } else {
      this.update({ online });
      void this.refresh(true);
    }
  }

  open() {
    if (!this.run || this.time(this.run) === undefined) return;
    this.run.opened = true;
    void this.refresh();
  }

  tick() {
    this.prune();
    const run = this.run;
    if (!run || this.state.restoring || !this.state.online || run.read || run.write) return;
    const now = this.time(run);
    if (now !== undefined && now >= run.nextReadAt) void this.refresh();
  }

  prune() {
    const run = this.run;
    if (!run) return;
    const now = this.time(run);
    if (now === undefined || this.state.saving) return;
    const { person, details, draft, pending } = this.state;
    const patch: Partial<ProfileState> = {};
    if (person && !recent(person.fetchedAt, now)) {
      patch.person = undefined;
      patch.details = undefined;
      patch.his = undefined;
    }
    if (details && !recent(details.fetchedAt, now)) {
      patch.details = undefined;
      patch.his = undefined;
    }
    if (draft && !recent(draft.at, now)) patch.draft = undefined;
    if (pending && !recent(pending.at, now)) {
      patch.pending = undefined;
      patch.blockedWrites = true;
    }
    if (Object.keys(patch).length) {
      this.update(patch);
      void this.tryPersist(run);
    }
  }

  async refresh(force = false) {
    const run = this.run;
    if (!run) return;
    await run.ready;
    if (this.run !== run) return;
    this.prune();
    const now = this.time(run);
    if (now === undefined || !this.state.online || run.read || run.write) return;
    const { person, details, pending } = this.state;
    const personFresh = person && now - person.fetchedAt < freshness;
    const detailsFresh = details && now - details.fetchedAt < freshness;
    if (!force && !pending && personFresh && (!run.opened || detailsFresh)) {
      run.nextReadAt = Math.min(person.fetchedAt, run.opened && details ? details.fetchedAt : person.fetchedAt) + freshness;
      return;
    }
    const request = new AbortController();
    run.read = request;
    run.nextReadAt = now + freshness;
    try {
      await this.reload(run, request.signal);
    } finally {
      if (run.read === request) {
        run.read = undefined;
        if (this.run === run) this.update({ reading: undefined });
      }
    }
  }

  private async reload(run: Run, signal: AbortSignal, includeDetails = false) {
    const person = await this.readSection(run, 'person', signal);
    if (!person || this.time(run, signal) === undefined) return false;
    if (includeDetails || run.opened || this.state.pending) {
      return Boolean(await this.readSection(run, run.extension, signal));
    }
    return true;
  }

  private record(section: Section) {
    return section === 'person' ? this.state.person : this.state.details;
  }

  private async readSection(run: Run, section: Section, signal: AbortSignal): Promise<Confirmed | undefined> {
    if (this.time(run, signal) === undefined || !this.state.online) return;
    this.update({ reading: section, reads: { ...this.state.reads, [section]: undefined } });
    try {
      const data = await this.repository.get(run.access, section, signal);
      const now = this.time(run, signal);
      if (now === undefined) return;
      const expected = this.state.person?.personId ?? this.state.pending?.personId ?? this.state.draft?.personId;
      if (expected && expected !== data.personId) {
        await this.removeSection(run, 'person');
        throw new ProfileError('data');
      }
      const confirmed = { ...data, fetchedAt: Math.floor(now) };
      this.update(section === 'person' ? { person: confirmed } : { details: confirmed });
      this.reconcile(section, confirmed);
      await this.tryPersist(run);
      return this.time(run, signal) === undefined ? undefined : confirmed;
    } catch (error) {
      if (this.time(run, signal) === undefined) return;
      const issue = asError(error);
      if (issue.status === 401) {
        run.access.invalidate('expired');
        return;
      }
      this.update({ reads: { ...this.state.reads, [section]: issue } });
      if (issue.status === 403 || issue.status === 404) await this.removeSection(run, section);
    }
  }

  private async removeSection(run: Run, section: Section) {
    run.hisRequest?.abort();
    run.hisRequest = undefined;
    if (section === 'person') {
      this.update({ person: undefined, details: undefined, draft: undefined,
        pending: undefined, blockedWrites: this.state.blockedWrites || !!this.state.pending,
        his: undefined, hisPending: false });
    } else {
      const draft = this.state.draft;
      const remaining = draft?.edits.person ? { ...draft, edits: { person: draft.edits.person } } : undefined;
      const pending = this.state.pending;
      this.update({ details: undefined, draft: remaining, pending: pending?.section === section ? undefined : pending,
        blockedWrites: this.state.blockedWrites || pending?.section === section, his: undefined, hisPending: false });
    }
    if (!(await this.tryPersist(run)) && this.time(run) !== undefined) run.access.invalidate('storage');
  }

  private reconcile(section: Section, confirmed: Confirmed) {
    const pending = this.state.pending;
    if (!pending || pending.section !== section || pending.personId !== confirmed.personId) return;
    if (Object.entries(pending.edit.values).every(([key, value]) => confirmed.fields[key] === value)) {
      this.confirmWrite(section);
    } else {
      this.update({ writes: { ...this.state.writes, [section]: { kind: 'unknown' } } });
    }
  }

  private confirmWrite(section: Section) {
    const draft = this.state.draft;
    const edits = { ...draft?.edits };
    delete edits[section];
    this.update({
      draft: draft && Object.keys(edits).length ? { ...draft, edits } : undefined,
      pending: this.state.pending?.section === section ? undefined : this.state.pending,
      writes: { ...this.state.writes, [section]: { kind: 'saved' } },
    });
  }

  editable(section: Section) {
    const run = this.run;
    return run && this.state.details && this.record(section)
      ? editableFields(section, run.access.owner.role, this.state.details.fields) : [];
  }

  setField(section: Section, key: string, value: string) {
    const run = this.run;
    const base = this.record(section);
    if (!run || !base || this.state.saving || this.state.pending || this.state.blockedWrites ||
        !this.editable(section).some((field) => field.key === key)) return;
    const now = this.time(run);
    if (now === undefined) return;
    const edits = { ...this.state.draft?.edits };
    const edit = edits[section];
    const before = edit && Object.hasOwn(edit.before, key) ? edit.before[key] : base.fields[key];
    const sectionEdit: Edit = { before: { ...edit?.before }, values: { ...edit?.values } };
    if (value === (before ?? '')) {
      delete sectionEdit.before[key];
      delete sectionEdit.values[key];
    } else {
      sectionEdit.before[key] = before;
      sectionEdit.values[key] = value;
    }
    if (Object.keys(sectionEdit.values).length) edits[section] = sectionEdit;
    else delete edits[section];
    const draft: Draft | undefined = Object.keys(edits).length
      ? { personId: base.personId, at: Math.floor(now), edits } : undefined;
    const errors = { ...this.state.errors };
    delete errors[key];
    this.update({ draft, errors, writeIssue: undefined, writes: { ...this.state.writes, [section]: undefined } });
    void this.tryPersist(run);
  }

  async discard() {
    const run = this.run;
    if (!run || this.time(run) === undefined || this.state.saving || this.state.pending) return;
    this.update({ draft: undefined, errors: {}, writeIssue: undefined });
    await this.tryPersist(run);
  }

  async save() {
    const run = this.run;
    if (!run || !this.state.online || !this.state.draft || this.state.saving || this.state.pending ||
        this.state.blockedWrites || this.time(run) === undefined) return;
    run.read?.abort();
    run.read = undefined;
    const request = new AbortController();
    run.write = request;
    this.update({ saving: true, writeIssue: undefined, errors: {}, reading: undefined });
    try {
      await this.saveDraft(run, request.signal);
    } finally {
      if (run.write === request && this.run === run) {
        run.write = undefined;
        this.update({ saving: false, reading: undefined });
      }
    }
  }

  private prepareEdits(now: number): Partial<Record<Section, Edit>> | undefined {
    const draft = this.state.draft;
    if (!draft || draft.personId !== this.state.person?.personId) return;
    const ready: Partial<Record<Section, Edit>> = {};
    const errors: Record<string, string> = {};
    let conflict = false;
    for (const [name, edit] of Object.entries(draft.edits)) {
      const section = name as Section;
      const base = this.record(section);
      if (!base || base.personId !== draft.personId) return;
      const values: Record<string, string> = {};
      const before: Edit['before'] = {};
      for (const [key, raw] of Object.entries(edit.values)) {
        const value = raw.trim();
        if (base.fields[key] === value) continue;
        if (base.fields[key] !== edit.before[key]) conflict = true;
        before[key] = edit.before[key];
        values[key] = value;
      }
      Object.assign(errors, validateChanges(values, this.editable(section), now));
      if (Object.keys(values).length) ready[section] = { before, values };
    }
    if (Object.keys(errors).length || conflict) {
      this.update({ errors, writeIssue: conflict
        ? 'Dữ liệu trên máy chủ đã đổi. Xem lại chi tiết trước khi sửa lại.'
        : 'Kiểm tra ngày sinh và số liên hệ.' });
      return;
    }
    return ready;
  }

  private async saveDraft(run: Run, signal: AbortSignal) {
    const start = this.time(run, signal);
    if (start === undefined || !this.prepareEdits(start)) return;
    if (!(await this.reload(run, signal, true))) {
      if (this.time(run, signal) !== undefined) this.update({ writeIssue: 'Chưa kiểm tra được hồ sơ hiện tại.' });
      return;
    }
    const now = this.time(run, signal);
    if (now === undefined) return;
    const edits = this.prepareEdits(now);
    if (!edits) return;
    for (const section of ['person', run.extension] as const) {
      const edit = edits[section];
      const draftEdit = this.state.draft?.edits[section];
      if (!edit) {
        if (draftEdit) this.confirmWrite(section);
        continue;
      }
      if (!this.state.online) {
        this.update({ writes: { ...this.state.writes, [section]: { kind: 'failed', message: 'Chưa gửi. Cần kết nối mạng.' } } });
        break;
      }
      const currentTime = this.time(run, signal);
      if (currentTime === undefined) return;
      if (Object.keys(validateChanges(edit.values, this.editable(section), currentTime)).length) {
        this.update({ writeIssue: 'Quyền sửa hồ sơ đã thay đổi.' });
        break;
      }
      if (!(await this.writeSection(run, section, edit, signal))) break;
      // The previous PUT and its cache commit can outlive the session.
      if (this.time(run, signal) === undefined) return;
    }
    if (this.time(run, signal) !== undefined) await this.tryPersist(run);
  }

  private async writeSection(run: Run, section: Section, edit: Edit, signal: AbortSignal): Promise<boolean> {
    const now = this.time(run, signal);
    const personId = this.state.person?.personId;
    if (now === undefined || !personId) return false;
    const pending: PendingWrite = { section, personId, at: Math.floor(now), edit };
    this.update({ pending });
    if (!(await this.tryPersist(run))) {
      if (this.time(run, signal) !== undefined) this.update({ pending: undefined,
        writeIssue: 'Chưa gửi. Không thể lưu dấu đối soát trên thiết bị.' });
      return false;
    }
    if (this.time(run, signal) === undefined) return false;
    try {
      if (!this.state.online) throw new ProfileError('offline');
      const result = await this.repository.put(run.access, section, personId, edit.values, signal);
      const checkedAt = this.time(run, signal);
      if (checkedAt === undefined) return false;
      if (!Object.entries(edit.values).every(([key, value]) => result.fields[key] === value)) {
        throw new ProfileError('data');
      }
      const confirmed = { ...result, fetchedAt: Math.floor(checkedAt) };
      this.update(section === 'person' ? { person: confirmed } : { details: confirmed });
      this.confirmWrite(section);
      return this.tryPersist(run);
    } catch (error) {
      if (this.time(run, signal) === undefined) return false;
      const issue = asError(error);
      if (issue.status === 401) {
        run.access.invalidate('expired');
        return false;
      }
      const rejected = issue.kind === 'offline' || issue.kind === 'scope' ||
        (issue.status !== undefined && [400, 403, 404, 409, 422].includes(issue.status));
      const phone = section === 'person' ? 'phone_number' : 'emergency_contact_phone';
      const errors = issue.code === '2004' && Object.hasOwn(edit.values, phone)
        ? { ...this.state.errors, [phone]: 'Kiểm tra số điện thoại.' } : this.state.errors;
      this.update({
        errors,
        pending: rejected ? undefined : pending,
        writes: { ...this.state.writes, [section]: rejected
          ? { kind: 'failed', message: profileMessage(issue) } : { kind: 'unknown' } },
      });
      if (issue.status === 403 || issue.status === 404) await this.removeSection(run, section);
      else await this.tryPersist(run);
      return false;
    }
  }

  private hisTarget() {
    const run = this.run;
    const { person, details, online } = this.state;
    if (!run || !online || !person || details?.personId !== person.personId) return;
    if (this.source === 'mock') return this.mock && mockHisTarget(run.access.owner);
    if (run.extension === 'patient') return details.personId;
  }

  canOpenHis() {
    return Boolean(this.hisTarget());
  }

  async openHis() {
    const run = this.run;
    const target = this.hisTarget();
    if (!run || !target || this.time(run) === undefined || run.hisRequest) return;
    const request = new AbortController();
    run.hisRequest = request;
    this.update({ hisPending: true, his: undefined, hisIssue: undefined });
    try {
      const his = await (this.source === 'mock' && this.mock
        ? this.mock.his(run.access, target, request.signal)
        : this.repository.getStoredHis(run.access, target, request.signal));
      const now = this.time(run, request.signal);
      if (now !== undefined && this.hisTarget() === target) this.update({ his: { ...his, fetchedAt: Math.floor(now) } });
    } catch (error) {
      if (this.time(run, request.signal) !== undefined) {
        const issue = asError(error);
        if (issue.status === 401) run.access.invalidate('expired');
        else this.update({ hisIssue: issue });
      }
    } finally {
      if (run.hisRequest === request) {
        run.hisRequest = undefined;
        if (this.run === run) this.update({ hisPending: false });
      }
    }
  }

  closeHis() {
    const run = this.run;
    if (run?.hisRequest) {
      run.hisRequest.abort();
      run.hisRequest = undefined;
    }
    if (this.state.his || this.state.hisPending || this.state.hisIssue) {
      this.update({ his: undefined, hisPending: false, hisIssue: undefined });
    }
  }
}
