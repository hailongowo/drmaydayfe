import type { DevicePushToken } from 'expo-notifications';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { SessionAccess } from '../auth/session.ts';
import { AuthError, issueFrom } from '../auth/issues.ts';
import type { Issue } from '../auth/issues.ts';
import { freshness, readPush, retention } from './contracts.ts';
import type { Binding, Device, Notice, Preferences, Push, Scope } from './contracts.ts';
import type { Inbox, NotificationCache } from './cache.ts';
import { matchesPush, resolveDestination } from './destination.ts';
import type { NotificationRepository } from './repository.ts';

type NativeAccess = SessionAccess & Partial<Pick<ProfileAccess, 'authorize'>>;
type NativePush = { permission(request?: boolean): Promise<Permission>; token(deviceToken?: DevicePushToken): Promise<string> };
type Permission = 'undecided' | 'granted' | 'denied';
type Run = {
  access: NativeAccess;
  key: string;
  abort: AbortController;
  scope?: Scope;
  tokenVersion: number;
  banners: Set<string>;
  queuedPushes: Map<string, Push>;
  rotatedToken?: DevicePushToken;
  refreshOnIdle?: boolean;
  reconcile?: () => Promise<boolean>;
};
type Context = { run: Run; scope: Scope; signal: AbortSignal };
export type NotificationState = {
  online: boolean;
  loading: boolean;
  pending: boolean;
  uncertain: boolean;
  inbox?: Inbox;
  issue?: Issue | 'device' | 'unconfirmed';
  preferences?: Preferences;
  permission: Permission;
  binding?: Binding;
  banner?: Push;
  opened?: Notice;
  destination?: ReturnType<typeof resolveDestination>;
};

const initial = (online = true): NotificationState => ({
  online, loading: false, pending: false, uncertain: false, permission: 'undecided',
});
function merge(old: Notice[], incoming: Notice[]) {
  const rows = new Map(old.map((row) => [row.id, row]));
  for (const row of incoming) {
    const existing = rows.get(row.id);
    if (!existing || Date.parse(row.updated_at) >= Date.parse(existing.updated_at)) rows.set(row.id, row);
  }
  return [...rows.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id));
}

export class NotificationFeature {
  private state = initial();
  private run?: Run;
  private readonly listeners = new Set<() => void>();
  private readonly repo: NotificationRepository;
  private readonly cache: NotificationCache;
  private readonly installation: () => Promise<string>;
  private readonly device: Device;
  private readonly native?: NativePush;

  constructor(
    repo: NotificationRepository,
    cache: NotificationCache,
    installation: () => Promise<string>,
    device: Device,
    native?: NativePush,
  ) {
    this.repo = repo;
    this.cache = cache;
    this.installation = installation;
    this.device = device;
    this.native = native;
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(changes: Partial<NotificationState>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  private now(run: Run) {
    return this.run === run && !run.abort.signal.aborted ? run.access.now() : undefined;
  }

  private active(run: Run) {
    return this.now(run) !== undefined;
  }

  async activate(access: NativeAccess, key: string, online: boolean) {
    this.stop();
    const run: Run = { access, key, abort: new AbortController(), tokenVersion: 0,
      banners: new Set(), queuedPushes: new Map() };
    this.run = run;
    this.update({ ...initial(online), loading: true });
    try {
      const installation = await this.installation();
      const now = this.now(run);
      if (now === undefined) return;
      run.scope = { ...access.owner, installation, device: this.device, authorize: access.authorize };
      const inbox = await this.cache.load(key, run.scope, now);
      if (this.active(run)) this.update({ inbox });
      if (this.native) {
        const permission = await this.native.permission().catch(() => 'undecided' as const);
        if (this.active(run)) this.update({ permission });
      }
    } catch {
      if (this.active(run)) this.update({ issue: 'storage' });
    } finally {
      if (this.active(run)) this.update({ loading: false });
    }
    if (this.active(run) && this.state.online) await this.refresh();
  }

  detach(token: string) {
    const installation = this.run?.scope?.installation;
    return installation ? this.repo.detach(installation, token) : Promise.resolve();
  }

  stop() {
    const run = this.run;
    this.run = undefined;
    run?.abort.abort();
    if (run?.scope) this.repo.endSession(run.scope);
    this.state = initial();
    this.listeners.forEach((listener) => listener());
  }

  setOnline(online: boolean) {
    if (!this.run || this.state.online === online) return;
    this.update({ online });
    if (online) {
      if (this.state.pending) this.run.refreshOnIdle = true;
      else void this.refresh();
    }
  }

  tick() {
    const run = this.run;
    const inbox = this.state.inbox;
    const now = run?.access.now();
    if (inbox && now !== undefined && now - inbox.fetchedAt >= retention) {
      this.update({ inbox: undefined, opened: undefined, destination: undefined, banner: undefined });
    }
  }

  private async perform(work: (context: Context) => Promise<void>, writing = false) {
    const run = this.run;
    if (!run?.scope || !this.active(run) || this.state.pending || this.state.loading || !this.state.online) return;
    if (writing && run.reconcile) return;
    this.update({ pending: true, issue: undefined });
    try {
      await work({ run, scope: run.scope, signal: run.abort.signal });
    } catch (error) {
      if (!this.active(run)) return;
      const issue = issueFrom(error, 'network');
      if (issue === 'expired') run.access.invalidate('expired');
      else this.update({ issue: error instanceof AuthError && error.code === '9101' ? 'device' : issue });
    } finally {
      if (this.active(run)) {
        this.update({ pending: false });
        if (run.refreshOnIdle) {
          run.refreshOnIdle = false;
          void this.refresh();
        } else if (this.state.online && run.rotatedToken && !run.reconcile) {
          const token = run.rotatedToken;
          run.rotatedToken = undefined;
          if (this.state.binding) void this.register(false, token);
        } else if (this.state.online) {
          const push = run.queuedPushes.values().next().value;
          if (push) {
            run.queuedPushes.delete(push.notification_id);
            void this.receive(push);
          }
        }
      }
    }
  }

  private async publish(context: Context, inbox: Inbox, changes: Partial<NotificationState> = {}) {
    const { run, scope } = context;
    if (!this.active(run)) return;
    this.update({ ...changes, inbox });
    try {
      await this.cache.save(run.key, scope, inbox, () => this.active(run));
    } catch {
      if (this.active(run)) this.update({ issue: 'storage' });
    }
  }

  private async reload(context: Context, pages = 1) {
    const { run, scope, signal } = context;
    let rows: Notice[] = [];
    let nextPage = 1;
    let done = false;
    for (; nextPage <= pages; nextPage++) {
      const result = await this.repo.list(scope, nextPage, signal);
      if (!result.length) {
        done = true;
        break;
      }
      rows = merge(rows, result);
    }
    const fetchedAt = this.now(run);
    if (fetchedAt === undefined) return;
    const previouslyOpen = this.state.opened;
    const opened = previouslyOpen && rows.find((row) => row.id === previouslyOpen.id);
    // A refresh may omit pages that were loaded earlier. A banner is revalidated on tap.
    await this.publish(context, { rows, fetchedAt, nextPage, done },
      { opened, ...(!opened ? { destination: undefined } : {}) });
  }

  refresh(force = true) {
    return this.perform(async (context) => {
      const { run, scope, signal } = context;
      if (run.reconcile) await this.reconcile(run);
      const now = this.now(run);
      if (now === undefined) return;
      const inbox = this.state.inbox;
      if (force || !inbox || now - inbox.fetchedAt >= freshness) {
        await this.reload(context, Math.max(1, (inbox?.nextPage ?? 2) - 1) + Number(inbox?.done ?? false));
      }
      const preferences = await this.repo.getPreferences(scope, signal);
      if (this.active(run)) this.update({ preferences,
        ...(!preferences.push_enabled ? { banner: undefined } : {}) });
      if (this.native && this.active(run)) {
        const binding = await this.repo.inspectBinding(scope, signal);
        if (this.active(run)) this.update({ binding: binding && { id: binding.id } });
      }
    });
  }

  more() {
    return this.perform(async (context) => {
      const { scope, signal } = context;
      const inbox = this.state.inbox;
      if (!inbox || inbox.done) return;
      const result = await this.repo.list(scope, inbox.nextPage, signal);
      if (this.state.inbox !== inbox) return;
      await this.publish(context, { ...inbox, rows: merge(inbox.rows, result),
        nextPage: inbox.nextPage + Number(result.length > 0), done: result.length === 0 });
    });
  }

  private async reconcile(run: Run) {
    if (!run.reconcile || !this.active(run) || !this.state.online) return;
    const confirmed = await run.reconcile();
    if (!this.active(run)) return;
    run.reconcile = undefined;
    this.update({ uncertain: false, ...(confirmed ? {} : { issue: 'unconfirmed' as const }) });
  }

  private async mutate(run: Run, write: () => Promise<void>, check: () => Promise<boolean>) {
    try {
      await write();
    } catch (error) {
      if (!this.active(run)) return;
      const issue = issueFrom(error, 'network');
      if (issue !== 'timeout' && issue !== 'offline' && issue !== 'network' && issue !== 'data') throw error;
      run.reconcile = check;
      this.update({ uncertain: true });
      await this.reconcile(run);
    }
  }

  closeNotice() {
    this.update({ opened: undefined, destination: undefined });
  }

  openNotice(id: string) {
    return this.open(id);
  }

  openPush(input: unknown) {
    const push = this.state.banner;
    return push && push === input ? this.open(push.notification_id, push) : Promise.resolve();
  }

  openNativePush(input: unknown) {
    const push = readPush(input);
    return this.native && push ? this.open(push.notification_id, push, true) : Promise.resolve();
  }

  private open(id: string, push?: Push, nativeResponse = false) {
    if (push && (!this.state.online || !nativeResponse && !this.canReceive())) return Promise.resolve();
    if (!push && !this.state.online && this.run && this.active(this.run)) {
      this.tick();
      this.update({ opened: this.state.inbox?.rows.find((row) => row.id === id), destination: undefined });
      return Promise.resolve();
    }
    return this.perform(async (context) => {
      const { run, scope, signal } = context;
      let row: Notice | undefined;
      try {
        row = await this.repo.find(scope, id, signal);
      } catch (error) {
        if (this.active(run)) this.update({ opened: undefined, destination: undefined, banner: undefined });
        throw error;
      }
      if (!this.active(run)) return;
      if (!row || (push && !matchesPush(row, push))) {
        this.update({ opened: undefined, destination: undefined, banner: undefined, issue: 'missing' });
        if (!row) await this.removeLocal(context, id);
        return;
      }
      this.update({ banner: undefined, opened: row, destination: resolveDestination(scope, row, Boolean(this.native)) });
      const apply = async (item: Notice) => {
        const inbox = this.state.inbox;
        if (inbox) await this.publish(context, { ...inbox, rows: merge(inbox.rows, [item]) }, { opened: item });
      };
      if (row.is_read || run.reconcile) {
        await apply(row);
        return;
      }
      await this.mutate(run, async () => {
        await apply(await this.repo.read(scope, id, signal));
      }, async () => {
        const current = await this.repo.find(scope, id, signal);
        if (current) await apply(current);
        else await this.removeLocal(context, id);
        return current?.is_read === true;
      });
    });
  }

  private async removeLocal(context: Context, id: string) {
    if (!this.active(context.run)) return;
    const { inbox, opened, banner } = this.state;
    const changes = { ...(opened?.id === id ? { opened: undefined, destination: undefined } : {}),
      banner: banner?.notification_id === id ? undefined : banner };
    if (!inbox) {
      this.update(changes);
      return;
    }
    // Removing a row shifts subsequent offset pages. Rewalk the cursor on demand.
    await this.publish(context, { ...inbox, rows: inbox.rows.filter((row) => row.id !== id),
      nextPage: 1, done: false }, changes);
  }

  delete(id: string) {
    return this.perform(async (context) => {
      const { run, scope, signal } = context;
      try {
        await this.mutate(run, async () => {
          await this.repo.delete(scope, id, signal);
          await this.removeLocal(context, id);
        }, async () => {
          const current = await this.repo.find(scope, id, signal);
          if (!current) await this.removeLocal(context, id);
          return !current;
        });
      } catch (error) {
        if (error instanceof AuthError && (error.status === 403 || error.status === 404)) {
          await this.removeLocal(context, id);
        }
        throw error;
      }
      const inbox = this.state.inbox;
      if (this.active(run) && this.state.online && !run.reconcile && inbox && !inbox.done && !inbox.rows.length) {
        await this.reload(context);
      }
    }, true);
  }

  savePreferences(value: Preferences) {
    return this.perform(async ({ run, scope, signal }) => {
      const apply = (preferences: Preferences) => {
        if (this.active(run)) this.update({ preferences,
          ...(!preferences.push_enabled ? { banner: undefined } : {}) });
      };
      await this.mutate(run, async () => {
        apply(await this.repo.savePreferences(scope, value, signal));
      }, async () => {
        const current = await this.repo.getPreferences(scope, signal);
        apply(current);
        return current.push_enabled === value.push_enabled && current.sound_enabled === value.sound_enabled;
      });
    }, true);
  }

  nativeTokenRotated(token: DevicePushToken) {
    const run = this.run;
    if (!this.native || !run || !this.active(run) || !this.state.binding) return;
    if (this.state.pending || this.state.loading || !this.state.online || run.reconcile) {
      run.rotatedToken = token;
      return;
    }
    void this.register(false, token);
  }

  async refreshDevicePermission() {
    const run = this.run;
    if (!this.native || !run || !this.active(run)) return;
    const permission = await this.native.permission().catch(() => undefined);
    if (permission && this.active(run)) this.update({ permission,
      ...(permission !== 'granted' ? { banner: undefined } : {}) });
  }

  async requestNativePermission() {
    const run = this.run;
    if (!this.native || !run || !this.active(run)) return;
    try {
      const permission = await this.native.permission(true);
      if (this.active(run)) await this.setPermission(permission);
    } catch {
      if (this.active(run)) this.update({ issue: 'device' });
    }
  }

  setPermission(permission: Permission) {
    if (!this.run || !this.active(this.run) || this.state.pending || this.state.loading) return;
    this.update({ permission, ...(permission !== 'granted' ? { banner: undefined } : {}) });
    if (permission === 'granted') return this.register();
  }

  register(rotate = false, deviceToken?: DevicePushToken) {
    return this.perform(async ({ run, scope, signal }) => {
      if (this.state.permission !== 'granted' || !this.state.preferences?.push_enabled) return;
      const version = run.tokenVersion + Number(rotate);
      const token = this.native ? await this.native.token(deviceToken).catch(() => {
        throw new AuthError('validation', 400, '9101');
      }) : 'qa-' + scope.installation + '-' + version;
      if (!this.active(run)) return;
      const apply = (binding: Binding) => {
        if (!this.active(run)) return;
        run.tokenVersion = version;
        this.update({ binding: { id: binding.id } });
      };
      await this.mutate(run, async () => {
        apply(await this.repo.register(scope, token, scope.device, signal));
      }, async () => {
        const current = await this.repo.inspectBinding(scope, signal);
        if (current?.token !== token) return false;
        apply(current);
        return true;
      });
    }, true);
  }

  removeBinding() {
    return this.perform(async ({ run, scope, signal }) => {
      const binding = this.state.binding;
      if (!binding) return;
      const clear = () => {
        if (this.active(run)) this.update({ binding: undefined, banner: undefined });
      };
      await this.mutate(run, async () => {
        await this.repo.remove(scope, binding.id, signal);
        clear();
      }, async () => {
        const current = await this.repo.inspectBinding(scope, signal);
        if (!current) clear();
        return !current;
      });
    }, true);
  }

  private canReceive() {
    return this.state.permission === 'granted' && this.state.preferences?.push_enabled && this.state.binding;
  }

  receive(input: unknown) {
    const push = readPush(input);
    const run = this.run;
    if (!push || !run || !this.active(run) || !this.canReceive() || !this.state.online ||
        run.banners.has(push.notification_id)) return Promise.resolve();
    if (this.state.pending) {
      run.queuedPushes.set(push.notification_id, push);
      return Promise.resolve();
    }
    return this.perform(async (context) => {
      const { run, scope, signal } = context;
      if (run.banners.has(push.notification_id)) return;
      const row = await this.repo.find(scope, push.notification_id, signal);
      if (!row || !matchesPush(row, push) || !this.active(run) || !this.canReceive()) return;
      run.banners.add(row.id);
      const inbox = this.state.inbox;
      if (inbox) await this.publish(context, { ...inbox, rows: merge(inbox.rows, [row]) }, { banner: push });
      else this.update({ banner: push });
    });
  }
}
