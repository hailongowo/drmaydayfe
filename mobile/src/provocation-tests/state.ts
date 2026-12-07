import type { ProfileAccess } from '../profile/contracts.ts';
import type { ChronicDiagnosis } from '../diagnoses/contracts.ts';
import {
  canReadCatalog, catalogFreshness, catalogRetention, formFrom, ProvocationError, resultFreshness,
  resultRetention, sameTarget, sessionFromForm, typeFromForm,
} from './contracts.ts';
import type { Form, Issue, Mutation, Scope, SessionDto, Target, TypeDto, VerifyExam } from './contracts.ts';
import { emptyCache, prune, recent } from './cache.ts';
import type { CacheData, ExamEntry, Pending, ProvocationCache } from './cache.ts';
import { issueOf, ProvocationRepository } from './repository.ts';

type DiagnosisReader = (access: ProfileAccess, target: Target, signal: AbortSignal) => Promise<ChronicDiagnosis | undefined>;
type View = {
  online: boolean;
  target?: Target;
  verified: boolean;
  loading: boolean;
  writing: boolean;
  issue?: Issue;
  catalogIssue?: Issue;
  diagnosisIssue?: Issue;
  diagnosis?: ChronicDiagnosis;
  catalog?: TypeDto[];
  catalogAt?: number;
  result?: SessionDto | null;
  resultAt?: number;
  form?: Form;
  draftAt?: number;
  uncertain: boolean;
};
type Active = { access: ProfileAccess; scope: Scope; namespace: string; key: string; ready: Promise<void>; cacheReadFailed?: boolean };
type Work = { active: Active; signal: AbortSignal; current(): boolean };
const initial = (online: boolean): View => ({ online, verified: false, loading: false, writing: false, uncertain: false });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const availabilityError = (issue: Issue) => issue === 'forbidden' || issue === 'missing';

export class ProvocationFeature {
  private view: View = initial(true);
  private listeners = new Set<() => void>();
  private data = emptyCache();
  private active?: Active;
  private controller?: AbortController;
  private opened = false;
  private lastLoadAt?: number;
  private readonly repo: ProvocationRepository;
  private readonly cache: ProvocationCache;
  private readonly verify: VerifyExam;
  private readonly runtime: string;
  private readonly environment: string;
  readonly source: 'mock' | 'remote';
  private readonly readDiagnosis?: DiagnosisReader;

  constructor(
    repo: ProvocationRepository,
    cache: ProvocationCache,
    verify: VerifyExam,
    runtime: string,
    readDiagnosis?: DiagnosisReader,
    source: 'mock' | 'remote' = 'mock',
    environment = 'qa',
  ) {
    this.repo = repo;
    this.cache = cache;
    this.verify = verify;
    this.runtime = runtime;
    this.source = source;
    this.environment = environment;
    this.readDiagnosis = readDiagnosis;
  }

  getSnapshot = () => this.view;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };

  private update(patch: Partial<View>) {
    this.view = { ...this.view, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  private reset(online = this.view.online) {
    this.controller?.abort();
    this.controller = undefined;
    this.lastLoadAt = undefined;
    this.view = initial(online);
    this.update({});
  }

  activate(access: ProfileAccess, key: string, online: boolean) {
    this.stop();
    if (!canReadCatalog(access.owner.role)) return;
    const { accountId, role } = access.owner;
    const namespace = JSON.stringify(['provocation-tests', 1, this.environment, this.source, accountId, role]);
    const now = access.now();
    if (now === undefined) return;
    const active: Active = { access, key, scope: { accountId, role, authorize: access.authorize }, namespace, ready: Promise.resolve() };
    this.active = active;
    this.update({ online });
    active.ready = this.cache.load(key, namespace, now).then((data) => {
      if (this.active === active) this.data = data;
    }).catch(() => {
      active.cacheReadFailed = true;
    });
  }

  stop() {
    this.active = undefined;
    this.data = emptyCache();
    this.leave();
  }

  leave() {
    this.opened = false;
    this.reset();
  }

  async open(target?: Target) {
    const active = this.active;
    if (!active || (active.scope.role === 'admin' ? Boolean(target) : !target)) return;
    this.reset();
    this.opened = true;
    this.update({ target });
    await this.refresh();
  }

  setOnline(online: boolean) {
    if (this.view.online === online) return;
    this.update({ online });
    if (this.opened && !this.view.writing) void this.refresh();
  }

  tick() {
    const now = this.active?.access.now();
    if (now === undefined || !this.opened) return;
    if (!this.view.writing && !this.view.loading &&
        ((this.view.target && this.view.verified && !this.entry(this.view.target, now)) ||
         (this.view.resultAt !== undefined && !recent(this.view.resultAt, now, resultRetention)) ||
         (this.view.catalogAt !== undefined && !recent(this.view.catalogAt, now, catalogRetention)))) {
      this.data = prune(this.data, now);
      const changes = this.view.target && !this.entry(this.view.target, now)
        ? { verified: false, diagnosis: undefined, result: undefined, resultAt: undefined, form: undefined, draftAt: undefined }
        : { result: undefined, resultAt: undefined };
      if (this.view.online) void this.refresh();
      else {
        this.update(changes);
        this.publish(this.view.target);
      }
    } else if (this.view.online && !this.view.writing && !this.view.loading && this.lastLoadAt !== undefined &&
        !recent(this.lastLoadAt, now, this.view.target ? resultFreshness : catalogFreshness)) {
      void this.refresh(false);
    }
  }

  private work(active: Active): Work {
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    return {
      active, signal: controller.signal,
      current: () => this.active === active && this.controller === controller && active.access.now() !== undefined,
    };
  }

  private entry(target: Target, now: number): ExamEntry | undefined {
    const entry = this.data.exams[target.examId];
    return entry && sameTarget(entry.target, target) && recent(entry.verifiedAt, now, resultRetention) ? entry : undefined;
  }

  private persist(active: Active) {
    const now = active.access.now();
    if (now === undefined || this.active !== active) return Promise.reject(new ProvocationError('expired'));
    return this.cache.save(active.key, active.namespace, this.data);
  }

  private publish(target?: Target) {
    const now = this.active?.access.now();
    if (now === undefined) return;
    const entry = target && this.view.verified ? this.entry(target, now) : undefined;
    const catalog = this.data.catalog;
    this.update({
      catalog: catalog?.value, catalogAt: catalog?.at,
      result: entry?.result?.value, resultAt: entry?.result?.at,
      form: entry ? (entry.draft?.value ?? (entry.result ? formFrom(entry.result.value ?? undefined) : undefined)) : undefined,
      draftAt: entry?.draft?.at,
      uncertain: Boolean(target ? entry?.pending : this.data.catalogPending),
    });
  }

  private async deny(work: Work, target: Target | undefined, issue: Issue) {
    if (target) {
      const entry = this.data.exams[target.examId];
      if (entry && sameTarget(entry.target, target)) delete this.data.exams[target.examId];
    } else delete this.data.catalog;
    this.update(target ? {
      verified: false, result: undefined, resultAt: undefined, form: undefined, draftAt: undefined,
      diagnosis: undefined, uncertain: false,
    } : { catalog: undefined, catalogAt: undefined });
    this.update({ issue });
    await this.persist(work.active).catch(() => {
      if (work.current()) this.update({ issue: 'storage' });
    });
  }

  async refresh(force = true) {
    const active = this.active;
    if (!active || !this.opened || this.view.writing) return;
    const work = this.work(active);
    const { target } = this.view;
    this.update({ loading: true, issue: undefined, catalogIssue: undefined, diagnosisIssue: undefined,
      ...(target && { verified: false, diagnosis: undefined }) });
    await active.ready;
    if (!work.current()) return;
    try {
      const now = active.access.now()!;
      this.lastLoadAt = now;
      this.data = prune(this.data, now);
      if (!this.view.online) {
        this.update({ verified: Boolean(target && this.entry(target, now)),
          ...(active.cacheReadFailed && { issue: 'storage' }) });
        this.publish(target);
        return;
      }
      if (target) {
        await this.verify(active.scope, target, work.signal);
        if (!work.current()) return;
        this.data.exams[target.examId] = { ...this.entry(target, now), target, verifiedAt: active.access.now()! };
        this.update({ verified: true });
        this.publish(target);
      } else this.publish();
      const catalogTask = this.loadCatalog(work, force);
      const tasks = target ? [catalogTask, this.loadExam(work, target, force), this.loadDiagnosis(work, target)] : [catalogTask];
      await Promise.all(tasks);
      if (!work.current()) return;
      this.publish(target);
      await this.persist(active);
    } catch (error) {
      if (!work.current()) return;
      const issue = issueOf(error);
      if (issue === 'expired') active.access.invalidate('expired');
      else if (availabilityError(issue)) await this.deny(work, target, issue);
      else {
        if (!this.view.online && target) this.update({ verified: Boolean(this.entry(target, active.access.now()!)) });
        this.publish(target);
        this.update({ issue });
      }
    } finally {
      if (work.current()) this.update({ loading: false });
    }
  }

  private async loadCatalog(work: Work, force: boolean) {
    const { active, signal } = work;
    if (!force && this.data.catalog && recent(this.data.catalog.at, active.access.now()!, catalogFreshness)) return;
    try {
      const types = await this.repo.listTypes(active.scope, signal);
      if (work.current()) this.data.catalog = { at: active.access.now()!, value: types };
    } catch (error) {
      if (!work.current()) return;
      const issue = issueOf(error);
      if (issue === 'expired') active.access.invalidate('expired');
      if (availabilityError(issue)) delete this.data.catalog;
      this.update({ catalogIssue: issue });
    }
  }

  private async loadExam(work: Work, target: Target, force: boolean) {
    const { active, signal } = work;
    const entry = this.data.exams[target.examId];
    if (!force && entry.result && recent(entry.result.at, active.access.now()!, resultFreshness)) return;
    const listed = await this.repo.listSessions(active.scope, target, signal);
    const result = listed[0] ? await this.repo.getSession(active.scope, target, String(listed[0].ma_phien_nghiem_phap), signal) : null;
    if (work.current()) entry.result = { at: active.access.now()!, value: result };
  }

  private async loadDiagnosis(work: Work, target: Target) {
    if (!this.readDiagnosis) return;
    try {
      const value = await this.readDiagnosis(work.active.access, target, work.signal);
      if (work.current()) this.update({ diagnosis: value });
    } catch (error) {
      if (!work.current()) return;
      const issue = issueOf(error);
      if (issue === 'expired') work.active.access.invalidate('expired');
      else this.update({ diagnosisIssue: issue });
    }
  }

  edit(form: Form) {
    const { target, verified, writing, uncertain } = this.view;
    const active = this.active;
    const now = active?.access.now();
    if (!target || !verified || writing || uncertain || !active || now === undefined) return;
    const entry = this.entry(target, now);
    if (!entry) return;
    entry.draft = { at: now, value: form };
    this.update({ form, draftAt: now });
    void this.persist(active).catch(() => {
      if (this.active === active && this.view.target === target) this.update({ issue: 'storage' });
    });
  }

  async saveSession() {
    const { form, target, result } = this.view;
    if (!form || !target) return false;
    let body;
    try {
      body = sessionFromForm(form, target.examId);
      if (body.results.some((row) => !this.view.catalog?.some((type) => type.ma_nghiem_phap === row.loai_nghiem_phap))) {
        throw new ProvocationError('validation');
      }
    } catch {
      this.update({ issue: 'validation' });
      return false;
    }
    return this.write(result ? {
      kind: 'updateSession', target, id: String(result.ma_phien_nghiem_phap), body,
      ...(this.source === 'remote' ? { previousResultIds: result.results.flatMap(row => row.resultId ?? []) } : {}),
    }
      : { kind: 'createSession', target, body });
  }

  deleteSession() {
    const { target, result } = this.view;
    return target && result
      ? this.write({ kind: 'deleteSession', target, id: String(result.ma_phien_nghiem_phap) })
      : Promise.resolve(false);
  }

  async readType(id: string) {
    const active = this.active;
    if (!active || !this.opened || this.view.target || !this.view.online || this.view.writing || this.view.loading) return;
    const work = this.work(active);
    this.update({ loading: true, catalogIssue: undefined });
    try {
      const value = await this.repo.getType(active.scope, id, work.signal);
      if (work.current()) return value;
    } catch (error) {
      if (!work.current()) return;
      const issue = issueOf(error);
      if (issue === 'expired') active.access.invalidate('expired');
      else {
        if (availabilityError(issue)) await this.deny(work, undefined, issue);
        this.update({ catalogIssue: issue });
      }
    } finally {
      if (work.current()) this.update({ loading: false });
    }
  }

  saveType(id: string | undefined, name: string, method: string, duration: string) {
    let body;
    try { body = typeFromForm(name, method, duration); }
    catch { this.update({ catalogIssue: 'validation' }); return Promise.resolve(false); }
    return this.write(id ? { kind: 'updateType', id, body } : { kind: 'createType', body });
  }

  deleteType(id: string) { return this.write({ kind: 'deleteType', id }); }

  private async write(operation: Mutation): Promise<boolean> {
    const active = this.active;
    const { online, verified, target, loading, writing, uncertain } = this.view;
    const clinical = 'target' in operation;
    const now = active?.access.now();
    if (!active || !this.opened || !online || loading || writing || uncertain || now === undefined ||
        (clinical ? (!verified || !target || !sameTarget(operation.target, target)) : active.scope.role !== 'admin')) return false;
    const entry = target && clinical ? this.entry(target, now) : undefined;
    if (clinical ? !entry?.result : !this.data.catalog) return false;
    const before = entry?.result?.value ?? (clinical ? null : this.data.catalog!.value);
    const current = operation.kind === 'updateType'
      ? this.data.catalog?.value.find((type) => String(type.ma_nghiem_phap) === operation.id)
      : entry?.result?.value;
    if (current && (operation.kind === 'updateSession' || operation.kind === 'updateType') && this.matches(current, operation)) {
      if (entry) delete entry.draft;
      this.publish(target);
      await this.persist(active).catch(() => {
        if (this.active === active && this.view.target === target) this.update({ issue: 'storage' });
      });
      return this.active === active && this.view.target === target;
    }
    const work = this.work(active);
    this.update({ writing: true, issue: undefined, catalogIssue: undefined });
    const pending: Pending = { at: now, value: { operation, before, runtime: this.runtime } };
    let dispatched = false;
    try {
      this.setPending(entry, pending);
      this.publish(target);
      await this.persist(active);
      if (!work.current()) return false;
      if (!this.view.online) throw new ProvocationError('offline');
      dispatched = true;
      const saved = await this.repo.mutate(active.scope, operation, work.signal);
      if (!work.current()) return false;
      if (!this.view.online) throw new ProvocationError('offline-after');
      if (saved && 'body' in operation && !this.matches(saved, operation)) throw new ProvocationError('data');
      this.apply(operation, saved, entry, active.access.now()!);
      this.publish(target);
      await this.persist(active).catch(() => {
        if (work.current()) this.update({ issue: 'storage' });
      });
      return work.current();
    } catch (error) {
      if (!work.current()) return false;
      const issue = dispatched ? issueOf(error) : (error instanceof ProvocationError ? error.issue : 'storage');
      if (issue === 'expired') active.access.invalidate('expired');
      else if (availabilityError(issue)) await this.deny(work, target, issue);
      else {
        if (!dispatched || issue === 'offline' || issue === 'validation' || issue === 'conflict') this.setPending(entry);
        this.publish(target);
        this.update(clinical ? { issue } : { catalogIssue: issue });
        await this.persist(active).catch(() => undefined);
      }
      return false;
    } finally {
      if (work.current()) this.update({ writing: false });
    }
  }

  private setPending(entry: ExamEntry | undefined, pending?: Pending) {
    if (entry) entry.pending = pending;
    else this.data.catalogPending = pending;
  }

  private matches(saved: SessionDto | TypeDto, operation: Extract<Mutation, { body: unknown }>) {
    if ('ma_phien_nghiem_phap' in saved) {
      const { ma_phien_nghiem_phap: _id, ...body } = saved;
      if (this.source === 'remote' && 'results' in operation.body) {
        const normalize = (value: typeof body) => ({
          ...value,
          results: value.results.map(({ resultId: _resultId, ...row }) => JSON.stringify(row)).sort(),
        });
        return same(normalize(body), normalize(operation.body));
      }
      return same(body, operation.body);
    }
    const { ma_nghiem_phap: _id, ...body } = saved;
    return same(body, operation.body);
  }

  private apply(operation: Mutation, saved: SessionDto | TypeDto | undefined, entry: ExamEntry | undefined, now: number) {
    this.setPending(entry);
    if (entry) {
      delete entry.draft;
      entry.result = { at: now, value: saved && 'ma_phien_nghiem_phap' in saved ? saved : null };
      return;
    }
    const id = 'id' in operation ? Number(operation.id) : undefined;
    const types = (this.data.catalog?.value ?? []).filter((type) =>
      type.ma_nghiem_phap !== id && (!saved || !('ma_nghiem_phap' in saved) || saved.ma_nghiem_phap !== type.ma_nghiem_phap));
    if (saved && 'ma_nghiem_phap' in saved) types.push(saved);
    this.data.catalog = { at: now, value: types.sort((a, b) => a.ma_nghiem_phap - b.ma_nghiem_phap) };
  }

  async reconcile(): Promise<boolean> {
    const active = this.active;
    const { target, online, loading, writing } = this.view;
    const now = active?.access.now();
    if (!active || now === undefined || !online || loading || writing) return false;
    const entry = target ? this.entry(target, now) : undefined;
    const pending = target ? entry?.pending : this.data.catalogPending;
    if (!pending) return false;
    const { operation, before, runtime } = pending.value;
    const work = this.work(active);
    this.update({ writing: true, issue: undefined, catalogIssue: undefined });
    try {
      const found = await this.readBack(work, operation);
      if (!work.current()) return false;
      const { value, comparable } = found;
      const beforeValue = Array.isArray(before) ? before.find((type) =>
        'id' in operation ? String(type.ma_nghiem_phap) === operation.id
          : 'body' in operation && 'ten_nghiem_phap' in operation.body && type.ten_nghiem_phap === operation.body.ten_nghiem_phap,
      ) : before ?? undefined;
      const wasChanged = !same(value, beforeValue);
      const sameRuntime = runtime === this.runtime;
      const applied = sameRuntime && comparable && wasChanged && ('body' in operation
        ? Boolean(value && this.matches(value, operation) && (operation.kind !== 'createType' || !beforeValue))
        : !value && Boolean(beforeValue));
      const reconciledPartial = this.source === 'remote' && Boolean(entry && value) && wasChanged && !applied;
      if (applied || reconciledPartial) this.apply(operation, value, entry, active.access.now()!);
      else if (sameRuntime && comparable && !wasChanged &&
          (operation.kind !== 'createType' || !beforeValue)) this.setPending(entry);
      this.publish(target);
      if (reconciledPartial) this.update({ issue: 'conflict' });
      await this.persist(active);
      return work.current() && !this.view.uncertain;
    } catch (error) {
      if (!work.current()) return false;
      const issue = issueOf(error);
      if (issue === 'expired') active.access.invalidate('expired');
      else if (availabilityError(issue)) await this.deny(work, target, issue);
      else this.update(target ? { issue } : { catalogIssue: issue });
      return false;
    } finally {
      if (work.current()) this.update({ writing: false });
    }
  }

  private async readBack(work: Work, operation: Mutation) {
    const { active, signal } = work;
    if ('target' in operation) {
      if (operation.kind === 'updateSession') {
        return { value: await this.repo.getSession(active.scope, operation.target, operation.id, signal), comparable: true };
      }
      const [value] = await this.repo.listSessions(active.scope, operation.target, signal);
      return operation.kind === 'deleteSession'
        ? { value: value && String(value.ma_phien_nghiem_phap) === operation.id ? value : undefined, comparable: true }
        : { value, comparable: true };
    }
    if (operation.kind === 'updateType') {
      return { value: await this.repo.getType(active.scope, operation.id, signal), comparable: true };
    }
    const types = await this.repo.listTypes(active.scope, signal);
    return { comparable: true, value: types.find((type) => operation.kind === 'deleteType'
      ? String(type.ma_nghiem_phap) === operation.id : type.ten_nghiem_phap === operation.body.ten_nghiem_phap) };
  }
}
