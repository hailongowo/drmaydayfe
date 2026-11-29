import { apiOrigin, requestApi } from '../auth/remote.ts';
import type { ChangePasswordRequest, ForgotPasswordRequest, RecoverySource, ResetPasswordRequest, SignupRequest } from './contracts.ts';

type Fetch = Parameters<typeof requestApi>[0];

export class RemoteRecoverySource implements RecoverySource {
  private readonly origin: string | undefined;
  private readonly fetch: Fetch;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: Fetch, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  forgot(body: ForgotPasswordRequest, signal: AbortSignal) {
    return this.send('forgot-password', 'POST', body, signal);
  }

  reset(body: ResetPasswordRequest, signal: AbortSignal) {
    return this.send('reset-password', 'POST', body, signal);
  }

  change(body: ChangePasswordRequest, token: string, signal: AbortSignal) {
    return this.send('change-password', 'PUT', body, signal, token);
  }

  signup(body: SignupRequest, signal: AbortSignal) {
    return this.send('signup', 'POST', body, signal);
  }

  private send(path: string, method: 'POST' | 'PUT', body: object, signal: AbortSignal, token?: string) {
    const url = apiOrigin(this.origin, this.allowLocalHttp) + '/api/v1/auth/' + path;
    return requestApi(this.fetch, url, 10_000, { method, body, signal, token });
  }
}
