import { render, screen, within, fireEvent, act } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import { RequestError } from '@/core/http/contracts/decode';
import { colors } from '@/design/tokens';
import { LoginScreen } from './LoginScreen';

test('only missing fields flash on submit without a request or initial hint', async () => {
  jest.useFakeTimers();
  const motion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const sequence = jest.spyOn(Animated, 'sequence');
  try {
    const submit = jest.fn();
    await render(<LoginScreen expired={false} submit={submit} back={jest.fn()} />);
    const id = screen.getByLabelText('Tên đăng nhập hoặc số điện thoại');
    const password = screen.getByLabelText('Mật khẩu');
    const button = screen.getByRole('button', { name: 'Đăng nhập' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(id.parent).toHaveStyle({ borderColor: colors.primary });
    expect(password.parent).toHaveStyle({ borderColor: colors.primary });
    await fireEvent.press(button);
    expect(screen.getByText('Vui lòng nhập tên đăng nhập và mật khẩu.')).toBeVisible();
    expect(sequence).toHaveBeenCalled();
    expect(id.parent).toHaveStyle({ borderColor: colors.danger });
    expect(password.parent).toHaveStyle({ borderColor: colors.danger });
    await act(async () => { jest.advanceTimersByTime(500); });
    expect(id.parent).toHaveStyle({ borderColor: colors.primary });
    expect(password.parent).toHaveStyle({ borderColor: colors.primary });
    await fireEvent.changeText(id, 'qa');
    expect(screen.getByText('Vui lòng nhập mật khẩu.')).toBeVisible();
    await fireEvent.changeText(password, '   ');
    await fireEvent.press(button);
    expect(id.parent).toHaveStyle({ borderColor: colors.primary });
    expect(password.parent).toHaveStyle({ borderColor: colors.danger });
    expect(submit).not.toHaveBeenCalled();
    await fireEvent.changeText(password, 'x');
    expect(screen.queryByRole('alert')).toBeNull();
  } finally {
    motion.mockRestore();
    sequence.mockRestore();
    jest.useRealTimers();
  }
});

test.each(['network', '1007', '1001'])('locks repeats, preserves identifier and clears secret on %s', async reason => {
  let reject!: (e: Error) => void;
  const submit = jest.fn(() => new Promise<void>((_, fail) => { reject = fail; }));
  const back = jest.fn();
  await render(<LoginScreen expired={false} submit={submit} back={back} />);
  const id = screen.getByLabelText('Tên đăng nhập hoặc số điện thoại');
  const password = screen.getByLabelText('Mật khẩu');
  const button = screen.getByRole('button', { name: 'Đăng nhập' });
  expect(button).toBeEnabled();
  await fireEvent.changeText(id, '  qa  ');
  await fireEvent.changeText(password, '   ');
  expect(button).toBeEnabled();
  await fireEvent.changeText(password, ' x ');
  expect(button).toBeEnabled();
  expect(button).toHaveStyle({ backgroundColor: colors.primary });
  expect(within(button).getByText('Đăng nhập')).toHaveStyle({ color: colors.onStrong });
  expect(password.props.secureTextEntry).toBe(true);
  await fireEvent.press(screen.getByLabelText('Hiện mật khẩu'));
  expect(password.props.secureTextEntry).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Ẩn mật khẩu' }));
  expect(password.props.secureTextEntry).toBe(true);
  expect(password.props.value).toBe(' x ');
  await fireEvent.press(screen.getByLabelText('Hiện mật khẩu'));
  await fireEvent.press(button);
  expect(screen.getByLabelText('Hiện mật khẩu')).toBeDisabled();
  expect(password.props.secureTextEntry).toBe(true);
  await fireEvent.press(button);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith('qa', ' x ', expect.any(Function));
  await act(async () => { reject(reason === 'network' ? new RequestError('network') : new RequestError('api', 400, reason)); });
  expect(id.props.value).toBe('  qa  ');
  expect(password.props.value).toBe('');
  expect(password.props.secureTextEntry).toBe(true);
  expect(screen.getByText(reason === '1007' ? /không đúng/ : reason === '1001' ? /kiểm tra thông tin/ : /kiểm tra mạng/)).toBeVisible();
  await fireEvent.press(screen.getByText('Về sàng lọc'));
  expect(back).toHaveBeenCalled();
});

test('shows spinner then checkmark and grays out secondary buttons without unavailable notice while logging in', async () => {
  jest.useFakeTimers();
  try {
    let finishLogin!: () => void;
    const onRegister = jest.fn();
    const onRecovery = jest.fn();
    const back = jest.fn();
    const submit = jest.fn(async (_id: string, _password: string, onAuthenticated?: () => Promise<void>) => {
      await new Promise<void>(resolve => { finishLogin = resolve; });
      if (onAuthenticated) await onAuthenticated();
    });
    await render(
      <LoginScreen
        expired={false}
        submit={submit}
        back={back}
        onRegister={onRegister}
        onRecovery={onRecovery}
        successHoldMs={400}
      />,
    );
    await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), 'qa');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'secret');
    await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(screen.getByTestId('login-loading-spinner')).toBeTruthy();
    expect(screen.queryByText(/không khả dụng/i)).toBeNull();

    const registerBtn = screen.getByRole('button', { name: 'Đăng ký bệnh nhân' });
    const recoveryBtn = screen.getByRole('button', { name: 'Quên mật khẩu' });
    expect(registerBtn).toBeDisabled();
    expect(recoveryBtn).toBeDisabled();
    await fireEvent.press(registerBtn);
    await fireEvent.press(recoveryBtn);
    expect(onRegister).not.toHaveBeenCalled();
    expect(onRecovery).not.toHaveBeenCalled();

    await act(async () => { finishLogin(); });
    expect(screen.getByTestId('login-success-check')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(450); });
  } finally {
    jest.useRealTimers();
  }
});

test('shows single-device replacement notice when session was replaced on another device', async () => {
  await render(<LoginScreen expired={true} expiredReason="replaced" submit={jest.fn()} back={jest.fn()} />);
  expect(screen.getByText(/thiết bị khác hoặc mật khẩu đã thay đổi/i)).toBeVisible();
});

test('prefills username when initialIdentifier is provided without prefilling password', async () => {
  await render(
    <LoginScreen
      expired={false}
      initialIdentifier="nguyenvana2"
      submit={jest.fn()}
      back={jest.fn()}
    />,
  );
  expect(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại').props.value).toBe('nguyenvana2');
  expect(screen.getByLabelText('Mật khẩu').props.value).toBe('');
});
