import type { AuthSession } from '../auth/session.ts';
import type { Owner } from '../profile/contracts.ts';
import { conditions, redFlags } from './questions.ts';
import type { exposures, historyOptions, lesionDurationOptions, manifestationOptions, repeatOptions } from './questions.ts';
import { complete, incompleteFlags, ScreeningError } from './repository.ts';
import type { FlagKey, Flags, ScreeningRepository } from './repository.ts';

type Session = Pick<AuthSession, 'getSnapshot' | 'subscribe' | 'check'>;
type Branch = 'A' | 'B';
export type Identity = Partial<Record<'his' | 'name' | 'year' | 'gender' | 'phone' | 'size' | 'occupation', string>>;
type Duration = {
  weeks?: string;
  manifestation?: typeof manifestationOptions[number];
  lesionDuration?: typeof lesionDurationOptions[number];
};
type Condition = typeof conditions[number];
type History = typeof historyOptions[number];
export type Risk = Partial<Record<typeof exposures[number][0], string>> & {
  repeat?: typeof repeatOptions[number];
  history?: History;
  historyDetail?: string;
  conditions?: Condition[];
};

type Receipt = 'pending' | 'accepted' | 'unknown' | ScreeningError;
type ScreeningMode = 'mock' | 'remote';
type Screening = { step: 'flags' | 'warning'; flags: Flags; error?: string; receipt?: Receipt };
type Patient = { identity: Identity; duration: Duration; risk: Risk; error?: string };
type Snapshot = Screening | { step: 'result'; saved: boolean; linking?: boolean; linked?: boolean; failed?: boolean } | { step: 'closed' | 'login' | 'denied' } |
  (Patient & { step: 'identity' | 'duration' }) |
  (Patient & { step: 'risk'; branch: Branch }) | { step: 'handoff'; branch: Branch };

function blankFlags(flag?: FlagKey): Record<FlagKey, boolean> {
  return Object.fromEntries(redFlags.map(([key]) => [key, key === flag])) as Record<FlagKey, boolean>;
}

export function triageEnabled(source: string, optIn?: string): boolean {
  return source === 'remote' || (source === 'mock' && optIn === '1');
}

export function branchFor(input?: string): Branch | undefined {
  const value = input?.trim();
  if (!value || !/^\d+(?:[.,]\d+)?$/.test(value)) return;
  const weeks = Number(value.replace(',', '.'));
  if (Number.isFinite(weeks)) {
    // Compare the integer part so a decimal just below six cannot round up to six.
    return Number(value.split(/[.,]/)[0]) < 6 ? 'A' : 'B';
  }
}

export function screeningMessage(issue: ScreeningError, mode: ScreeningMode): string {
  if (mode === 'remote') {
    if (issue.status === 400) return incompleteFlags;
    if (issue.kind === 'data') return 'Không đọc được kết quả sàng lọc. Vui lòng thử lại.';
    return 'Không lưu được sàng lọc. Vui lòng thử lại khi có kết nối.';
  }
  if (issue.kind === 'offline') return 'Cần kết nối để chạy fixture QA.';
  if (issue.kind === 'data') return 'Không đọc được phản hồi mô phỏng. Cần đối soát trước khi gửi lại.';
  switch (issue.status) {
    case 400: return incompleteFlags;
    case 401: return 'Fixture QA trả lỗi phiên.';
    case 403: return 'Fixture QA trả lỗi quyền.';
    case 404: return 'Không tìm thấy dữ liệu mô phỏng.';
    default: return 'Dịch vụ mô phỏng tạm thời gián đoạn.';
  }
}

export function canSubmitScreening(receipt: Receipt | undefined, mode: ScreeningMode) {
  if (mode === 'remote') return receipt !== 'accepted' && receipt !== 'pending';
  return receipt === undefined || (receipt instanceof ScreeningError && receipt.kind !== 'data');
}

export type TriageHandoff = { branch: Branch; duration: Duration; risk: Risk };

export class TriageFlow {
  private state: Snapshot = { step: 'closed' };
  private owner?: Owner;
  private request?: AbortController;
  private applicationSession?: string;
  private savedId?: string;
  private call?: { phone: string; at: string };
  private readonly actions?: ReturnType<typeof import('./remote.ts').redAlertActions>;
  private lastHandoff?: TriageHandoff;
  private handoffIdentity?: Identity;
  private readonly listeners = new Set<() => void>();
  private readonly session: Session;
  private readonly repository: ScreeningRepository;
  private readonly newId: () => string;
  readonly mode: ScreeningMode;

  constructor(session: Session, repository: ScreeningRepository, newId: () => string, mode: ScreeningMode = 'mock', actions?: TriageFlow['actions']) {
    this.actions = actions;
    this.session = session;
    this.repository = repository;
    this.newId = newId;
    this.mode = mode;
    session.subscribe(() => this.sync());
  }

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(state: Snapshot) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }

  private sync() {
    const session = this.session.getSnapshot();
    if (this.state.step === 'closed') return;
    if (session.phase === 'private') {
      if (this.state.step === 'login' && session.account.role === 'benh_nhan' && session.route === 'home') {
        this.identify(session.account);
      } else if (session.account !== this.owner || session.route !== 'home') {
        this.close();
      }
    } else if (this.owner || (session.phase === 'public' && (session.pending === 'cleanup' || session.cleanupFailed))) {
      this.close();
    }
    if (!session.online && this.request && (this.state.step === 'flags' || this.state.step === 'warning')) {
      this.cancelScreening(this.mode === 'remote');
      this.update({ ...this.state, receipt: 'unknown' });
    }
  }

  getHandoffContext(): TriageHandoff | undefined {
    return this.state.step === 'handoff' ? this.lastHandoff : undefined;
  }

  captureHandoff() {
    const handoff = this.getHandoffContext();
    const owner = this.owner;
    const identity = this.handoffIdentity;
    if (!handoff || !owner) return;
    return () => {
      const session = this.session.getSnapshot();
      if (session.phase !== 'private' || session.account !== owner || session.route !== 'home' ||
          !this.session.check() || this.state.step !== 'closed') return;
      this.owner = owner;
      this.lastHandoff = handoff;
      this.handoffIdentity = identity;
      this.update({ step: 'handoff', branch: handoff.branch });
    };
  }

  start() {
    const session = this.session.getSnapshot();
    if (this.state.step !== 'closed') return;
    if (session.phase === 'private') {
      if (session.route !== 'home' || session.account.role !== 'benh_nhan' || !this.session.check()) return;
      this.owner = session.account;
    } else if (session.phase !== 'public' || session.pending || session.cleanupFailed) return;
    this.savedId = undefined;
    this.call = undefined;
    this.lastHandoff = undefined;
    this.handoffIdentity = undefined;
    this.update({ step: 'flags', flags: {} });
  }

  private cancelScreening(keepSession = false) {
    this.request?.abort();
    this.request = undefined;
    if (!keepSession) this.applicationSession = undefined;
  }

  close = () => {
    this.savedId = undefined;
    this.call = undefined;
    this.cancelScreening();
    this.owner = undefined;
    this.lastHandoff = undefined;
    this.handoffIdentity = undefined;
    this.update({ step: 'closed' });
  };

  back = () => {
    const state = this.state;
    if (state.step === 'result' || state.step === 'warning' || state.step === 'flags' || state.step === 'denied') {
      this.close();
    } else if (state.step === 'login') {
      this.update({ step: 'flags', flags: blankFlags() });
    } else if (state.step === 'identity') {
      this.close();
    } else if (this.session.check()) {
      if (state.step === 'handoff' && this.lastHandoff) {
        const { branch, duration, risk } = this.lastHandoff;
        const identity = this.handoffIdentity ?? {};
        this.lastHandoff = undefined;
        this.handoffIdentity = undefined;
        this.update({ step: 'risk', branch, duration, risk, identity });
      } else if (state.step === 'risk') {
        this.update({ ...state, step: 'duration', error: undefined });
      } else if (state.step === 'duration') {
        this.update({ ...state, step: 'identity', error: undefined });
      }
    }
  };

  selectFlag(key: FlagKey) {
    const state = this.state;
    if (state.step !== 'flags') return;
    this.cancelScreening();
    this.update({ step: 'warning', flags: { [key]: true } });
    if (this.mode === 'remote' && this.session.getSnapshot().online) void this.submitScreening();
  }

  confirmNone() {
    const state = this.state;
    if (state.step === 'flags') this.update({ ...state, flags: blankFlags(), error: undefined });
  }

  continueScreening() {
    const state = this.state;
    if (state.step !== 'flags') return;
    if (!complete(state.flags)) {
      this.update({ ...state, error: incompleteFlags });
      return;
    }
    const session = this.session.getSnapshot();
    if (this.mode === 'remote' && session.online && state.receipt !== 'accepted') {
      void this.submitScreening();
      return;
    }
    this.cancelScreening();
    if (session.phase === 'private' && this.owner === session.account && this.session.check()) {
      this.identify(session.account);
    } else if (session.phase === 'public') this.update({ step: 'login' });
  }

  async submitScreening() {
    const state = this.state;
    if (state.step !== 'flags' && state.step !== 'warning') return;
    if (!canSubmitScreening(state.receipt, this.mode) || this.request) return;
    if (state.step === 'flags' && !complete(state.flags)) {
      this.update({ ...state, error: incompleteFlags });
      return;
    }
    if (!this.session.getSnapshot().online) {
      this.update({ ...state, receipt: new ScreeningError('offline') });
      return;
    }
    const request = new AbortController();
    this.request = request;
    // The warning screen stops at the first selected flag.
    const flags = blankFlags(redFlags.find(([key]) => state.flags[key] === true)?.[0]);
    const id = this.applicationSession ??= this.newId();
    this.update({ ...state, receipt: 'pending' });
    try {
      const receipt = await this.repository.submit(flags, id, request.signal);
      if (receipt.flagged !== (state.step === 'warning')) throw new ScreeningError('data');
      if (this.request !== request) return;
      this.savedId = id;
      this.flushCall();
      if (this.finishSubmission(request, 'accepted') && this.mode === 'remote' && state.step === 'flags') {
        this.continueScreening();
      }
    } catch (error) {
      const receipt = error instanceof ScreeningError && error.kind !== 'unknown' ? error : 'unknown';
      this.finishSubmission(request, receipt);
    }
  }

  private finishSubmission(request: AbortController, receipt: Receipt) {
    const state = this.state;
    if (this.request !== request || (state.step !== 'flags' && state.step !== 'warning')) return false;
    this.request = undefined;
    this.update({ ...state, receipt });
    return true;
  }

  get canReadHistory() {
    return Boolean(this.actions && this.owner && this.state.step === 'flags');
  }

  history(signal: AbortSignal) {
    if (!this.canReadHistory || !this.actions) throw new ScreeningError('offline');
    return this.actions.history(signal);
  }

  emergencyPhone(signal: AbortSignal) {
    return this.actions?.config(signal);
  }

  noteCall(phone: string) {
    if (!this.actions || this.state.step !== 'warning') return;
    this.call = { phone, at: new Date().toISOString() };
    this.flushCall();
  }

  private flushCall() {
    if (!this.actions || !this.savedId || !this.call) return;
    const { phone, at } = this.call;
    this.call = undefined;
    // Recording the button press must never delay opening the dialer.
    void this.actions.call(this.savedId, phone, at).catch(() => undefined);
  }

  async attach() {
    const state = this.state;
    if (!this.actions || !this.savedId || state.step !== 'result' || state.linking || state.linked ||
        !this.session.check()) return;
    const request = this.request = new AbortController();
    this.update({ ...state, linking: true, failed: false });
    try {
      await this.actions.attach(this.savedId, request.signal);
      if (this.request === request) this.update({ ...state, linked: true, failed: false });
    } catch {
      if (this.request === request) this.update({ ...state, failed: true });
    } finally {
      if (this.request === request) this.request = undefined;
    }
  }

  private identify(owner: Owner) {
    this.owner = owner;
    if (this.mode === 'remote') {
      this.update({ step: 'result', saved: Boolean(this.savedId) });
      return;
    }
    this.update({ step: 'identity', identity: {}, duration: {}, risk: {} });
  }

  deny(owner: Owner) {
    const { step } = this.state;
    if (this.owner === owner && (step === 'identity' || step === 'duration' || step === 'risk' || step === 'handoff')) {
      this.lastHandoff = undefined;
      this.handoffIdentity = undefined;
      this.update({ step: 'denied' });
    }
  }

  editIdentity(key: keyof Identity, value: string) {
    const state = this.state;
    if (state.step === 'identity' && this.session.check()) {
      this.update({ ...state, identity: { ...state.identity, [key]: value } });
    }
  }

  continueIdentity(prefilled: Identity) {
    const state = this.state;
    if (state.step === 'identity' && this.session.check()) {
      this.update({ ...state, step: 'duration', identity: { ...prefilled, ...state.identity } });
    }
  }

  editDuration(patch: Duration) {
    const state = this.state;
    if (state.step === 'duration' && this.session.check()) {
      const duration = { ...state.duration, ...patch };
      if (duration.manifestation === 'Phù mạch') duration.lesionDuration = undefined;
      this.update({ ...state, duration, error: undefined });
    }
  }

  continueDuration() {
    const state = this.state;
    if (state.step !== 'duration' || !this.session.check()) return;
    const branch = branchFor(state.duration.weeks);
    if (!branch) {
      this.update({ ...state, error: 'Nhập thời gian khởi phát theo tuần.' });
      return;
    }
    this.update({ ...state, step: 'risk', branch });
  }

  editRisk(patch: Risk) {
    const state = this.state;
    if (state.step !== 'risk' || !this.session.check()) return;
    this.update({ ...state, risk: { ...state.risk, ...patch }, error: undefined });
  }

  selectHistory(history: History) {
    this.editRisk({ history, historyDetail: undefined });
  }

  toggleCondition(condition: Condition) {
    if (this.state.step !== 'risk') return;
    const previous = this.state.risk.conditions ?? [];
    const selected = previous.includes(condition) ? previous.filter((item) => item !== condition)
      : condition === 'Không có' ? [condition] : [...previous.filter((item) => item !== 'Không có'), condition];
    this.editRisk({ conditions: selected });
  }

  finish() {
    const state = this.state;
    if (state.step !== 'risk' || !this.session.check()) return;
    const { history, historyDetail } = state.risk;
    if (history && history !== 'Không' && !historyDetail?.trim()) {
      this.update({ ...state, error: 'Ghi rõ tác nhân theo câu trả lời đã chọn.' });
      return;
    }
    this.lastHandoff = {
      branch: state.branch,
      duration: { ...state.duration },
      risk: {
        ...state.risk,
        ...(state.risk.conditions ? { conditions: [...state.risk.conditions] } : {}),
      },
    };
    this.handoffIdentity = state.identity;
    this.update({ step: 'handoff', branch: state.branch });
  }
}
