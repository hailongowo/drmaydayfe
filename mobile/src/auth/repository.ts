import { isId, isObject, phonePattern } from './contracts.ts';
import type { AuthDataSource, Credentials, LoginResult, Profile, Reply } from './contracts.ts';
import { AuthError } from './issues.ts';
import type { Issue } from './issues.ts';

type Operation = 'login' | 'logout' | 'profile';

function failure(status: number, code: string, operation: Operation): Issue {
  if (status === 429 || code === '1006') return 'rateLimited';
  if (status === 401 && ['3001', '3002', '3003'].includes(code)) return 'expired';
  if (operation === 'login') {
    if (code === '1001') return 'formValidation';
    if (code === '1007' || code === '3007' || code === '3008') return 'credentials';
    if (status === 400 && code === '2004') return 'phoneFormat';
    if (status === 400 && ['2001', '2002', '2003'].includes(code)) return 'formValidation';
  }
  if (status === 401) return operation === 'login' ? 'credentials' : 'expired';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'missing';
  if (status >= 500 || code === '9999') return 'server';
  return 'data';
}

function readReply({ status, body }: Reply, operation: Operation): unknown {
  // Preserve HTTP authorization failures even if a gateway responds with a non-JSON body.
  const code = isObject(body) && typeof body.code === 'string' ? body.code : '';
  if (status !== 200 || code !== '1000') throw new AuthError(failure(status, code, operation), status, code);
  if (!isObject(body) || typeof body.message !== 'string') throw new AuthError('data');
  return body.data;
}

export class AuthRepository {
  private readonly source: AuthDataSource;

  constructor(source: AuthDataSource) {
    this.source = source;
  }

  get supportsUsername() {
    return this.source.supportsUsername === true;
  }

  async login(credentials: Credentials, signal: AbortSignal): Promise<LoginResult> {
    const data = readReply(await this.source.login(credentials, signal), 'login');
    return this.parseLogin(data);
  }

  async refresh(refreshToken: string, signal: AbortSignal): Promise<LoginResult> {
    if (!this.source.refresh) throw new AuthError('expired');
    const data = readReply(await this.source.refresh(refreshToken, signal), 'profile');
    const result = this.parseLogin(data);
    if (!result.refreshToken) throw new AuthError('data');
    return result;
  }

  private parseLogin(data: unknown): LoginResult {
    if (!isObject(data)) throw new AuthError('data');
    const token = data.access_token ?? data.token;
    const user = data.user ?? data.user_info;
    if (typeof token !== 'string' || !isObject(user)) throw new AuthError('data');
    const { user_id, full_name, role_id, username } = user;
    const rawPhone = user.phone_number ?? user.phone;
    const phone = typeof rawPhone === 'string' && phonePattern.test(rawPhone) ? rawPhone : undefined;
    const loginName = this.supportsUsername && typeof username === 'string' && username.trim() ? username : undefined;
    if (!isId(user_id) || typeof full_name !== 'string' || !full_name.trim() ||
        (!phone && !loginName) || !isId(role_id)) {
      throw new AuthError('data');
    }
    return { token, ...(typeof data.refresh_token === 'string' && data.refresh_token
      ? { refreshToken: data.refresh_token } : {}), user: { accountId: user_id, fullName: full_name, ...(phone && { phone }),
      ...(loginName && { username: loginName }), roleId: role_id } };
  }

  async logout(token: string, refreshToken?: string): Promise<void> {
    readReply(await this.source.logout(token, refreshToken), 'logout');
  }

  async profile(token: string, signal: AbortSignal): Promise<Profile> {
    const data = readReply(await this.source.profile(token, signal), 'profile');
    if (!isObject(data) || !isId(data.person_id) || typeof data.full_name !== 'string' ||
        !data.full_name.trim()) {
      throw new AuthError('data');
    }
    return { personId: data.person_id, fullName: data.full_name };
  }
}
