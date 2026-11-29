import { phonePattern } from '../auth/contracts.ts';
import { AuthError } from '../auth/issues.ts';
import { mockFailure, mockOk, mockReply } from '../auth/mock.ts';
import type { MockDataSource } from '../auth/mock.ts';
import { isGender, otpPattern, signupPhone, utf8Length } from './contracts.ts';
import type {
  ChangePasswordRequest, ForgotPasswordRequest, RecoverySource, ResetPasswordRequest, SignupRequest,
} from './contracts.ts';

const otpLifetime = 5 * 60 * 1000;
const otpError = () => mockFailure(400, '2003', 'Mã xác thực không hợp lệ hoặc đã hết hạn');
const mismatch = () => mockFailure(400, '2003', 'Mật khẩu mới và mật khẩu xác nhận không khớp');
const missingAccount = () => mockFailure(404, '3007');
const expiredSession = () => mockFailure(401, '3002');
const otpFor = (sequence: number) => String((12_345 + sequence) % 1_000_000).padStart(6, '0');

type Challenge = { sequence: number; expiresAt: number };

export class MockRecoverySource implements RecoverySource {
  private sequence = 0;
  private readonly challenges = new Map<number, Challenge>();
  private readonly auth: MockDataSource;
  private readonly scenario: string;
  private readonly now: () => number;

  constructor(auth: MockDataSource, scenario = 'happy', now = Date.now) {
    this.auth = auth;
    this.scenario = scenario;
    this.now = now;
  }

  qaCode = (phone: string) => {
    const account = this.auth.accountForPhone(phone);
    const challenge = account && this.challenges.get(account.id);
    return challenge ? otpFor(challenge.sequence) : undefined;
  };

  forgot(input: ForgotPasswordRequest, signal: AbortSignal) {
    return mockReply(this.scenario, () => {
      if (!input.phone.trim()) return mockFailure(400, '2001');
      if (!phonePattern.test(input.phone)) return mockFailure(400, '2004');
      const account = this.auth.accountForPhone(input.phone);
      if (!account) return missingAccount();
      this.challenges.set(account.id, { sequence: this.sequence++, expiresAt: this.now() + otpLifetime });
      return mockOk();
    }, signal);
  }

  reset(input: ResetPasswordRequest, signal: AbortSignal) {
    return mockReply(this.scenario, async () => {
      if (![input.phone, input.reset_token, input.new_password, input.confirm_password].every((value) => value.trim())) {
        return mockFailure(400, '2001');
      }
      if (!phonePattern.test(input.phone)) return mockFailure(400, '2004');
      const account = this.auth.accountForPhone(input.phone);
      if (!account) return missingAccount();
      const challenge = this.challenges.get(account.id);
      if (!challenge || this.now() >= challenge.expiresAt || !otpPattern.test(input.reset_token) ||
          input.reset_token !== otpFor(challenge.sequence)) return otpError();
      if (input.new_password !== input.confirm_password) return mismatch();

      const version = this.auth.version(account.id);
      const changed = await this.auth.replacePassword(account.id, input.new_password, () => {
        if (signal.aborted) throw new AuthError('network');
        if (this.challenges.get(account.id) !== challenge || this.now() >= challenge.expiresAt ||
            this.auth.version(account.id) !== version) return false;
        this.challenges.delete(account.id);
        return true;
      });
      return changed ? mockOk({}) : otpError();
    }, signal);
  }

  change(input: ChangePasswordRequest, token: string, signal: AbortSignal) {
    return mockReply(this.scenario, async () => {
      const account = this.auth.accountForToken(token);
      if (!account) return expiredSession();
      if (![input.current_password, input.new_password, input.confirm_password].every((value) => value.trim())) {
        return mockFailure(400, '2001');
      }
      if (!await this.auth.passwordMatches(account.id, input.current_password)) return mockFailure(401, '3008');
      if (input.new_password !== input.confirm_password) return mismatch();
      const changed = await this.auth.replacePassword(account.id, input.new_password, () => {
        if (signal.aborted) throw new AuthError('network');
        return this.auth.accountForToken(token) === account;
      });
      return changed ? mockOk() : expiredSession();
    }, signal);
  }

  signup(input: SignupRequest, signal: AbortSignal) {
    return mockReply(this.scenario, async () => {
      if (![input.full_name, input.phone, input.password].every((value) => value.trim())) {
        return mockFailure(400, '2001');
      }
      if (!phonePattern.test(input.phone)) return mockFailure(400, '2004');
      if (input.full_name.trim().length > 150 || input.password.length < 6 || utf8Length(input.password) > 72 ||
          (input.gender !== undefined && !isGender(input.gender)) ||
          (input.year_of_birth !== undefined && (!Number.isInteger(input.year_of_birth) ||
            input.year_of_birth < 1 || input.year_of_birth > new Date(this.now()).getFullYear()))) {
        return mockFailure(400, '2003');
      }
      const account = await this.auth.createPatient(signupPhone(input.phone), input.full_name.trim(), input.password, signal);
      if (!account) return mockFailure(409, '3006');
      return {
        status: 201,
        body: {
          code: '1001', message: 'Thành công',
          data: {
            user_id: account.id, full_name: account.name, phone: account.phone, gender: input.gender ?? null,
            role_id: account.roleId, created_at: new Date(this.now()).toISOString(), is_active: 1,
          },
        },
      };
    }, signal);
  }
}
