import { createClient, SessionPort } from '../http/client';
import { object, RequestError, type SessionExpiredReason } from '../http/contracts/decode';
import { Environment } from '../http/raw';
import { Credentials, decodeCredentials, StoredSession, Vault } from './credentials';

type State = { phase: 'restoring' | 'guest' | 'refreshing' | 'expired' | 'storage' | 'active'; generation: number; userId?: number; personId?: number; role?: Credentials['user']['role_name']; expiresAt?: number; screeningAttached?: true; expiredReason?: SessionExpiredReason };
const access = (c: Credentials) => c.started + c.expires_in * 1000;
const expiry = (c: Credentials) => c.started + c.refresh_expires_in * 1000;
const denied = () => new RequestError('session');

export function createSession(env: Environment, vault: Vault, rotate: (token: string) => Promise<Credentials>) {
  let generation = 0, version = 0;
  let state: State = { phase: 'restoring', generation };
  let record: StoredSession | undefined;
  let flight: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();
  let last = Date.now();
  let foreground = true;
  const listeners = new Set<() => void>();
  function serialize<T>(work: () => Promise<T>) {
    const task = queue.then(work);
    queue = task.then(() => { }, () => { });
    return task;
  }
  function publish(phase: State['phase'], expiredReason?: SessionExpiredReason) {
    const active = phase === 'active' ? record : undefined;
    state = {
      phase,
      generation,
      userId: active?.user.user_id,
      personId: active?.user.person_id,
      role: active?.user.role_name,
      expiresAt: active ? expiry(active) : undefined,
      screeningAttached: active?.screeningAttached,
      expiredReason: phase === 'expired' ? expiredReason : undefined,
    };
    listeners.forEach(fn => fn());
  }
  function check(g: number) {
    if (g !== generation) throw denied();
  }
  async function reset(phase: 'guest' | 'expired' | 'storage' = 'guest', expiredReason?: SessionExpiredReason) {
    const g = ++generation;
    record = undefined;
    flight = undefined;
    clearTimeout(timer);
    client.clear();
    const clear = serialize(async () => {
      try { await vault.clear(); }
      catch { await vault.clear(); throw denied(); }
    });
    publish(phase, expiredReason);
    try { await clear; }
    catch { if (g === generation) publish('storage'); }
  }
  function schedule() {
    clearTimeout(timer);
    if (!record || !foreground) return;
    timer = setTimeout(recheck, Math.min(2147483647, Math.max(0, Math.min(access(record), expiry(record)) - Date.now())));
  }
  function recheck() {
    const c = record;
    if (!c || flight) return;
    const now = Date.now();
    if (now < last || now < c.started || now >= expiry(c)) { void reset('expired'); return; }
    last = now;
    if (now >= access(c)) {
      if (foreground) void refresh(generation, version).catch(() => { });
      else publish('refreshing');
    } else schedule();
  }
  async function commit(c: Credentials, g: number, directEntry?: true) {
    check(g);
    const prior = record?.user;
    if (prior && (prior.user_id !== c.user.user_id || prior.person_id !== c.user.person_id)) throw denied();
    const valid = () => Date.now() >= c.started && Date.now() < Math.min(access(c), expiry(c));
    if (!valid()) throw denied();
    const next = await serialize(async () => {
      check(g);
      const screeningAttached = c.user.role_name === 'PATIENT' ? (directEntry ?? record?.screeningAttached) : undefined;
      const value: StoredSession = { ...c, screeningAttached };
      await vault.save(value);
      return value;
    });
    check(g);
    if (!valid()) throw denied();
    if (prior?.role_name !== c.user.role_name) { generation++; client.clear(); }
    record = next;
    version++;
    last = Date.now();
    schedule();
    publish('active');
  }
  async function rememberScreening(g: number) {
    try {
      await serialize(async () => {
        if (g !== generation || state.phase !== 'active' || record?.user.role_name !== 'PATIENT' || record.screeningAttached) return;
        const next: StoredSession = { ...record, screeningAttached: true };
        await vault.save(next);
        check(g);
        record = next;
        if (state.phase === 'active') publish('active');
      });
    } catch { if (g === generation) await reset('storage'); }
  }
  async function start(c: Credentials, g: number, options?: { screeningAttached?: true }) {
    if (state.phase !== 'guest' && state.phase !== 'expired') throw denied();
    try { await commit(c, g, options?.screeningAttached); }
    catch { if (g === generation) await reset('storage'); throw denied(); }
  }
  function refresh(g: number, v: number): Promise<void> {
    const old = record;
    if (g !== generation || !old) return Promise.reject(denied());
    if (v !== version) return Promise.resolve();
    if (flight) return flight;
    clearTimeout(timer);
    // Consume the durable single-use credential before dispatch, including across process death.
    flight = serialize(() => { check(g); return vault.clear(); }).then(async () => {
      check(g);
      if (Date.now() < old.started || Date.now() >= expiry(old)) throw denied();
      const next = await rotate(old.refresh_token);
      if (next.refresh_token === old.refresh_token) throw denied();
      await commit(next, g);
    }).catch(async () => {
      if (g === generation) await reset('expired');
      throw denied();
    }).finally(() => { if (flight === pending) flight = undefined; });
    const pending = flight;
    publish('refreshing');
    return pending;
  }
  const port: SessionPort = {
    refresh, pending: () => flight, reject: (reason?: SessionExpiredReason) => { void reset('expired', reason); }, current() {
      recheck();
      if (!record || !foreground || state.phase !== 'active') return;
      const { user, access_token } = record;
      return { generation, userId: String(user.user_id), personId: String(user.person_id), role: user.role_name, token: access_token, tokenVersion: version };
    }
  };
  const client = createClient(env, port);
  async function restore() {
    if (state.phase !== 'restoring') return;
    const g = generation;
    try {
      const data = await serialize(() => vault.read());
      check(g);
      if (data === undefined) { publish('guest'); return; }
      if (!object(data) || typeof data.started !== 'number') throw denied();
      const credentials = decodeCredentials(data, data.started);
      record = { ...credentials, screeningAttached: credentials.user.role_name === 'PATIENT' && data.screeningAttached === true ? true : undefined };
      version++;
      recheck();
      if (flight) await flight;
      else if (record && access(record) > Date.now()) publish('active');
    } catch { if (g === generation) await reset('storage'); }
  }
  async function logout(revoke: (value: Credentials) => Promise<boolean>) {
    const previous = record;
    const cleanup = reset();
    const remote = previous ? revoke(previous).catch(() => false) : Promise.resolve(false);
    await cleanup;
    return remote;
  }
  return {
    client, start, restore, reset, port, logout, rememberScreening,
    snapshot: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    focus(active: boolean) { foreground = active; if (active) recheck(); else clearTimeout(timer); }
  };
}
