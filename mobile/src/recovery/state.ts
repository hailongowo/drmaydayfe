import { phonePattern } from '../auth/contracts.ts';
import { AuthError } from '../auth/issues.ts';
import type { AuthSession } from '../auth/session.ts';
import { isGender, otpPattern, signupPhone, utf8Length } from './contracts.ts';
import type { Gender, NewPassword } from './contracts.ts';
import { RecoveryError } from './repository.ts';
import type { RecoveryIssue, RecoveryRepository } from './repository.ts';

type Screen = 'forgot' | 'reset' | 'signup' | 'change';
type Field = 'phone' | 'username' | 'name' | 'year' | 'otp' | 'current' | 'password' | 'confirm';
type FieldErrors = Partial<Record<Field, string>>;
type Notice = 'reset' | 'change' | 'unconfirmed' | 'signupUnconfirmed' | { signupPhone: string };
type Snapshot = {
  screen?: Screen;
  phone?: string;
  qaCode?: string;
  codeVersion?: number;
  pending?: Screen;
  errors?: FieldErrors;
  feedback?: string;
  unconfirmed?: boolean;
  notice?: Notice;
};

const checkInput = 'Kiểm tra mã xác nhận và hai lần nhập mật khẩu.';
const unconfirmed = 'Chưa xác nhận kết quả. Khi có mạng, hãy về Đăng nhập để kiểm tra mật khẩu.';
const signupUnconfirmed = 'Chưa xác nhận đã tạo tài khoản. Khi có mạng, hãy đăng nhập bằng số điện thoại đã đăng ký (bắt đầu bằng 0).';

const feedback: Record<RecoveryIssue, string> = {
  required: 'Nhập đầy đủ thông tin bắt buộc.',
  phoneFormat: 'Số điện thoại không hợp lệ.',
  invalid: 'Kiểm tra dữ liệu đã nhập.',
  otp: 'Mã xác thực sai hoặc đã hết hạn. Bạn có thể yêu cầu mã mới.',
  mismatch: 'Mật khẩu xác nhận chưa khớp.',
  currentPassword: 'Mật khẩu hiện tại không chính xác.',
  expired: 'Phiên đã hết hạn. Vui lòng đăng nhập lại.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  accountMissing: 'Không tìm thấy tài khoản.',
  missing: 'Không tìm thấy thông tin.',
  duplicate: 'Số điện thoại hoặc tên đăng nhập đã được sử dụng.',
  rateLimited: 'Máy chủ yêu cầu chờ trước khi thử lại.',
  server: 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại.',
  data: 'Không đọc được phản hồi của dịch vụ.',
};

function passwordErrors(input: NewPassword): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.new_password.trim()) errors.password = 'Nhập mật khẩu mới.';
  if (!input.confirm_password.trim() || input.new_password !== input.confirm_password) errors.confirm = checkInput;
  return errors;
}

function phoneError(phone: string) {
  if (!phone) return 'Nhập số điện thoại.';
  if (!phonePattern.test(phone)) return feedback.phoneFormat;
}

type ChangeScope = NonNullable<ReturnType<AuthSession['passwordChangeScope']>>;
type Session = Pick<AuthSession, 'getSnapshot' | 'subscribe' | 'open' | 'back' | 'publicRecoveryScope' | 'passwordChangeScope'>;

export class RecoveryFlow {
  private state: Snapshot = {};
  private readonly listeners = new Set<() => void>();
  private current?: () => boolean;
  private changeScope?: ChangeScope;
  private request?: AbortController;
  private readonly session: Session;
  private readonly repository: RecoveryRepository;
  private readonly qaCode?: (phone: string) => string | undefined;
  private readonly now: () => number;

  constructor(
    session: Session,
    repository: RecoveryRepository,
    qaCode?: (phone: string) => string | undefined,
    now = Date.now,
  ) {
    this.session = session;
    this.repository = repository;
    this.qaCode = qaCode;
    this.now = now;
    session.subscribe(() => {
      const auth = session.getSnapshot();
      if (this.current && !this.current()) {
        this.clear();
      } else if (this.state.notice && (auth.phase === 'private' ||
          (auth.phase === 'public' && auth.pending === 'login'))) {
        this.update({});
      }
    });
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  get signupAvailable() {
    return this.repository.signupAvailable;
  }

  get signupTitle() {
    return 'Đăng ký bệnh nhân';
  }

  open(screen: 'forgot' | 'signup' | 'change') {
    if (this.state.screen || (screen === 'signup' && !this.signupAvailable)) return;
    if (screen === 'change') {
      this.session.open('change-password');
      this.changeScope = this.session.passwordChangeScope();
      if (!this.changeScope) return;
      this.current = this.changeScope.current;
    } else {
      const current = this.session.publicRecoveryScope();
      if (!current()) return;
      this.current = current;
    }
    this.update({ screen });
  }

  back = () => {
    if (this.request) return;
    if (this.state.unconfirmed) {
      return this.finish(this.state.screen === 'signup' ? 'signupUnconfirmed' : 'unconfirmed');
    }
    if (this.state.screen === 'reset') {
      this.update({ screen: 'forgot', phone: this.state.phone });
      return;
    }
    const change = this.state.screen === 'change';
    this.clear();
    if (change) this.session.back();
  };

  async forgot(rawPhone: string) {
    if (this.state.screen !== 'forgot' && this.state.screen !== 'reset') return;
    const phone = (this.state.screen === 'reset' ? this.state.phone ?? rawPhone : rawPhone).trim();
    const error = phoneError(phone);
    const normalized = signupPhone(phone);
    await this.run('forgot', error ? { phone: error } : {}, async (signal) => {
      await this.repository.forgot({ phone: normalized }, signal);
      return () => this.update({
        screen: 'reset', phone: normalized, qaCode: this.qaCode?.(normalized), codeVersion: (this.state.codeVersion ?? 0) + 1,
      });
    }, normalized);
  }

  async reset(input: NewPassword & { reset_token: string }) {
    const { screen, phone } = this.state;
    if (screen !== 'reset' || !phone) return;
    const errors = passwordErrors(input);
    if (!otpPattern.test(input.reset_token)) errors.otp = checkInput;
    await this.run('reset', errors, async (signal) => {
      await this.repository.reset({ phone, ...input }, signal);
      return () => this.finish('reset');
    });
  }

  async change(input: NewPassword & { current_password: string }) {
    const scope = this.changeScope;
    if (this.state.screen !== 'change' || !scope) return;
    const errors = passwordErrors(input);
    if (!input.current_password.trim()) errors.current = 'Nhập mật khẩu hiện tại.';
    await this.run('change', errors, async (signal) => {
      await scope.send((token) => this.repository.change(input, token, signal), signal);
      return () => this.finish('change');
    });
  }

  async signup(fields: { username?: string; confirm?: string; name: string; phone: string; password: string; year: string; gender?: Gender }) {
    if (this.state.screen !== 'signup') return;
    const full_name = fields.name.trim();
    const phone = fields.phone.trim();
    const year = fields.year.trim();
    const year_of_birth = year ? Number(year) : undefined;
    const errors: FieldErrors = {};
    const username = fields.username?.trim();
    if (fields.username !== undefined && (!username || username.length > 100)) errors.username = 'Nhập tên đăng nhập từ 1 đến 100 ký tự.';
    if (fields.confirm !== undefined && fields.confirm !== fields.password) errors.confirm = 'Mật khẩu xác nhận không khớp.';
    if (!full_name) errors.name = 'Nhập họ và tên.';
    else if (full_name.length > 150) errors.name = 'Nhập họ và tên tối đa 150 ký tự.';
    const error = phoneError(phone);
    if (error) errors.phone = error;
    if (!fields.password.trim() || fields.password.length < 8) errors.password = 'Nhập mật khẩu ít nhất 8 ký tự.';
    else if (utf8Length(fields.password) > 72) {
      errors.password = 'Mật khẩu vượt quá độ dài cho phép.';
    }
    if (year_of_birth !== undefined && (!/^[0-9]{4}$/.test(year) ||
        year_of_birth < 1 || year_of_birth > new Date(this.now()).getFullYear())) {
      errors.year = 'Nhập năm sinh hợp lệ.';
    }
    await this.run('signup', errors, async (signal) => {
      const receipt = await this.repository.signup({
        full_name, phone: signupPhone(phone), password: fields.password,
        ...(username ? { username, confirm_password: fields.confirm } : {}),
        ...(year_of_birth !== undefined ? { year_of_birth } : {}),
        ...(isGender(fields.gender) ? { gender: fields.gender } : {}),
      }, signal);
      return () => this.finish({ signupPhone: receipt.phone });
    });
  }

  private async run(
    operation: Screen,
    errors: FieldErrors,
    send: (signal: AbortSignal) => Promise<() => void | Promise<void>>,
    requestedPhone?: string,
  ) {
    if (!this.current?.() || this.request || this.state.unconfirmed) return;
    if (Object.keys(errors).length) {
      this.update({ ...this.state, errors, feedback: undefined });
      return;
    }
    if (!this.session.getSnapshot().online) return;
    const request = new AbortController();
    this.request = request;
    this.update({ ...this.state, pending: operation, errors: undefined, feedback: undefined });
    try {
      const apply = await send(request.signal);
      if (this.request === request && this.current?.()) await apply();
    } catch (error) {
      if (this.request === request && this.current?.()) this.fail(error, requestedPhone);
    } finally {
      if (this.request === request) {
        this.request = undefined;
        this.update({ ...this.state, pending: undefined });
      }
    }
  }

  private fail(error: unknown, requestedPhone?: string) {
    if (error instanceof RecoveryError) {
      if (error.issue === 'expired' && this.changeScope) {
        const scope = this.changeScope;
        this.clear();
        void scope.close('expired');
        return;
      }
      if (error.unconfirmed) {
        this.uncertain(requestedPhone, feedback.data);
        return;
      }
      const field = {
        phoneFormat: 'phone', otp: 'otp', mismatch: 'confirm', currentPassword: 'current', duplicate: 'phone',
      } as const;
      const candidate = error.issue in field ? field[error.issue as keyof typeof field] : undefined;
      const target = candidate === 'phone' && this.state.screen === 'reset' ? undefined : candidate;
      const text = feedback[error.issue];
      this.update({ ...this.state, errors: target ? { [target]: text } : undefined, feedback: target ? undefined : text });
      return;
    }
    if (error instanceof AuthError && (error.issue === 'offline' || error.issue === 'config')) {
      this.update({ ...this.state, feedback: error.message });
      return;
    }
    this.uncertain(requestedPhone);
  }

  private uncertain(requestedPhone?: string, prefix?: string) {
    const message = requestedPhone
      ? 'Chưa xác nhận SMS đã gửi. Kiểm tra tin nhắn hoặc chủ động yêu cầu mã mới khi có mạng.'
      : this.state.screen === 'signup' ? signupUnconfirmed : unconfirmed;
    this.update({
      ...this.state,
      ...(requestedPhone ? { screen: 'reset', phone: requestedPhone, qaCode: this.qaCode?.(requestedPhone) } : {}),
      feedback: prefix ? `${prefix} ${message}` : message,
      unconfirmed: !requestedPhone,
    });
  }

  private finish(notice: Notice) {
    const scope = this.changeScope;
    this.clear({ notice });
    return scope?.close();
  }

  private clear(state: Snapshot = {}) {
    this.current = undefined;
    this.changeScope = undefined;
    this.request?.abort();
    this.request = undefined;
    this.update(state);
  }

  private update(state: Snapshot) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
