import { QueryCache } from '../query/cache';
import { Decoder, RequestError, type SessionExpiredReason } from './contracts/decode';
import { Operation, registry } from './contracts/registry';
import { Environment, Params, raw, resource } from './raw';

type Session = {
  generation: number;
  userId: string;
  personId: string;
  role: string;
  token: string;
  tokenVersion: number;
};

export type SessionPort = {
  current(): Session | undefined;
  refresh(generation: number, tokenVersion: number): Promise<void>;
  pending?(): Promise<void> | undefined;
  reject?(reason?: SessionExpiredReason): void;
};

function owner(session?: Session) {
  return session && JSON.stringify([session.generation, session.userId, session.personId, session.role]);
}

export function createClient(env: Environment, session?: SessionPort) {
  const cache = new QueryCache();
  const writes = new Set<AbortController>();
  let generation = 0;

  function clear() {
    generation++;
    cache.invalidate();
    writes.forEach(controller => controller.abort());
    writes.clear();
  }

  function scope(id: Operation) {
    const start = generation;
    const initial = registry[id].auth === 'bearer' ? session?.current() : undefined;
    if (registry[id].auth === 'bearer' && !initial) throw new RequestError('session');
    const key = owner(initial);
    function check() {
      const current = initial && session?.current();
      if (generation !== start || owner(current) !== key) throw new RequestError('session');
      return current;
    }
    async function recover(initial: Session, error: RequestError) {
      if (!session || generation !== start) throw new RequestError('session');
      if (error.code !== '1002' || error.sessionReason === 'replaced') {
        check();
        session.reject?.(error.sessionReason);
        throw error;
      }
      const pending = session.pending?.();
      if (pending) await pending;
      if (check()?.tokenVersion === initial.tokenVersion) {
        await session.refresh(initial.generation, initial.tokenVersion);
      }
      check();
    }
    return { key, check, start, recover };
  }

  function buildCacheKey(id: Operation, params: Params, key: string | undefined, version?: string) {
    const request = { path: { ...params.path }, query: { ...params.query } };
    return {
      request,
      cacheKey: JSON.stringify([env.name, env.origin, key, id, resource(id, request), version]),
    };
  }

  function hasCached(id: Operation, params: Params = {}, version?: string): boolean {
    if (registry[id].method !== 'GET') return false;
    try {
      const { key } = scope(id);
      const { cacheKey } = buildCacheKey(id, params, key, version);
      return cache.has(cacheKey);
    } catch {
      return false;
    }
  }

  function get<T>(id: Operation, params: Params, decode: Decoder<T>, version?: string) {
    if (registry[id].method !== 'GET') throw new RequestError('configuration');
    const { key, check, start, recover } = scope(id);
    const { request, cacheKey } = buildCacheKey(id, params, key, version);
    const subscription = cache.subscribe(cacheKey, async signal => {
      const initial = check();
      const send = () => raw(env, id, { ...request, token: check()?.token, signal }, value => value);
      try {
        return await send();
      } catch (error) {
        if (signal.aborted || !initial || !(error instanceof RequestError) || error.status !== 401) throw error;
        await recover(initial, error);
        try { return await send(); }
        catch (replay) {
          if (replay instanceof RequestError && replay.status === 401 && generation === start) {
            session?.reject?.(replay.sessionReason);
          }
          throw replay;
        }
      } finally {
        check();
      }
    }, false);
    // Each observer validates its own parent IDs even when sharing a wire response.
    function validate(value: unknown) {
      check();
      try {
        return decode(value);
      } catch {
        throw new RequestError('malformed');
      }
    }
    return {
      cached: subscription.cached,
      snapshot: () => {
        check();
        const value = subscription.snapshot;
        return value === undefined ? undefined : validate(value);
      },
      promise: subscription.promise.then(validate),
      release: subscription.release,
    };
  }

  async function write<T>(id: Operation, params: Params & { body?: Record<string, unknown> | FormData }, decode: Decoder<T>) {
    if (registry[id].method === 'GET') throw new RequestError('configuration');
    const { check, recover } = scope(id);
    const initial = check();

    const controller = new AbortController();
    writes.add(controller);
    try {
      return await raw(env, id, { ...params, signal: controller.signal, token: initial?.token }, decode);
    } catch (error) {
      if (initial && error instanceof RequestError && error.status === 401 && !(id === 'A01' && error.code === '1007')) {
        await recover(initial, error);
      }
      throw error;
    } finally {
      writes.delete(controller);
      check();
    }
  }

  function invalidate(id: Operation, params?: Params) {
    if (!params) {
      cache.invalidate(key => JSON.parse(key)[3] === id);
      return;
    }
    const targetResource = resource(id, { path: { ...params.path }, query: { ...params.query } });
    cache.invalidate(key => {
      const parsed = JSON.parse(key) as unknown[];
      return parsed[3] === id && parsed[4] === targetResource;
    });
  }

  return { get, write, clear, hasCached, invalidate };
}
