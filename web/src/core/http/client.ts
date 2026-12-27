import { readEnvironment } from '@/core/config/environment';
import {
  type Decoder,
  decodeResponse,
  isSessionReplacedError,
  RequestError,
  SESSION_REPLACED_NOTICE,
} from '@/core/http/decode';
import { type Operation, registry } from '@/core/http/registry';
import { type DoctorSession } from '@/core/session/auth';

export type RequestParams = {
  path?: Record<string, string | number>;
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  signal?: AbortSignal;
};

export type RefreshSessionOptions = {
  reason?: string;
  skipRefresh?: boolean;
};

export type WriteOutcomeEvent = {
  op: Operation;
  ok: boolean;
  error?: unknown;
};

export type WriteOutcomeListener = (event: WriteOutcomeEvent) => void;

export type ApiClientDeps = {
  getSession: () => DoctorSession | null;
  getGeneration: () => number;
  refreshSession: (generation: number, options?: RefreshSessionOptions) => Promise<DoctorSession | null>;
};

const TIMEOUT_MS = 20000;

export function buildUrl(baseUrl: string, op: Operation, params?: RequestParams): string {
  const contract = registry[op];
  let path: string = contract.path;
  if (params?.path) {
    for (const [key, val] of Object.entries(params.path)) {
      path = path.replace(`{${key}}`, encodeURIComponent(String(val)));
    }
  }
  const url = new URL(`${baseUrl}${path}`);
  if (params?.query) {
    const allowed = new Set<string>(contract.query);
    for (const [key, val] of Object.entries(params.query)) {
      if (val === undefined || val === null || val === '') continue;
      if (allowed.size > 0 && !allowed.has(key)) continue;
      url.searchParams.set(key, String(val));
    }
  }
  return url.toString();
}

export function createApiClient(deps: ApiClientDeps) {
  const { apiBaseUrl } = readEnvironment();
  const writeListeners = new Set<WriteOutcomeListener>();

  function notifyWrite(event: WriteOutcomeEvent) {
    for (const listener of writeListeners) {
      try {
        listener(event);
      } catch {
        // Observer errors must never break request resolution
      }
    }
  }

  async function execute<T>(
    op: Operation,
    params: RequestParams | undefined,
    decode: Decoder<T>,
    allowRefresh: boolean,
  ): Promise<T> {
    const contract = registry[op];
    const generation = deps.getGeneration();
    const session = deps.getSession();

    if (contract.auth === 'bearer' && !session?.accessToken) {
      throw new RequestError('session', 401, '1002');
    }

    const url = buildUrl(apiBaseUrl, op, params);
    const headers: Record<string, string> = {
      Accept: contract.response === 'binary' ? '*/*' : 'application/json',
    };
    if (contract.auth === 'bearer' && session) {
      headers.Authorization = `Bearer ${session.accessToken}`;
    }

    let bodyInit: BodyInit | undefined;
    if (contract.body === 'json' && params?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      bodyInit = JSON.stringify(params.body);
    } else if (contract.body === 'multipart' && params?.body instanceof FormData) {
      bodyInit = params.body;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    params?.signal?.addEventListener('abort', onExternalAbort, { once: true });

    let response: Response;
    try {
      response = await fetch(url, {
        method: contract.method,
        headers,
        body: bodyInit,
        signal: controller.signal,
      });
    } catch (err) {
      window.clearTimeout(timer);
      params?.signal?.removeEventListener('abort', onExternalAbort);
      if (params?.signal?.aborted) throw new RequestError('aborted');
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new RequestError('timeout');
      }
      throw new RequestError('network');
    } finally {
      window.clearTimeout(timer);
      params?.signal?.removeEventListener('abort', onExternalAbort);
    }

    // Block stale responses if user logged out or switched session while in flight
    if (deps.getGeneration() !== generation) {
      throw new RequestError('aborted');
    }

    let rawPayload: unknown;
    try {
      rawPayload = contract.response === 'binary' ? await response.blob() : await response.json();
    } catch {
      rawPayload = null;
    }

    try {
      return decodeResponse(op, response.status, rawPayload, decode);
    } catch (err) {
      // Single automatic refresh on 401/1002 for bearer requests (never auto-retry writes on network errors)
      if (
        allowRefresh &&
        contract.auth === 'bearer' &&
        err instanceof RequestError &&
        (err.status === 401 || err.code === '1002')
      ) {
        if (isSessionReplacedError(err)) {
          await deps.refreshSession(generation, {
            reason: SESSION_REPLACED_NOTICE,
            skipRefresh: true,
          });
          throw new RequestError('session', 401, '1002', [], err.traceId, SESSION_REPLACED_NOTICE);
        }
        const refreshed = await deps.refreshSession(generation);
        if (refreshed && deps.getGeneration() === generation) {
          return execute(op, params, decode, false);
        }
        throw new RequestError('session', 401, '1002');
      }
      throw err;
    }
  }

  return {
    baseUrl: apiBaseUrl,
    get<T>(op: Operation, params: RequestParams | undefined, decode: Decoder<T>): Promise<T> {
      return execute(op, params, decode, true);
    },
    async write<T>(op: Operation, params: RequestParams | undefined, decode: Decoder<T>): Promise<T> {
      try {
        const result = await execute(op, params, decode, true);
        notifyWrite({ op, ok: true });
        return result;
      } catch (err) {
        notifyWrite({ op, ok: false, error: err });
        throw err;
      }
    },
    onWriteOutcome(listener: WriteOutcomeListener): () => void {
      writeListeners.add(listener);
      return () => {
        writeListeners.delete(listener);
      };
    },
    resolveMediaUrl(relativeOrAbsolute: string | null | undefined): string | null {
      if (!relativeOrAbsolute) return null;
      if (relativeOrAbsolute.startsWith('http://') || relativeOrAbsolute.startsWith('https://')) {
        return relativeOrAbsolute;
      }
      return `${apiBaseUrl}${relativeOrAbsolute.startsWith('/') ? '' : '/'}${relativeOrAbsolute}`;
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
