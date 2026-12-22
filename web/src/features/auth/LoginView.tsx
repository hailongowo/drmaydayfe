import { type FormEvent, useRef, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { RoleRejectedError } from '@/core/session/auth';
import { useSession } from '@/core/session/SessionContext';
import { BrandMark, LoginOverlay } from '@/features/shared/BrandMark';
import { Icon } from '@/features/shared/Icon';
import { EyeMorphIcon } from '@/features/shared/MorphingIcons';

type Mode = 'login' | 'forgot' | 'reset';
type LoginStatus = 'idle' | 'loading' | 'success';

const LOGIN_SUCCESS_HOLD_MS = 450;

export function LoginView() {
  const { login, client } = useSession();
  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetPhone, setResetPhone] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState<LoginStatus>('idle');
  const [shakeFields, setShakeFields] = useState<{ id?: boolean; pw?: boolean } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const errorRef = useRef<HTMLDivElement>(null);

  const busy = status !== 'idle';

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

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const phone = resetPhone.trim();
    if (!phone) {
      setError('Vui lòng nhập số điện thoại đã đăng ký.');
      return;
    }
    setStatus('loading');
    setError('');
    setNotice('');
    try {
      await client.write('A02', { body: { phone_number: phone } }, () => undefined);
      setNotice('Nếu số điện thoại tồn tại, mã đặt lại mật khẩu đã được gửi.');
      setMode('reset');
    } catch (err) {
      setError(describeError(err, 'Không thể gửi yêu cầu khôi phục mật khẩu.'));
    } finally {
      setStatus('idle');
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!resetPhone.trim() || !resetToken.trim() || !newPassword || newPassword !== confirmPassword) {
      setError('Kiểm tra lại số điện thoại, mã xác minh và mật khẩu xác nhận.');
      return;
    }
    setStatus('loading');
    setError('');
    setNotice('');
    try {
      await client.write(
        'A07',
        {
          body: {
            phone_number: resetPhone.trim(),
            reset_token: resetToken.trim(),
            new_password: newPassword,
            confirm_password: confirmPassword,
          },
        },
        () => ({}),
      );
      setNotice('Đã đặt lại mật khẩu thành công. Bạn có thể đăng nhập lại.');
      setIdentifier(resetPhone.trim());
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setResetToken('');
      setMode('login');
    } catch (err) {
      setError(describeError(err, 'Không thể đặt lại mật khẩu. Vui lòng kiểm tra mã xác minh.'));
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
            <h1>DrMayDay · Cổng Bác sĩ</h1>
            <small>Phòng khám chuyên đề Mày đay</small>
          </div>
        </div>

        {notice && (
          <div className="alert ok" role="status">
            <Icon name="check-circle" size={18} />
            <div>{notice}</div>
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
                'Đăng nhập Cổng Bác sĩ'
              )}
            </button>

            <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
              <button
                type="button"
                className="btn ghost sm"
                disabled={busy}
                style={{ opacity: busy ? 0.45 : 1, pointerEvents: busy ? 'none' : 'auto' }}
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('forgot');
                }}
              >
                Quên mật khẩu?
              </button>
              <span className="muted sm">Dành riêng cho Bác sĩ</span>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form key="forgot" className="pane-enter" onSubmit={handleForgot} noValidate>
            <p className="note" style={{ marginTop: 0 }}>
              Nhập số điện thoại tài khoản bác sĩ để nhận mã đặt lại mật khẩu.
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
            <div className="fld" style={{ marginBottom: 16 }}>
              <label className="lbl" htmlFor="doc-reset-cf"><span>Xác nhận mật khẩu mới</span></label>
              <input id="doc-reset-cf" type={showResetPw ? 'text' : 'password'} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={busy} />
            </div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn sec" disabled={busy} onClick={() => setMode('login')}>
                Quay lại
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
