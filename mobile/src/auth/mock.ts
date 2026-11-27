import type { AuthDataSource, Credentials, Reply } from './contracts.ts';
import { phonePattern } from './contracts.ts';
import { AuthError } from './issues.ts';
import { readClaims } from './jwt.ts';

export const mockPassword = 'Demo-only-41';
export type MockAccount = { id: number; name: string; phone: string; role: string; roleId: number };
export const mockAccounts: readonly MockAccount[] = [
  { id: 41, name: 'Nguyễn An (QA)', phone: '0900000041', role: 'benh_nhan', roleId: 4 },
  { id: 42, name: 'Bác sĩ (QA)', phone: '0900000042', role: 'bac_si', roleId: 2 },
  { id: 43, name: 'Điều dưỡng (QA)', phone: '0900000043', role: 'dieu_duong', roleId: 3 },
  { id: 44, name: 'Quản trị viên (QA)', phone: '0900000044', role: 'admin', roleId: 1 },
  { id: 45, name: 'Bệnh nhân HIS (QA)', phone: '0900000045', role: 'benh_nhan', roleId: 4 },
];

const failures: Record<string, Reply> = {
  'bad-request': { status: 400, body: { code: '2003', message: 'Dữ liệu không hợp lệ' } },
  unauthorized: { status: 401, body: { code: '3002', message: 'Phiên hết hạn' } },
  forbidden: { status: 403, body: { code: '3106', message: 'Không có quyền' } },
  'not-found': { status: 404, body: { code: '2006', message: 'Không tìm thấy tài nguyên' } },
  'server-error': { status: 500, body: { code: '9999', message: 'Lỗi hệ thống nội bộ' } },
  malformed: { status: 200, body: { code: '1000', message: 'Thành công', data: [] } },
};

export const mockOk = (data?: unknown): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công', data } });
export const mockFailure = (status: number, code: string, message = 'Yêu cầu thất bại'): Reply =>
  ({ status, body: { code, message } });

export async function mockReply(scenario: string, operation: () => Reply | Promise<Reply>, signal?: AbortSignal) {
  if (scenario === 'offline-before') throw new AuthError('offline');
  await new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      reject(new AuthError('network'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, scenario === 'slow' ? 2_000 : 250);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort);
  });
  if (Object.hasOwn(failures, scenario)) return failures[scenario];
  const result = await operation();
  if (scenario === 'offline-after') throw new AuthError('network');
  return result;
}

async function digestPassword(value: string) {
  const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function encodeJson(value: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let encoded = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    encoded += alphabet[first >> 2] + alphabet[((first & 3) << 4) | (second >> 4)];
    if (index + 1 < bytes.length) encoded += alphabet[((second & 15) << 2) | (third >> 6)];
    if (index + 2 < bytes.length) encoded += alphabet[third & 63];
  }
  return encoded;
}

export class MockDataSource implements AuthDataSource {
  private nextId = 0;
  private nextAccountId = 46;
  private readonly retired = new Map<string, number>();
  private readonly accounts = new Map(mockAccounts.map((account) => [account.phone, account]));
  private readonly reservedIds = new Set<number>();
  private readonly credentials = new Map<number, string>();
  private readonly versions = new Map<number, number>();
  private readonly issued = new Map<string, { version: number; expiresAt: number }>();
  private readonly scenario: string;
  private readonly now: () => number;
  private readonly digest: (value: string) => Promise<string>;

  constructor(scenario = 'happy', now = Date.now, digest = digestPassword, additionalAccounts: readonly MockAccount[] = []) {
    for (const account of additionalAccounts) {
      this.accounts.set(account.phone, account);
      this.reservedIds.add(account.id);
    }
    this.scenario = scenario;
    this.now = now;
    this.digest = digest;
  }

  login(credentials: Credentials, signal: AbortSignal) {
    return this.reply(async () => {
      if (!phonePattern.test(credentials.phone)) return mockFailure(400, '2004');
      const account = this.accountForPhone(credentials.phone);
      if (!account) return mockFailure(404, '3007');
      const version = this.version(account.id);
      if (!await this.passwordMatches(account.id, credentials.password) || this.version(account.id) !== version) {
        return mockFailure(401, '3008');
      }
      if (signal.aborted) throw new AuthError('network');
      const iat = Math.floor(this.now() / 1000);
      const token = [
        encodeJson({ alg: 'HS256', typ: 'JWT' }),
        encodeJson({ sub: String(account.id), role: account.role, iat, exp: iat + 3600, jti: ++this.nextId }),
        'mock-signature',
      ].join('.');
      this.issued.set(token, { version, expiresAt: (iat + 3600) * 1000 });
      return mockOk({
        token,
        user_info: { user_id: account.id, full_name: account.name, phone: account.phone, role_id: account.roleId },
      });
    }, signal);
  }

  emailLogin(email: string, password: string, signal: AbortSignal) {
    return this.login({ phone: email === 'qa@example.invalid' ? mockAccounts[0].phone : '0900000000', password }, signal);
  }

  logout(token: string) {
    return this.reply(() => {
      const { exp } = this.mockPayload(token);
      if (exp <= this.now()) return mockFailure(401, '3002');
      this.retired.set(token, exp);
      return mockOk();
    });
  }

  profile(token: string, signal: AbortSignal) {
    return this.reply(() => {
      const account = this.accountForToken(token);
      return account ? mockOk({ person_id: account.id + 1_000, full_name: account.name }) : mockFailure(401, '3002');
    }, signal);
  }

  private mockPayload(token: string) {
    try {
      const claims = readClaims(token, this.now());
      return { sub: claims.subject, exp: claims.expiresAt };
    } catch {
      return { sub: '', exp: 0 };
    }
  }

  accountForPhone(phone: string) {
    return this.accounts.get(phone);
  }

  accountForToken(token: string) {
    const { sub, exp } = this.mockPayload(token);
    if (exp <= this.now() || this.retired.has(token)) return undefined;
    const account = Array.from(this.accounts.values()).find(({ id }) => String(id) === sub);
    const version = this.issued.get(token)?.version ?? 0;
    return account && version === this.version(account.id) ? account : undefined;
  }

  version(id: number) {
    return this.versions.get(id) ?? 0;
  }

  async passwordMatches(id: number, password: string) {
    const digest = this.credentials.get(id);
    return digest === undefined ? password === mockPassword : digest === await this.digest(`${id}:${password}`);
  }

  async replacePassword(id: number, password: string, canWrite: () => boolean) {
    const digest = await this.digest(`${id}:${password}`);
    if (!canWrite()) return false;
    this.credentials.set(id, digest);
    this.versions.set(id, this.version(id) + 1);
    return true;
  }

  async createPatient(phone: string, name: string, password: string, signal: AbortSignal) {
    while (this.reservedIds.has(this.nextAccountId)) this.nextAccountId++;
    const id = this.nextAccountId++;
    const digest = await this.digest(`${id}:${password}`);
    if (signal.aborted) throw new AuthError('network');
    if (this.accounts.has(phone)) return undefined;
    const account = { id, phone, name, role: 'benh_nhan', roleId: 4 };
    this.accounts.set(phone, account);
    this.credentials.set(id, digest);
    return account;
  }

  private reply(operation: () => Reply | Promise<Reply>, signal?: AbortSignal) {
    const now = this.now();
    for (const [token, expiresAt] of this.retired) {
      if (expiresAt <= now) this.retired.delete(token);
    }
    for (const [token, { expiresAt }] of this.issued) {
      if (expiresAt <= now) this.issued.delete(token);
    }
    return mockReply(this.scenario, operation, signal);
  }
}
