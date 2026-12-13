import type { ProfileAccess } from '../profile/contracts.ts';
import { draftKey, empty, prune, recent } from './cache.ts';
import type { Confirmed, DailyScoresCache, Journal, Mutation, Pending } from './cache.ts';
import { canOpen, DailyError, dayNumber, draftIssue, freshness, localDate, validationMessage } from './contracts.ts';
import type { Draft, Issue, Status } from './contracts.ts';
import { issueOf } from './repository.ts';
import type { DailyScoresRepository } from './repository.ts';

type View = {
  online: boolean; today?: string; confirmed?: Confirmed; cached: boolean;
  loading: boolean; writing: boolean; issue?: Issue; code?: string;
  drafts: Draft[]; draft?: Draft; uncertain: boolean; message?: string;
};
type Active = { access: ProfileAccess; key: string; scope: string; ready: Promise<void> };
type Route = { recordId?: string; key: string; cycleId?: string; selectedDraft?: string; controller?: AbortController };
type Work = { active: Active; route: Route; now: number; signal: AbortSignal; current(): boolean };
const initial = (online: boolean): View =>
  ({ online, cached: false, loading: false, writing: false, drafts: [], uncertain: false });

export class DailyScoresFeature {
  private view = initial(true);
  private listeners = new Set<() => void>();
  private journal: Journal = empty();
  private active?: Active;
  private route?: Route;
  private readonly repo: DailyScoresRepository;
  private readonly cache: DailyScoresCache;
  private readonly runtime: string;
  private readonly environment: string;
  readonly source: 'mock' | 'remote';

  constructor(repo: DailyScoresRepository, cache: DailyScoresCache, runtime: string,
    source: 'mock' | 'remote' = 'mock', environment = 'qa',
  ) {
    this.repo = repo;
    this.cache = cache;
    this.runtime = runtime;
    this.source = source;
    this.environment = environment;
  }

  getSnapshot = () => this.view;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private update(delta: Partial<View>) {
    this.view = { ...this.view, ...delta };
    for (const listener of this.listeners) listener();
  }

  activate(access: ProfileAccess, key: string, online: boolean) {
    this.stop();
    const now = access.now();
    if (!canOpen(access.owner.role) || now === undefined) return;
    const scope = JSON.stringify(['daily-scores', 1, this.environment, this.source, access.owner.accountId, access.owner.role]);
    const active: Active = { access, key, scope, ready: Promise.resolve() };
    this.active = active;
    this.update({ online });
    active.ready = this.cache.load(key, scope, now).then((journal) => {
      if (this.active === active) this.journal = journal;
    }).catch(() => {
      if (this.active === active) this.update({ issue: 'data' });
    });
  }

  stop() {
    this.active = undefined;
    this.journal = empty();
    this.leave();
  }
  leave() {
    this.route?.controller?.abort();
    this.route = undefined;
    this.view = initial(this.view.online);
    this.update({});
  }
  async open(recordId?: string) {
    this.leave();
    if (!this.active || (this.active.access.owner.role === 'bac_si' && !recordId)) return;
    this.route = { recordId, key: recordId ? 'record:' + recordId : 'self' };
    await this.refresh();
  }
  setOnline(online: boolean) {
    if (online === this.view.online) return;
    this.update({ online });
    if (this.route && !this.view.writing) void this.refresh();
  }
  private date(now: number) {
    // The Vietnam clinic calendar matches the daily-scores API.
    return this.source === 'remote' ? new Date(now + 7 * 60 * 60 * 1000).toISOString().slice(0, 10) : localDate(now);
  }

  tick() {
    const now = this.active?.access.now();
    if (now === undefined || !this.route) return;
    const changed = this.date(now) !== this.view.today;
    if (changed) this.update({ today: this.date(now) });
    const expired = this.view.confirmed && !recent(this.view.confirmed.at, now);
    if (expired) this.show(this.route, undefined, false);
    const staleDraft = Object.values(this.journal.drafts).some((draft) => !recent(draft.at, now));
    if (staleDraft) {
      this.journal = prune(this.journal, now);
      this.show(this.route, this.view.confirmed, this.view.cached);
    }
    if (!this.view.loading && !this.view.writing &&
      (changed || expired || (this.view.online && this.view.confirmed && !recent(this.view.confirmed.at, now, freshness)))) {
      void this.refresh();
    }
  }

  private work(): Work | undefined {
    const active = this.active;
    const route = this.route;
    const now = active?.access.now();
    if (!active || !route || now === undefined) return;
    route.controller?.abort();
    const controller = new AbortController();
    route.controller = controller;
    return { active, route, now, signal: controller.signal, current: () =>
      this.active === active && this.route === route && !controller.signal.aborted && active.access.now() !== undefined };
  }
  private save(active: Active) {
    return this.cache.save(active.key, active.scope, this.journal, () => this.active === active && active.access.now() !== undefined);
  }
  private async saveView(active: Active) {
    try { await this.save(active); }
    catch { if (this.active === active) this.update({ issue: 'data' }); }
  }

  private show(route: Route, confirmed: Confirmed | undefined, cached: boolean) {
    const drafts = !confirmed ? [] : Object.values(this.journal.drafts)
      .filter((draft) => draft.patientId === confirmed.patientId)
      .sort((left, right) => right.at - left.at);
    const selected = drafts.find((draft) => draftKey(draft) === route.selectedDraft) ??
      (route.selectedDraft === undefined ? drafts[0] : undefined);
    this.update({
      confirmed, cached: cached && Boolean(confirmed), drafts, draft: selected,
      uncertain: Boolean(confirmed && this.journal.pending?.patientId === confirmed.patientId),
    });
  }

  private async handle(error: unknown, work: Work) {
    if (!work.current()) return;
    const { issue, code } = issueOf(error);
    if (issue === 'expired') { work.active.access.invalidate('expired'); return; }
    if (issue === 'forbidden' || issue === 'missing') {
      delete this.journal.views[work.route.key];
      this.show(work.route, undefined, false);
      await this.saveView(work.active);
    }
    if (work.current()) this.update({ issue, code });
  }

  async refresh() {
    if (this.view.writing) return;
    const work = this.work();
    if (!work) return;
    await this.load(work);
  }
  private async load(work: Work) {
    const { active, route, signal, now } = work;
    this.update({ loading: this.view.online, today: this.date(now), issue: undefined, code: undefined });
    try {
      await active.ready;
      if (!work.current()) return;
      this.journal = prune(this.journal, now);
      const previous = this.journal.views[route.key];
      this.show(route, previous, true);
      if (!this.view.online) return;
      const resolved = await this.repo.target(active.access, route.recordId, signal);
      const { patientId } = resolved;
      if (!work.current()) return;
      if (previous && previous.patientId !== patientId) {
        delete this.journal.views[route.key];
        this.show(route, undefined, false);
        await this.saveView(active);
        if (!work.current()) return;
      }
      const doctor = active.access.owner.role === 'bac_si';
      const fence = doctor ? route.recordId : undefined;
      const [cycles, history, aas, eligibility] = await Promise.all([
        this.repo.cycles(active.access, patientId, signal, fence),
        this.repo.history(active.access, patientId, {}, signal, fence),
        this.source === 'mock' ? this.repo.aasFixture(active.access, patientId, signal, fence) : [],
        doctor ? undefined : this.repo.eligibility(active.access, signal),
      ]);
      if (!work.current()) return;
      if (eligibility && eligibility.recordId !== (resolved.activeRecordId ?? null)) throw new DailyError('data');
      const selected = route.cycleId ?? eligibility?.cycleId ?? cycles[0]?.id;
      const detail = selected === undefined ? undefined : await this.repo.detail(active.access, patientId, selected, signal, fence);
      if (!work.current()) return;
      if (detail) {
        const summary = cycles.find((cycle) => cycle.id === detail.id);
        if (!summary || detail.start !== summary.start || detail.status !== summary.status ||
            detail.validDays !== summary.validDays) throw new DailyError('data');
      }
      const confirmed = { patientId, cycles, history, aas, eligibility, detail, at: active.access.now()! };
      this.journal.views[route.key] = confirmed;
      this.show(route, confirmed, false);
      await this.saveView(active);
      const pending = this.journal.pending;
      if (work.current() && pending?.patientId === patientId) await this.reconcile(pending, work);
    } catch (error) {
      await this.handle(error, work);
    } finally {
      if (work.current()) this.update({ loading: false });
    }
  }

  async selectCycle(id: string) {
    if (!this.route || this.view.writing || !this.view.online || !this.view.confirmed?.cycles.some((cycle) => cycle.id === id)) return;
    this.route.cycleId = id;
    await this.refresh();
  }
  selectDraft(draft: Draft) {
    const route = this.route;
    if (!route || this.view.writing) return;
    route.selectedDraft = draftKey(draft);
    this.show(route, this.view.confirmed, this.view.cached);
  }
  async beginToday(edit = false) {
    const { confirmed, today } = this.view;
    const ready = confirmed?.eligibility;
    if (!ready?.eligible || ready.scored !== edit || !ready.cycleId || !ready.recordId || !today || !this.route ||
        this.view.writing || this.view.uncertain) return;
    const cycle = confirmed?.cycles.find((item) => item.id === ready.cycleId);
    if (!cycle || today < cycle.start || today > cycle.end || cycle.status !== 'DANG_THEO_DOI') return;
    const row = confirmed?.history.find(item => item.id === ready.scoreId && item.cycleId === ready.cycleId &&
      item.recordId === ready.recordId && item.date === today);
    if (edit && !row) return;
    const draft: Draft = { recordId: ready.recordId, cycleId: ready.cycleId, date: today,
      ...(edit && row ? { scoreId: row.id, hss: row.hss, iss: row.iss } : {}) };
    const previous = this.journal.drafts[draftKey(draft)];
    await this.writeDraft(previous && previous.scoreId === draft.scoreId ? previous : draft);
  }
  async answer(field: 'hss' | 'iss', value: number) {
    if (this.view.draft && !this.view.uncertain) await this.writeDraft({ ...this.view.draft, [field]: value });
  }
  async discardDraft() {
    const { draft, confirmed, writing, uncertain } = this.view;
    const { active, route } = this;
    if (!draft || !active || !route || writing || uncertain) return;
    delete this.journal.drafts[draftKey(draft)];
    route.selectedDraft = undefined;
    this.show(route, confirmed, this.view.cached);
    await this.saveView(active);
  }
  private async writeDraft(draft: Draft) {
    const active = this.active;
    const route = this.route;
    const patientId = this.view.confirmed?.patientId;
    const now = active?.access.now();
    if (!active || !route || !patientId || now === undefined || this.view.writing) return;
    const key = draftKey(draft);
    this.journal.drafts[key] = { ...draft, patientId, at: now };
    this.selectDraft(draft);
    this.update({ issue: undefined, code: undefined, message: undefined });
    await this.saveView(active);
  }

  async submit() {
    const { confirmed, today, draft } = this.view;
    if (!draft || !today || !confirmed || this.view.writing || this.view.loading || this.view.uncertain) return;
    const summary = confirmed.cycles.find((cycle) => cycle.id === draft.cycleId);
    const detail = summary && { ...summary, logs: [] };
    if (draftIssue(draft, confirmed.eligibility, detail, today) ||
        confirmed.history.find((log) => log.cycleId === draft.cycleId && log.date === draft.date)?.id !== draft.scoreId) {
      this.update({ issue: 'validation', message: validationMessage });
      return;
    }
    await this.mutate({ kind: 'score', draft });
  }
  async startCycle() {
    const { today, confirmed } = this.view;
    if (!today || !confirmed?.eligibility?.eligible || confirmed.eligibility.cycleId) return;
    await this.mutate({ kind: 'start', date: today });
  }
  async changeStatus(id: string, status: Status) { await this.mutate({ kind: 'status', id, status }); }

  private async mutate(mutation: Mutation) {
    if (!this.view.online || this.view.loading || this.view.writing || this.journal.pending ||
        this.active?.access.owner.role !== 'benh_nhan') return;
    const work = this.work();
    const confirmed = this.view.confirmed;
    if (!work || !confirmed) return;
    const { active, signal } = work;
    const { access } = active;
    this.update({ writing: true, issue: undefined, code: undefined, message: undefined });
    let pending: Pending | undefined;
    try {
      const target = await this.repo.target(access, work.route.recordId, signal);
      const eligible = await this.repo.eligibility(access, signal);
      if (!work.current()) return;
      if (!this.view.online) throw new DailyError('offline', 'before');
      if (target.patientId !== confirmed.patientId) throw new DailyError('forbidden');
      if (mutation.kind === 'start' && mutation.date !== this.date(access.now()!)) throw new DailyError('validation');
      if (mutation.kind !== 'status' && (!eligible.eligible || eligible.recordId !== target.activeRecordId))
        throw new DailyError('validation', '5004');
      if (mutation.kind === 'score') {
        const detail = await this.repo.detail(access, target.patientId, mutation.draft.cycleId, signal);
        const checkedAt = access.now();
        if (checkedAt === undefined) return;
        const today = this.date(checkedAt);
        if (mutation.draft.scoreId && (mutation.draft.date !== today || mutation.draft.scoreId !== eligible.scoreId))
          throw new DailyError('validation');
        if (draftIssue(mutation.draft, eligible, detail, today) || eligible.cycleId !== detail.id || today > detail.end)
          throw new DailyError('validation');
      }
      if (!work.current()) return;
      pending = { mutation, patientId: target.patientId, runtime: this.runtime, at: work.now };
      this.journal.pending = pending;
      try { await this.save(active); } catch {
        delete this.journal.pending;
        throw new DailyError('data');
      }
      if (!work.current()) return;
      if (!this.view.online) throw new DailyError('offline', 'before');
      if (mutation.kind === 'score') {
        const { date, hss, iss, recordId, cycleId } = mutation.draft;
        const result = await this.repo.score(access, { date, hss: hss!, iss: iss!, recordId, scoreId: mutation.draft.scoreId }, cycleId, signal);
        const cycle = confirmed.cycles.find((row) => row.id === cycleId);
        if (!cycle || dayNumber(result.date, cycle.start) !== result.day) throw new DailyError('data');
      } else if (mutation.kind === 'start') {
        const cycle = await this.repo.start(access, target.patientId, mutation.date, signal);
        if (work.current()) work.route.cycleId = cycle.id;
      } else {
        await this.repo.status(access, target.patientId, mutation.id, mutation.status, signal);
      }
      if (work.current()) await this.load(work);
    } catch (error) {
      if (!work.current()) return;
      const { issue, code } = issueOf(error);
      if (pending && code === '5006' && mutation.kind === 'start') {
        delete this.journal.pending;
        await this.saveView(active);
        if (work.current()) await this.load(work);
        if (work.current() && !this.view.issue) this.update({ issue, code });
        return;
      }
      if (pending && ((issue === 'offline' && code !== 'before') || issue === 'server' || issue === 'data' || issue === 'conflict')) {
        if (code === '5002') {
          pending.duplicate = true;
          await this.saveView(active);
          if (!work.current()) return;
        }
        this.update({ uncertain: true, issue, code });
        if (this.view.online) await this.load(work);
      } else {
        if (pending && this.journal.pending === pending) {
          delete this.journal.pending;
          await this.saveView(active);
        }
        await this.handle(error, work);
      }
    } finally {
      if (work.current()) this.update({ writing: false });
    }
  }

  private async reconcile(pending: Pending, work: Work) {
    const { active, signal, route } = work;
    const { mutation, patientId } = pending;
    let found = false;
    let matches = false;
    if (mutation.kind === 'score') {
      const draft = mutation.draft;
      const rows = await this.repo.history(active.access, patientId,
        { cycle_id: draft.cycleId, from_date: draft.date, to_date: draft.date }, signal);
      const row = rows.find((entry) => entry.cycleId === draft.cycleId && entry.date === draft.date);
      found = Boolean(row);
      matches = (!draft.scoreId || row?.id === draft.scoreId) && row?.recordId === draft.recordId && row.cycleId === draft.cycleId &&
        row.hss === draft.hss && row.iss === draft.iss;
      if (found && work.current()) delete this.journal.drafts[draftKey(draft)];
    } else if (mutation.kind === 'start') {
      const cycle = this.view.confirmed?.cycles.find((row) => row.start === mutation.date && row.status === 'DANG_THEO_DOI');
      found = matches = Boolean(cycle);
    } else {
      const cycle = this.view.confirmed?.cycles.find((row) => row.id === mutation.id);
      found = Boolean(cycle && cycle.status !== 'DANG_THEO_DOI');
      matches = cycle?.status === mutation.status;
    }
    if (!work.current() || (!found && (pending.duplicate || pending.runtime !== this.runtime))) return;
    delete this.journal.pending;
    this.show(route, this.view.confirmed, this.view.cached);
    this.update({ message: matches ? 'Đã xác nhận thay đổi.' : found ? 'Đang hiển thị bản ghi hiện hành.' :
      'Chưa thấy thay đổi. Bạn có thể thử lại.' });
    await this.saveView(active);
  }
}
