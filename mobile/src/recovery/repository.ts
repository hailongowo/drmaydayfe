import { isId, isObject, phonePattern } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { isGender, signupPhone } from './contracts.ts';
import type {
  ChangePasswordRequest, ForgotPasswordRequest, RecoverySource, ResetPasswordRequest, SignupReceipt, SignupRequest,
} from './contracts.ts';

type Operation = 'forgot' | 'reset' | 'change' | 'signup';

export type RecoveryIssue = 'required' | 'phoneFormat' | 'invalid' | 'otp' | 'mismatch' | 'currentPassword' |
  'expired' | 'forbidden' | 'accountMissing' | 'missing' | 'duplicate' | 'rateLimited' | 'server' | 'data';

export class RecoveryError extends Error {
  readonly issue: RecoveryIssue;
  readonly unconfirmed: boolean;

  constructor(issue: RecoveryIssue, unconfirmed = false) {
    super(issue);
    this.issue = issue;
    this.unconfirmed = unconfirmed;
  }
}

function issueFor(operation: Operation, status: number, code: string, message: unknown): RecoveryIssue {
  if (code === '1001') return 'invalid';
  if (code === '1005') return 'duplicate';
  if (code === '1007' && operation === 'change') return 'currentPassword';
  if (code === '1008') return 'otp';
  if (status === 401 && operation === 'change') return code === '3008' ? 'currentPassword' : 'expired';
  if (status === 403) return 'forbidden';
  if (status === 404) return code === '3007' ? 'accountMissing' : 'missing';
  if (status === 409 && code === '3006') return 'duplicate';
  if (status === 429) return 'rateLimited';
  if (status >= 500 || code === '9999') return 'server';
  if (status === 400) {
    if (code === '2001') return 'required';
    if (code === '2004') return 'phoneFormat';
    if (code === '2003') {
      if (typeof message === 'string' && message.includes('mật khẩu xác nhận không khớp')) return 'mismatch';
      if (operation === 'reset') return 'otp';
    }
    if (code === '2002' || code === '2003') return 'invalid';
  }
  return 'data';
}

function readReply({ status, body }: Reply, operation: Operation): unknown {
  const created = operation === 'signup';
  const code = isObject(body) && typeof body.code === 'string' ? body.code : '';
  const message = isObject(body) ? body.message : undefined;
  if (status !== (created ? 201 : 200) || code !== '1000' ||
      typeof message !== 'string' || !isObject(body)) {
    throw new RecoveryError(issueFor(operation, status, code, message), status >= 200 && status < 300);
  }
  return body.data;
}

function readVoid(data: unknown) {
  if (data != null) throw new RecoveryError('data', true);
}

export class RecoveryRepository {
  private readonly source: RecoverySource;
  private readonly signupOptIn: boolean;

  constructor(source: RecoverySource, signupOptIn = false) {
    this.source = source;
    this.signupOptIn = signupOptIn;
  }

  get signupAvailable() {
    return this.signupOptIn && this.source.signup !== undefined;
  }

  async forgot(input: ForgotPasswordRequest, signal: AbortSignal): Promise<void> {
    readVoid(readReply(await this.source.forgot(input, signal), 'forgot'));
  }

  async reset(input: ResetPasswordRequest, signal: AbortSignal): Promise<void> {
    const data = readReply(await this.source.reset(input, signal), 'reset');
    if (!isObject(data) || Object.keys(data).length !== 0) throw new RecoveryError('data', true);
  }

  async change(input: ChangePasswordRequest, token: string, signal: AbortSignal): Promise<void> {
    readVoid(readReply(await this.source.change(input, token, signal), 'change'));
  }

  async signup(input: SignupRequest, signal: AbortSignal): Promise<SignupReceipt> {
    if (!this.signupOptIn || !this.source.signup) throw new RecoveryError('forbidden');
    const data = readReply(await this.source.signup(input, signal), 'signup');
    if (!isObject(data)) throw new RecoveryError('data', true);
    if (input.username && isId(data.user_id) && isId(data.person_id) && data.is_active === true &&
        data.username === input.username && typeof data.full_name === 'string' &&
        data.phone_number === signupPhone(input.phone) && typeof data.created_at === 'string') {
      return { user_id: data.user_id, person_id: data.person_id, username: input.username,
        full_name: data.full_name, phone: data.phone_number, gender: input.gender ?? null,
        created_at: data.created_at, is_active: 1 };
    }
    const { user_id, full_name, phone, gender, role_id, created_at, is_active } = data;
    if (!isId(user_id) || typeof full_name !== 'string' || !full_name.trim() ||
        typeof phone !== 'string' || !phonePattern.test(phone) || phone !== signupPhone(input.phone) ||
        (gender != null && !isGender(gender)) || !isId(role_id) || is_active !== 1 ||
        typeof created_at !== 'string' || !/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(created_at) ||
        !Number.isFinite(Date.parse(created_at))) {
      throw new RecoveryError('data', true);
    }
    return { user_id, full_name, phone, gender: gender ?? null, role_id, created_at, is_active };
  }
}
