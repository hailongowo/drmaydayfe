import type { AuthDataSource, Credentials, Reply } from './contracts.ts';
import { AuthError } from './issues.ts';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

type Fetch = (url: string, options: {
  method: HttpMethod;
  headers: Record<string, string>;
  body?: string;
  signal: AbortSignal;
  credentials: 'omit';
  redirect: 'error';
}) => Promise<{ status: number; json(): Promise<unknown> }>;

export function apiOrigin(value: string | undefined, allowLocalHttp: boolean): string {
  try {
    const url = new URL(value?.trim() ?? '');
    const privateHost = /^(localhost|127\.0\.0\.1|10\.[0-9.]+|192\.168\.[0-9.]+|172\.(1[6-9]|2[0-9]|3[01])\.[0-9.]+)$/.test(url.hostname);
    if ((url.protocol === 'https:' || (allowLocalHttp && privateHost && url.protocol === 'http:')) &&
        url.pathname === '/' && !url.username && !url.password && !url.search && !url.hash) {
      return url.origin;
    }
  } catch {
    // Report configuration errors through the same UI as other login errors.
  }
  throw new AuthError('config');
}

export class RemoteDataSource implements AuthDataSource {
  readonly supportsUsername = true;
  private readonly origin: string | undefined;
  private readonly fetch: Fetch;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: Fetch, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  login(credentials: Credentials, signal: AbortSignal) {
    return this.request('/api/v1/auth/login', 'POST', 10_000, {
      signal, body: { login_identifier: credentials.phone, password: credentials.password },
    });
  }

  refresh(refreshToken: string, signal: AbortSignal) {
    return this.request('/api/v1/auth/refresh-token', 'POST', 10_000, {
      signal, body: { refresh_token: refreshToken },
    });
  }

  logout(token: string, refreshToken?: string) {
    return this.request('/api/v1/auth/logout', 'POST', 3_000, {
      token, ...(refreshToken ? { body: { refresh_token: refreshToken } } : {}),
    });
  }

  profile(token: string, signal: AbortSignal) {
    return this.request('/api/v1/profile/person', 'GET', 10_000, { signal, token });
  }

  private async request(
    path: string,
    method: 'GET' | 'POST',
    timeoutMs: number,
    options: { signal?: AbortSignal; body?: object; token?: string },
  ): Promise<Reply> {
    const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
    return requestApi(this.fetch, url, timeoutMs, { ...options, method });
  }
}

export async function requestApi(fetch: Fetch, url: string, timeoutMs: number, options: {
  method: HttpMethod;
  signal?: AbortSignal;
  body?: object;
  token?: string;
}): Promise<Reply> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  options.signal?.addEventListener('abort', abort);
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    abort();
  }, timeoutMs);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.body) headers['Content-Type'] = 'application/json';
    if (controller.signal.aborted) throw new AuthError('network');
    const response = await fetch(url, {
      method: options.method,
      headers,
      body: options.body && JSON.stringify(options.body),
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
    });
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw error;
      // The repository maps the HTTP status even when a proxy sends an invalid body.
    }
    if (controller.signal.aborted) throw new AuthError('network');
    return { status: response.status, body };
  } catch {
    throw new AuthError(timedOut ? 'timeout' : 'network');
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abort);
  }
}
