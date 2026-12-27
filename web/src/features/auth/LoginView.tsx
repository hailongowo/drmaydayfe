import { type FormEvent, useEffect, useRef, useState } from 'react';

import { describeError, RequestError } from '@/core/http/decode';
import { RoleRejectedError } from '@/core/session/auth';
import { useSession } from '@/core/session/SessionContext';
import { BrandMark, LoginOverlay } from '@/features/shared/BrandMark';
import { Icon } from '@/features/shared/Icon';
import { EyeMorphIcon } from '@/features/shared/MorphingIcons';

type Mode = 'login' | 'forgot' | 'reset';
type LoginStatus = 'idle' | 'loading' | 'success';

const LOGIN_SUCCESS_HOLD_MS = 450;
const RESEND_COOLDOWN_SECONDS = 45;
const FORGOT_SENT_NOTICE =
  'Nếu số điện thoại đã được đăng ký, mã đặt lại mật khẩu đã được gửi. Vui lòng kiểm tra tin nhắn và nhập mã bên dưới.';

export function LoginView() {
  const { login, client, sessionExpired, sessionExpiredMessage, authNotice, clearAuthNotice } = useSession();
  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetPhone, setResetPhone] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resendLeft, setResendLeft] = useState(0);
  const [rateLimited, setRateLimited] = useState(false);
  const [status, setStatus] = useState<LoginStatus>('idle');
  const [shakeFields, setShakeFields] = useState<{ id?: boolean; pw?: boolean } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const errorRef = useRef<HTMLDivElement>(null);

  const busy = status !== 'idle';

  useEffect(() => {
    if (resendLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setResendLeft(cur => Math.max(0, cur - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendLeft]);

  function triggerShake(idMissing: boolean, pwMissing: boolean) {
    setShakeFields({ id: idMissing, pw: pwMissing });
    window.setTimeout(() => setShakeFields(null), 400);
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const idMissing = !identifier.trim();
    const pwMissing = !password;
    if (idMissing || pwMissing) {
      setError(
        idMissing && pwMissing
          ? 'Vui lòng nhập tên đăng nhập và mật khẩu.'
          : idMissing
            ? 'Vui lòng nhập tên đăng nhập hoặc số điện thoại.'
            : 'Vui lòng nhập mật khẩu.',
      );
      triggerShake(idMissing, pwMissing);
      return;
    }

    setStatus('loading');
    setError('');
    setNotice('');
    clearAuthNotice();
    try {
      await login(identifier, password, async () => {
        setStatus('success');
        await new Promise(resolve => window.setTimeout(resolve, LOGIN_SUCCESS_HOLD_MS));
      });
      setPassword('');
    } catch (err) {
      setStatus('idle');
      if (err instanceof RoleRejectedError) {
        setError(err.message);
      } else {
        setError(describeError(err, 'Thông tin đăng nhập chưa đúng. Hãy kiểm tra lại hoặc chọn Quên mật khẩu.'));
      }
      window.setTimeout(() => errorRef.current?.focus(), 0);
    }
  }

  async function requestResetCode(isResend = false) {
    if (busy || rateLimited || (isResend && resendLeft > 0)) return;
    const phone = resetPhone.trim();
    if (!/^0\d{9}$/.test(phone)) {
      setError('Vui lòng nhập số điện thoại 10 chữ số bắt đầu bằng 0.');
      return;
    }
    setStatus('loading');
    setError('');
    setNotice('');
    clearAuthNotice();
    try {
      await client.write('A02', { body: { phone_number: phone } }, () => undefined);
      setResetPhone(phone);
      setResendLeft(RESEND_COOLDOWN_SECONDS);
      setNotice(isResend ? `Đã gửi lại yêu cầu mã khôi phục. ${FORGOT_SENT_NOTICE}` : FORGOT_SENT_NOTICE);
      setMode('reset');
    } catch (err) {
      if (err instanceof RequestError && (err.code === '1006' || err.status === 429)) {
        setRateLimited(true);
        setError('Bạn đã vượt quá giới hạn 5 lần yêu cầu trong 15 phút. Vui lòng thử lại sau.');
      } else {
        setError(describeError(err, 'Không thể gửi yêu cầu khôi phục mật khẩu.'));
      }
    } finally {
      setStatus('idle');
    }
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    await requestResetCode(false);
  }

  function changeResetPhone() {
    if (busy) return;
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    setResendLeft(0);
    setError('');
    setNotice('');
    setMode('forgot');
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const phone = resetPhone.trim();
    const token = resetToken.trim();
    if (!/^0\d{9}$/.test(phone)) {
      setError('Số điện thoại không hợp lệ (cần 10 chữ số bắt đầu bằng 0).');
      return;
    }
    if (!token) {
      setError('Vui lòng nhập mã xác minh.');
      return;
    }
    if (!newPassword.trim() || newPassword.length < 8 || newPassword.length > 72) {
      setError('Mật khẩu mới phải từ 8 đến 72 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setStatus('loading');
    setError('');
    setNotice('');
    clearAuthNotice();
    try {
      await client.write(
        'A07',
        {
          body: {
            phone_number: phone,
            reset_token: token,
            new_password: newPassword,
            confirm_password: confirmPassword,
          },
        },
        () => ({}),
      );
      setNotice('Đã đặt lại mật khẩu thành công. Bạn có thể đăng nhập lại.');
      setIdentifier(phone);
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setResetToken('');
      setResendLeft(0);
      setMode('login');
    } catch (err) {
      setNewPassword('');
      setConfirmPassword('');
      if (err instanceof RequestError && (err.code === '1008' || err.status === 401)) {
        setError('Mã xác minh không đúng hoặc đã hết hạn. Vui lòng nhập lại mã hoặc yêu cầu gửi lại.');
      } else {
        setError(describeError(err, 'Không thể đặt lại mật khẩu. Vui lòng kiểm tra mã xác minh.'));
      }
    } finally {
      setStatus('idle');
    }
  }

  return (
    <div className="auth-shell">
      <LoginOverlay />
      <div className="auth-card">
        <div className="auth-brand">
          <BrandMark size={44} />
          <div>
            <h1>DrMayDay · Cổng Bác sĩ &amp; Quản trị</h1>
            <small>Phòng khám chuyên đề Mày đay</small>
          </div>
        </div>

        {(notice || authNotice) && (
          <div className="alert ok" role="status">
            <Icon name="check-circle" size={18} />
            <div>{notice || authNotice}</div>
          </div>
        )}

        {sessionExpired && !error && !notice && !authNotice && (
          <div className="alert warn" role="alert">
            <Icon name="alert-circle" size={18} />
            <div>
              {sessionExpiredMessage ||
                'Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại để tiếp tục.'}
            </div>
          </div>
        )}

        {error && (
          <div ref={errorRef} tabIndex={-1} className="alert err" role="alert">
            <Icon name="alert-circle" size={18} />
            <div>{error}</div>
          </div>
        )}

        {mode === 'login' && (
          <form key="login" className="pane-enter" onSubmit={handleLogin} noValidate>
            <div className={`fld ${shakeFields?.id ? 'shake' : ''}`} style={{ marginBottom: 14 }}>
              <label className="lbl" htmlFor="doc-login-id">
                <Icon name="staff-id" size={16} color="var(--pri)" />
                <span>Tên đăng nhập hoặc số điện thoại</span>
                <b className="req">*</b>
              </label>
              <input
                id="doc-login-id"
                type="text"
                autoComplete="username"
                className={shakeFields?.id ? 'input-err' : ''}
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                disabled={busy}
                placeholder="VD: doctor_a hoặc 09xx..."
              />
            </div>

            <div className={`fld ${shakeFields?.pw ? 'shake' : ''}`} style={{ marginBottom: 20 }}>
              <label className="lbl" htmlFor="doc-login-pw">
                <Icon name="lock" size={16} color="var(--pri)" />
                <span>Mật khẩu</span>
                <b className="req">*</b>
              </label>
              <div className="ig">
                <input
                  id="doc-login-pw"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={shakeFields?.pw ? 'input-err' : ''}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  disabled={busy}
                  placeholder="Nhập mật khẩu"
                />
                <button
                  type="button"
                  className="sfx"
                  style={{ cursor: busy ? 'not-allowed' : 'pointer' }}
                  onClick={() => setShowPassword(v => !v)}
                  disabled={busy}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  <EyeMorphIcon slashed={showPassword} size={18} color="var(--pri)" />
                </button>
              </div>
            </div>

            {/* Mobile-parity morphing login button: idle -> spinner -> animated checkmark */}
            <button
              type="submit"
              className="btn"
              style={{ width: '100%', minHeight: 48 }}
              disabled={busy}
              aria-busy={status === 'loading'}
            >
              {status === 'loading' ? (
                <span className="spinner" aria-label="Đang đăng nhập" />
              ) : status === 'success' ? (
                <span className="check-pop" aria-label="Đăng nhập thành công">
                  <Icon name="check" size={22} />
                </span>
              ) : (
                'Đăng nhập'
              )}
            </button>

            <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
              <button
                type="button"
                className="btn ghost sm"
                disabled={busy}
                style={{
                  marginLeft: -10,
                  opacity: busy ? 0.45 : 1,
                  pointerEvents: busy ? 'none' : 'auto',
                }}
                onClick={() => {
                  setError('');
                  setNotice('');
                  clearAuthNotice();
                  setMode('forgot');
                }}
              >
                Quên mật khẩu?
              </button>
              <span className="muted sm">Dành cho Bác sĩ &amp; Quản trị viên</span>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form key="forgot" className="pane-enter" onSubmit={handleForgot} noValidate>
            <p className="note" style={{ marginTop: 0 }}>
              Nhập số điện thoại tài khoản để nhận mã đặt lại mật khẩu.
            </p>
            <div className="fld" style={{ marginBottom: 16 }}>
              <label className="lbl" htmlFor="doc-forgot-phone">
                <span>Số điện thoại</span>
                <b className="req">*</b>
              </label>
              <input
                id="doc-forgot-phone"
                type="text"
                inputMode="tel"
                value={resetPhone}
                onChange={e => setResetPhone(e.target.value)}
                disabled={busy}
                placeholder="09xx xxx xxx"
              />
            </div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn sec" disabled={busy} onClick={() => setMode('login')}>
                Quay lại
              </button>
              <button type="submit" className="btn" disabled={busy}>
                {busy ? <span className="spinner" /> : 'Gửi mã khôi phục'}
              </button>
            </div>
          </form>
        )}

        {mode === 'reset' && (
          <form key="reset" className="pane-enter" onSubmit={handleReset} noValidate>
            <div className="fld" style={{ marginBottom: 12 }}>
              <label className="lbl" htmlFor="doc-reset-phone"><span>Số điện thoại</span></label>
              <input id="doc-reset-phone" type="text" value={resetPhone} onChange={e => setResetPhone(e.target.value)} disabled={busy} />
            </div>
            <div className="fld" style={{ marginBottom: 12 }}>
              <label className="lbl" htmlFor="doc-reset-token"><span>Mã xác minh</span></label>
              <input id="doc-reset-token" type="text" value={resetToken} onChange={e => setResetToken(e.target.value)} disabled={busy} />
            </div>
            <div className="fld" style={{ marginBottom: 12 }}>
              <label className="lbl" htmlFor="doc-reset-pw"><span>Mật khẩu mới</span></label>
              <div className="ig">
                <input id="doc-reset-pw" type={showResetPw ? 'text' : 'password'} value={newPassword} onChange={e => setNewPassword(e.target.value)} disabled={busy} />
                <button
                  type="button"
                  className="sfx"
                  style={{ cursor: busy ? 'not-allowed' : 'pointer' }}
                  onClick={() => setShowResetPw(v => !v)}
                  disabled={busy}
                  aria-label={showResetPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  <EyeMorphIcon slashed={showResetPw} size={18} color="var(--pri)" />
                </button>
              </div>
            </div>
            <div className="fld" style={{ marginBottom: 12 }}>
              <label className="lbl" htmlFor="doc-reset-cf"><span>Xác nhận mật khẩu mới</span></label>
              <input id="doc-reset-cf" type={showResetPw ? 'text' : 'password'} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={busy} />
            </div>
            <div className="sm muted" style={{ marginBottom: 14, display: 'grid', gap: 4 }}>
              <div className="row" style={{ gap: 6 }}>
                <Icon
                  name={newPassword.length >= 8 ? 'check-circle' : 'circle'}
                  size={14}
                  color={newPassword.length >= 8 ? 'var(--ok)' : 'var(--muted)'}
                />
                <span>Tối thiểu 8 ký tự</span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <Icon
                  name={/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword) ? 'check-circle' : 'circle'}
                  size={14}
                  color={/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword) ? 'var(--ok)' : 'var(--muted)'}
                />
                <span>Có chữ hoa và chữ thường</span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <Icon
                  name={/\d/.test(newPassword) ? 'check-circle' : 'circle'}
                  size={14}
                  color={/\d/.test(newPassword) ? 'var(--ok)' : 'var(--muted)'}
                />
                <span>Có chữ số</span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <Icon
                  name={Boolean(newPassword) && newPassword === confirmPassword ? 'check-circle' : 'circle'}
                  size={14}
                  color={Boolean(newPassword) && newPassword === confirmPassword ? 'var(--ok)' : 'var(--muted)'}
                />
                <span>Mật khẩu xác nhận khớp</span>
              </div>
            </div>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <button
                type="button"
                className="btn ghost sm"
                disabled={busy || rateLimited || resendLeft > 0}
                onClick={() => void requestResetCode(true)}
              >
                {resendLeft > 0 ? `Gửi lại mã (${resendLeft}s)` : 'Gửi lại mã'}
              </button>
              <button type="button" className="btn ghost sm" disabled={busy} onClick={changeResetPhone}>
                Đổi số điện thoại
              </button>
            </div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn sec"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('login');
                }}
              >
                Về đăng nhập
              </button>
              <button type="submit" className="btn ok" disabled={busy}>
                {busy ? <span className="spinner" /> : 'Đặt lại mật khẩu'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
