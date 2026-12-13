import { apiOrigin, requestApi } from '../auth/remote.ts';
import { signupPhone } from './contracts.ts';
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

  signup(input: SignupRequest, signal: AbortSignal) {
    return this.send('register', 'POST', {
      full_name: input.full_name, phone_number: input.phone, username: input.username,
      password: input.password, confirm_password: input.confirm_password,
      gender: input.gender === 'male' ? 'Nam' : input.gender === 'female' ? 'Nu' : undefined,
    }, signal);
  }

  forgot(body: ForgotPasswordRequest, signal: AbortSignal) {
    return this.send('forgot-password', 'POST', { phone_number: signupPhone(body.phone) }, signal);
  }

  reset(body: ResetPasswordRequest, signal: AbortSignal) {
    const { phone, ...password } = body;
    return this.send('reset-password', 'POST', { ...password, phone_number: signupPhone(phone) }, signal);
  }

  change(body: ChangePasswordRequest, token: string, signal: AbortSignal) {
    return this.send('change-password', 'PUT', body, signal, token);
  }
  private send(path: string, method: 'POST' | 'PUT', body: object, signal: AbortSignal, token?: string) {
    const url = apiOrigin(this.origin, this.allowLocalHttp) + '/api/v1/auth/' + path;
    return requestApi(this.fetch, url, 10_000, { method, body, signal, token });
  }
}
