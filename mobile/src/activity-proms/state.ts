import type { ProfileAccess } from '../profile/contracts.ts';
import { freshness } from '../daily-scores/contracts.ts';
import type { Cycle } from '../daily-scores/contracts.ts';
import { recent } from '../provocation-tests/cache.ts';
import { ActivityError, canRead, canWrite, validId, validPatch } from './contracts.ts';
import type { Issue, Kind, Patch, Proof, Result, Target } from './contracts.ts';
import { kinds, prune, targetKey } from './cache.ts';
import type { ActivityCache, CacheData, Draft, Entry, Pending } from './cache.ts';
import { issueOf, matches, sameProof } from './repository.ts';
import type { ActivityRepository } from './repository.ts';
import { summarize } from './summary.ts';

type Snapshot = {
  online: boolean;
  role: string;
  target?: Target;
  entry?: Entry;
  loading: boolean;
  busy?: Kind;
  issue?: Issue;
  issues: Partial<Record<Kind, Issue>>;
  referenceIssue?: Issue;
  history: { examId: string; date: string }[];
  cycles: Cycle[];
  cycleId?: string;
  reference?: ReturnType<typeof summarize>;
};
type Active = {
  access: ProfileAccess; key: string; scope: string; data: CacheData;
  ready: Promise<void>;
};
const initial = (role = '', online = true): Snapshot => ({
  online, role, loading: false, issues: {}, history: [], cycles: [],
});
const entryFor = (proof: Proof, verifiedAt: number): Entry => ({ proof, verifiedAt, results: {}, drafts: {}, pending: {} });

function patchOf(draft: Draft): Patch {
  const patch: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(draft)) {
    if (key === 'ghi_chu' || key === 'du_du_lieu_7_ngay') patch[key] = value;
    else if (typeof value === 'string' && value.trim()) patch[key] = /^\d+(?:[.,]\d+)?$/.test(value.trim())
      ? Number(value.trim().replace(',', '.')) : NaN;
  }
  return patch as Patch;
}

export class ActivityFeature {
  private state = initial();
  private active?: Active;
  private request?: AbortController;
  private referenceRequest?: AbortController;
  private readonly listeners = new Set<() => void>();
  private readonly repo: ActivityRepository;
  private readonly cache: ActivityCache;
  private readonly runtime: string;
  private readonly environment: string;
  private readonly source: 'mock' | 'remote';

  constructor(repo: ActivityRepository, cache: ActivityCache, runtime: string,
    source: 'mock' | 'remote' = 'mock', environment = 'qa',
  ) {
    this.repo = repo;
    this.cache = cache;
    this.runtime = runtime;
    this.source = source;
    this.environment = environment;
  }

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  activate(access: ProfileAccess, key: string, online: boolean) {
    this.stop();
    const now = access.now();
    if (now === undefined || !canRead(access.owner.role)) return;
    const scope = JSON.stringify(['activity-proms', 1, this.environment, this.source, access.owner.accountId, access.owner.role]);
    const active: Active = { access, key, scope, data: {}, ready: Promise.resolve() };
    this.active = active;
    active.ready = this.cache.load(key, scope, now).then((data) => { active.data = data; }).catch(() => undefined);
    this.replace(initial(access.owner.role, online));
  }

  stop() {
    this.cancel();
    this.active = undefined;
    this.replace(initial());
  }

  leave() {
    this.cancel();
    this.replace(initial(this.state.role, this.state.online));
  }

  setOnline(online: boolean) {
    this.update({ online });
    if (!online) {
      this.cancel();
      this.update({ loading: false, busy: undefined });
    }
    if (this.state.target) void this.refresh(online);
  }

  tick() {
    const now = this.active?.access.now();
    const target = this.state.target;
    if (now === undefined || !target || !this.active || this.state.loading || this.state.busy) return;
    this.active.data = prune(this.active.data, now);
    const entry = this.active.data[targetKey(target)];
    this.update({ entry, ...(!entry && { reference: undefined, history: [], cycles: [] }) });
  }

  async open(target: Target) {
    if (!this.active || !validId(target.recordId) || !validId(target.examId)) return;
    this.leave();
    this.update({ target });
    await this.refresh(true);
  }

  async refresh(force = false) {
    const active = this.active;
    const target = this.state.target;
    if (!active || !target || this.state.busy || (!force && this.state.loading)) return;
    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    const signal = controller.signal;
    const current = () => this.current(active, controller);
    const key = targetKey(target);
    this.update({ loading: this.state.online, issue: undefined, issues: {}, referenceIssue: undefined });
    try {
      await active.ready;
      const now = active.access.now();
      if (!current() || now === undefined) return;
      active.data = prune(active.data, now);
      let entry = active.data[key];
      if (!this.state.online) {
        this.update({ entry, issue: entry ? undefined : 'offline' });
        return;
      }

      // Validate current ownership before showing any disk data on an online entry.
      const proof = await this.repo.verify(active.access, target, signal);
      if (!current()) return;
      if (entry && !sameProof(entry.proof, proof)) {
        await this.purge(active, target);
        if (current()) this.update({ issue: 'forbidden' });
        return;
      }
      entry = active.data[key] = entry ? { ...entry, proof, verifiedAt: now } : entryFor(proof, now);
      this.update({ entry });
      for (const kind of kinds) {
        const timed = entry.results[kind];
        if (!entry.pending[kind] && !force && timed && recent(timed.at, now, freshness)) continue;
        try {
          const result = await this.repo.read(active.access, target, kind, signal, proof);
          if (!current()) return;
          const pending = entry.pending[kind]?.value;
          if (pending) this.reconcile(entry, kind, result, pending);
          if (timed?.value && (!result || Date.parse(result.at) < Date.parse(timed.value.at) ||
              (result.at === timed.value.at && JSON.stringify(result) !== JSON.stringify(timed.value)))) {
            throw new ActivityError('data');
          }
          entry.results[kind] = { at: active.access.now()!, value: result };
          this.publish(active, entry);
        } catch (error) {
          if (!current()) return;
          if (await this.handleAccessError(active, target, error)) return;
          if (!current()) return;
          this.update({ issues: { ...this.state.issues, [kind]: issueOf(error).issue } });
        }
      }
      const [history, cycles] = await Promise.all([
        this.repo.history(active.access, proof, signal), this.repo.cycles(active.access, proof, signal),
      ]);
      if (!current()) return;
      const latest = await this.repo.verify(active.access, target, signal);
      if (!current()) return;
      if (!sameProof(proof, latest)) {
        await this.purge(active, target);
        if (current()) this.update({ issue: 'forbidden' });
        return;
      }
      const cycleId = cycles.find((cycle) => cycle.id === this.state.cycleId)?.id ?? cycles[0]?.id;
      this.update({ history, cycles });
      if (cycleId) await this.selectCycle(cycleId);
    } catch (error) {
      if (!current()) return;
      if (!await this.handleAccessError(active, target, error) && current()) this.update({ issue: issueOf(error).issue });
    } finally {
      if (current()) this.update({ loading: false });
    }
  }

  async selectCycle(cycleId: string) {
    const active = this.active;
    const entry = this.state.entry;
    if (!active || !entry || !this.state.online || !this.state.cycles.some((cycle) => cycle.id === cycleId)) return;
    this.referenceRequest?.abort();
    const controller = new AbortController();
    this.referenceRequest = controller;
    const current = () => this.active === active && this.referenceRequest === controller &&
      !controller.signal.aborted && active.access.now() !== undefined;
    this.update({ cycleId, reference: undefined, referenceIssue: undefined });
    try {
      const detail = await this.repo.detail(active.access, entry.proof, cycleId, controller.signal);
      const proof = await this.repo.verify(active.access, entry.proof, controller.signal);
      if (!current()) return;
      if (!sameProof(proof, entry.proof)) {
        await this.purge(active, entry.proof);
        if (current()) this.update({ issue: 'forbidden' });
        return;
      }
      this.update({ reference: summarize(detail, entry.proof.recordId) });
    } catch (error) {
      if (current() && !await this.handleAccessError(active, entry.proof, error) && current())
        this.update({ referenceIssue: issueOf(error).issue });
    }
  }

  edit(kind: Kind, patch: Draft) {
    const active = this.active;
    const entry = this.state.entry;
    const now = active?.access.now();
    if (!active || !entry || now === undefined || !canWrite(this.state.role) || this.state.busy || entry.pending[kind]) return;
    entry.drafts[kind] = { at: now, value: { ...entry.drafts[kind]?.value, ...patch } };
    this.update({ issues: { ...this.state.issues, [kind]: undefined } });
    this.publish(active, entry);
  }

  async submit(kind: Kind) {
    const active = this.active;
    const entry = this.state.entry;
    const now = active?.access.now();
    if (!active || !entry || now === undefined || !canWrite(this.state.role) ||
        !this.state.online || this.state.loading || this.state.busy || entry.pending[kind]) return;

    const patch = patchOf(entry.drafts[kind]?.value ?? {});
    if (!Object.keys(patch).length || !validPatch(kind, patch)) {
      this.update({ issues: { ...this.state.issues, [kind]: 'validation' } });
      return;
    }
    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    const current = () => this.current(active, controller);
    const target = entry.proof;
    this.update({ busy: kind, issues: { ...this.state.issues, [kind]: undefined } });
    if (!entry.results[kind]) {
      this.update({ busy: undefined, issues: { ...this.state.issues, [kind]: 'data' } });
      return;
    }
    entry.pending[kind] = { at: now, value: { patch, before: entry.results[kind].value, sentAt: now, runtime: this.runtime } };
    this.publish(active, entry);
    try {
      await this.cache.save(active.key, active.scope, active.data);
      if (!current()) return;
      const result = await this.repo.write(active.access, target, kind, patch, controller.signal, target);
      if (!current()) return;
      entry.results[kind] = { at: active.access.now()!, value: result };
      delete entry.pending[kind];
      delete entry.drafts[kind];
      this.publish(active, entry);
    } catch (error) {
      if (!current() || await this.handleAccessError(active, target, error) || !current()) return;
      const issue = issueOf(error);
      if (issue.issue === 'validation' || issue.code === 'before') delete entry.pending[kind];
      this.update({ issues: { ...this.state.issues, [kind]: issue.issue } });
      this.publish(active, entry);
    } finally {
      if (current()) this.update({ busy: undefined });
    }
  }

  private reconcile(entry: Entry, kind: Kind, result: Result | null, pending: Pending) {
    const version = result && Date.parse(result.at);
    const before = pending.before && Date.parse(pending.before.at);
    if (result && version !== null && version >= pending.sentAt && (before === null || version > before) &&
        matches(kind, result, pending.patch, entry.proof.personId)) {
      delete entry.pending[kind];
      delete entry.drafts[kind];
      return;
    }
    // A mock process reset can erase a completed write. Only its original instance can prove no write.
    if (pending.runtime === this.runtime && JSON.stringify(pending.before) === JSON.stringify(result)) {
      delete entry.pending[kind];
    }
  }

  private async handleAccessError(active: Active, target: Target, error: unknown) {
    const issue = issueOf(error);
    if (issue.issue === 'expired') {
      active.access.invalidate('expired');
      return true;
    }
    if (issue.issue === 'forbidden' || (issue.issue === 'missing' && issue.code === '5008')) {
      this.update({ issue: issue.issue });
      await this.purge(active, target, issue.issue === 'forbidden');
      return true;
    }
    return false;
  }

  private async purge(active: Active, target: Target, wholeRecord = true) {
    for (const [key, entry] of Object.entries(active.data)) {
      if (key === targetKey(target) || (wholeRecord && entry?.proof.recordId === target.recordId)) delete active.data[key];
    }
    this.referenceRequest?.abort();
    this.update({ entry: undefined, history: [], cycles: [], cycleId: undefined, reference: undefined });
    await this.cache.save(active.key, active.scope, active.data).catch(() => undefined);
  }

  private publish(active: Active, entry: Entry) {
    this.update({ entry: { ...entry } });
    void this.cache.save(active.key, active.scope, active.data).catch(() => undefined);
  }

  private current(active: Active, controller: AbortController) {
    return this.active === active && this.request === controller && !controller.signal.aborted && active.access.now() !== undefined;
  }

  private cancel() {
    this.request?.abort();
    this.referenceRequest?.abort();
    this.request = this.referenceRequest = undefined;
  }

  private update(changes: Partial<Snapshot>) { this.replace({ ...this.state, ...changes }); }
  private replace(state: Snapshot) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
