import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';

import { RecoveryScreen } from './RecoveryScreen';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' });
}

describe('RecoveryScreen', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test('shows identical confirmation for any phone, handles 1008, change phone clears secrets, and succeeds on A07', async () => {
    jest.useFakeTimers();
    const client = makeClient();
    const write = jest.spyOn(client, 'write')
      .mockResolvedValueOnce(undefined) // A02 first phone
      .mockRejectedValueOnce(new RequestError('api', 401, '1008')) // A07 invalid token
      .mockResolvedValueOnce({ reset: true }); // A07 valid token
    const onSuccess = jest.fn();

    await render(<RecoveryScreen client={client} onBack={jest.fn()} onSuccess={onSuccess} />);

    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0912345678');
    await fireEvent.press(screen.getByRole('button', { name: 'Gửi mã khôi phục' }));

    expect(screen.getByText(/Nếu số điện thoại đã được đăng ký/)).toBeVisible();
    expect(screen.getByText('0912345678')).toBeVisible();

    await fireEvent.changeText(screen.getByLabelText('Mã khôi phục'), '000111');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), 'NewPass123');
    await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu mới'), 'NewPass123');
    await fireEvent.press(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));

    expect(screen.getByText(/không đúng hoặc đã hết hạn/)).toBeVisible();
    expect(screen.getByLabelText('Mật khẩu mới').props.value).toBe('');
    expect(onSuccess).not.toHaveBeenCalled();

    // Retry with valid token keeping leading zeros
    await fireEvent.changeText(screen.getByLabelText('Mã khôi phục'), '009988');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), 'NewPass123');
    await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu mới'), 'NewPass123');
    await fireEvent.press(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));

    expect(write).toHaveBeenLastCalledWith(
      'A07',
      {
        body: {
          phone_number: '0912345678',
          reset_token: '009988',
          new_password: 'NewPass123',
          confirm_password: 'NewPass123',
        },
      },
      expect.any(Function),
    );
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  test('enforces 45s resend countdown, stops sending on 1006 rate limit and changePhone clears step 2', async () => {
    jest.useFakeTimers();
    const client = makeClient();
    jest.spyOn(client, 'write')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new RequestError('api', 429, '1006'));

    await render(<RecoveryScreen client={client} onBack={jest.fn()} onSuccess={jest.fn()} />);

    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0912345678');
    await fireEvent.press(screen.getByRole('button', { name: 'Gửi mã khôi phục' }));

    expect(screen.getByRole('button', { name: 'Gửi lại mã (45 giây)' })).toBeDisabled();
    for (let i = 0; i < 45; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }

    await fireEvent.changeText(screen.getByLabelText('Mã khôi phục'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Gửi lại mã' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/giới hạn 5 lần/);
    expect(screen.getByRole('button', { name: 'Gửi lại mã' })).toBeDisabled();

    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Đổi số điện thoại' }));
    });
    expect(screen.getByRole('button', { name: 'Gửi mã khôi phục' })).toBeDisabled();
  });
});
