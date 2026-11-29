import type { ProfileAccess } from '../profile/contracts.ts';
import type { CachedPage, DirectoryCache } from './cache.ts';
import { canSearch, createBody, DirectoryError, firstPage, fold, freshness, normalizeQuery, retention } from './contracts.ts';
import type { DirectoryIssue, DirectoryMode, Form, Handoff, Patient, Query, Scope } from './contracts.ts';
import type { DirectoryRepository } from './repository.ts';

type Active = { access: ProfileAccess; key: string; scope: Scope };
type Unconfirmed = { phone: string; name: string };
type State = {
  query: Query; page?: CachedPage; cached?: boolean; online: boolean; reading?: boolean; issue?: DirectoryIssue;
  canCreate: boolean; busy?: boolean; unconfirmed?: boolean; writeIssue?: DirectoryIssue; matches?: Patient[];
  selected?: Patient; handoff?: Handoff; created?: boolean;
};

const initial = (online = true, canCreate = false): State => ({ query: firstPage, online, canCreate });
const issueFrom = (error: unknown): DirectoryIssue => error instanceof DirectoryError ? error.issue : 'server';

export class DirectoryFeature {
  private readonly repository: DirectoryRepository;
  private readonly cache: DirectoryCache;
  readonly mode: DirectoryMode;
  private readonly environment: string;
  private readonly listeners = new Set<() => void>();
  private state = initial();
  private active?: Active;
  private visible = false;
  private denied = false;
  private writesDenied = false;
  private read?: AbortController;
  private write?: AbortController;
  private pending?: Unconfirmed;
  private invalidFilter = false;

  constructor(repository: DirectoryRepository, cache: DirectoryCache, mode: DirectoryMode = 'mock', environment = 'qa') {
    this.repository = repository;
    this.cache = cache;
    this.mode = mode;
    this.environment = environment;
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  activate(access: ProfileAccess, key: string, online: boolean, canCreate = canSearch(access.owner.role)) {
    this.stop();
    if (!canSearch(access.owner.role)) return;
    this.active = { access, key, scope: { accountId: access.owner.accountId, role: access.owner.role,
      environment: this.environment, source: this.mode, canCreate } };
    this.reset(initial(online, canCreate));
  }

  stop() {
    this.active = undefined;
    this.visible = false;
    this.denied = false;
    this.writesDenied = false;
    this.pending = undefined;
    this.invalidFilter = false;
    this.read?.abort();
    this.write?.abort();
    this.read = this.write = undefined;
    this.reset(initial());
  }

  open() {
    if (this.visible) return;
    this.visible = true;
    void this.refresh();
  }

  leave() {
    if (!this.visible) return;
    this.visible = false;
    this.read?.abort();
    this.read = undefined;
    const issue = this.invalidFilter ? undefined : this.state.issue;
    this.invalidFilter = false;
    this.update({ reading: false, selected: undefined, handoff: undefined, created: undefined, issue });
  }

  setOnline(online: boolean) {
    if (!this.active || this.state.online === online) return;
    this.update({ online, cached: Boolean(this.state.page && (!online || this.state.cached)) });
    if (this.visible) void this.refresh(online);
  }

  tick() {
    const active = this.active;
    const page = this.state.page;
    if (!active || !page) return;
    const now = active.access.now();
    if (now !== undefined && now - page.fetchedAt >= retention) {
      this.update({ page: undefined, selected: undefined, handoff: undefined, created: undefined, matches: undefined });
    }
  }

  closeSelection() {
    this.update({ selected: undefined, handoff: undefined, created: undefined });
  }

  async search(input: Query) {
    if (!this.scope() || !this.visible || this.denied) return;
    this.read?.abort();
    this.read = undefined;
    let query: Query;
    try { query = normalizeQuery(input); }
    catch {
      this.invalidFilter = true;
      this.update({ reading: false, issue: 'validation', page: undefined,
        selected: undefined, handoff: undefined, created: undefined });
      return;
    }
    this.invalidFilter = false;
    this.update({ query, page: undefined, cached: false, issue: undefined, reading: false,
      selected: undefined, handoff: undefined, created: undefined });
    await this.refresh();
  }

  async refresh(force = false) {
    const active = this.scope();
    if (!active || !this.visible || this.denied || this.invalidFilter) return;
    this.read?.abort();
    const request = new AbortController();
    this.read = request;
    const current = () => this.current(active, request) && this.read === request && this.visible;
    const { query, online } = this.state;
    this.tick();
    if (!current()) return;
    this.update({ reading: true, issue: undefined });
    try {
      const now = active.access.now();
      if (now === undefined) return;
      const cached = this.state.page ?? await this.cache.load(active.key, active.scope, query, now).catch(() => undefined);
      if (!current()) return;
      if (cached) this.update({ page: cached, cached: true });
      if (!online || (!force && cached && now - cached.fetchedAt < freshness)) return;
      const result = await this.repository.list(active.scope, query, request.signal, active.access);
      const fetchedAt = active.access.now();
      if (!current() || fetchedAt === undefined) return;
      const page = { ...result, fetchedAt };
      this.update({ page, cached: false });
      await this.cache.save(active.key, active.scope, query, page, current).catch(() => undefined);
    } catch (error) {
      if (!current()) return;
      const issue = issueFrom(error);
      if (issue === 'forbidden' || issue === 'missing') {
        if (issue === 'forbidden') this.denied = true;
        this.update({ issue, page: undefined, selected: undefined, handoff: undefined, matches: undefined,
          ...(this.denied && { canCreate: false }) });
        await this.cache.clear(() => this.active === active).catch(() => active.access.invalidate('storage'));
      } else this.report(active, issue, 'issue');
    } finally {
      if (this.read === request) {
        this.read = undefined;
        if (this.active === active) this.update({ reading: false });
      }
    }
  }

  async create(form: Form): Promise<boolean> {
    const active = this.writable();
    if (!active || this.pending) return false;
    let body;
    try { body = createBody(form); }
    catch { this.update({ writeIssue: 'validation' }); return false; }
    const request = this.beginWrite();
    let posted = false;
    try {
      const matches = await this.repository.exactPhone(active.scope, body.phone, request.signal, active.access);
      if (!this.current(active, request)) return false;
      if (matches.length) { this.update({ matches, writeIssue: 'duplicate' }); return false; }
      if (!this.state.online || this.denied) throw new DirectoryError('unsent');
      posted = true;
      const row = await this.repository.create(active.scope, body, request.signal, active.access);
      if (!this.current(active, request) || this.denied) return false;
      await this.accept(active, row);
      return true;
    } catch (error) {
      if (!this.current(active, request) || this.denied) return false;
      const issue = issueFrom(error);
      if (posted && !['unsent', 'expired', 'forbidden', 'missing', 'validation', 'duplicate'].includes(issue)) {
        this.pending = { phone: body.phone, name: body.full_name };
        this.update({ unconfirmed: true });
        this.report(active, 'uncertain', 'writeIssue');
      } else this.report(active, issue, 'writeIssue');
      return false;
    } finally {
      this.endWrite(request);
    }
  }

  async reconcile() {
    const active = this.writable();
    const pending = this.pending;
    if (!active || !pending) return;
    const request = this.beginWrite();
    try {
      const matches = await this.repository.exactPhone(active.scope, pending.phone, request.signal, active.access);
      if (!this.current(active, request) || this.denied) return;
      if (matches.length === 0) {
        this.pending = undefined;
        this.update({ unconfirmed: false, writeIssue: 'unsent' });
        return;
      }
      const [row] = matches;
      if (matches.length !== 1 || fold(row.name) !== fold(pending.name) ||
          !this.repository.handoff(active.scope, row.userId, row.personId)) {
        this.update({ writeIssue: 'uncertain' });
        return;
      }
      await this.accept(active, row);
    } catch (error) {
      if (this.current(active, request) && !this.denied) this.report(active, issueFrom(error), 'writeIssue');
    } finally {
      this.endWrite(request);
    }
  }

  select(userId: number): Handoff | undefined {
    const active = this.scope();
    if (!active || !this.visible || this.denied) return;
    this.tick();
    const row = this.state.page?.rows.find((entry) => entry.userId === userId) ??
      this.state.matches?.find((entry) => entry.userId === userId);
    if (row) return this.selectRow(active, row);
  }

  private async accept(active: Active, row: Patient) {
    this.pending = undefined;
    this.read?.abort();
    this.read = undefined;
    this.update({ query: { ...this.state.query, page: 1 }, page: undefined, reading: false, unconfirmed: false });
    if (this.visible) this.selectRow(active, row, true);
    try {
      await this.cache.clear(() => this.active === active);
    } catch {
      if (this.active === active) active.access.invalidate('storage');
    }
    if (this.active === active && this.visible) void this.refresh(true);
  }

  private selectRow(active: Active, row: Patient, created = false) {
    const handoff = this.repository.handoff(active.scope, row.userId, row.personId);
    this.update({ selected: row, handoff, created, writeIssue: handoff ? undefined : 'mapping' });
    return handoff;
  }

  private scope() {
    const active = this.active;
    return active && active.access.now() !== undefined ? active : undefined;
  }

  private current(active: Active, request: AbortController) {
    return !request.signal.aborted && this.active === active && active.access.now() !== undefined;
  }

  private writable() {
    const active = this.scope();
    if (!active || !this.visible || this.denied || this.writesDenied || this.write || !active.scope.canCreate) return;
    if (!this.state.online) { this.update({ writeIssue: 'offline' }); return; }
    return active;
  }

  private beginWrite() {
    const request = new AbortController();
    this.write = request;
    this.update({ busy: true, writeIssue: undefined, matches: undefined, selected: undefined, handoff: undefined, created: undefined });
    return request;
  }

  private endWrite(request: AbortController) {
    if (this.write !== request) return;
    this.write = undefined;
    this.update({ busy: false });
  }

  private report(active: Active, issue: DirectoryIssue, field: 'issue' | 'writeIssue') {
    if (issue === 'expired') active.access.invalidate('expired');
    else if (issue === 'forbidden' && field === 'writeIssue') {
      this.writesDenied = true;
      this.update({ canCreate: false, writeIssue: issue });
    } else this.update({ [field]: issue });
  }

  private reset(state: State) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }

  private update(change: Partial<State>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
}
