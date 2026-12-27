import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';

import { RegisterScreen } from './RegisterScreen';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' });
}

async function fillStep1(overrides?: { phone?: string; username?: string; confirm?: string }) {
  await fireEvent.changeText(screen.getByLabelText('Họ và tên'), 'Nguyễn Văn A');
  await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), overrides?.phone ?? '0912345678');
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập'), overrides?.username ?? 'nguyenvana');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'Password123');
  await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu'), overrides?.confirm ?? 'Password123');
}

describe('RegisterScreen', () => {
  test('starts with endowed progress on step 1 and blocks advancing when confirm password mismatches', async () => {
    const client = makeClient();
    const write = jest.spyOn(client, 'write');
    const onSuccess = jest.fn();

    await render(<RegisterScreen client={client} onBack={jest.fn()} onSuccess={onSuccess} />);

    const bar = screen.getByTestId('register-progress');
    expect(bar.props.accessibilityValue.now).toBeGreaterThan(0);

    await fillStep1({ confirm: 'Password999' });
    await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));

    expect(write).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByText('Mật khẩu xác nhận không khớp.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tạo tài khoản' })).toBeNull();
  });

  test('splits into 2 steps, handles 409 back on step 1, prevents double submit, and shows completion card before returning to login', async () => {
    const client = makeClient();
    let resolveWrite!: (v: unknown) => void;
    const write = jest.spyOn(client, 'write')
      .mockRejectedValueOnce(new RequestError('api', 409, '1005'))
      .mockImplementationOnce(() => new Promise(res => { resolveWrite = res; }));
    const onSuccess = jest.fn();

    await render(<RegisterScreen client={client} onBack={jest.fn()} onSuccess={onSuccess} />);

    await fillStep1();
    await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));

    // Step 2: optional profile step
    expect(screen.getByText('Thông tin bổ sung (tùy chọn)')).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    // 409 conflict brings user back to step 1 so they can immediately edit phone/username
    expect(screen.getByText(/đã được sử dụng/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Đi đến Đăng nhập' })).toBeVisible();
    expect(onSuccess).not.toHaveBeenCalled();

    // Update phone/username and advance to step 2 again
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0987654321');
    expect(screen.queryByRole('button', { name: 'Đi đến Đăng nhập' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập'), 'nguyenvana2');
    await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));

    const submitBtn = screen.getByRole('button', { name: 'Tạo tài khoản' });
    await fireEvent.press(submitBtn);
    await fireEvent.press(submitBtn);
    expect(write).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveWrite({
        userId: 101,
        personId: 202,
        username: 'nguyenvana2',
        fullName: 'Nguyễn Văn A',
        phoneNumber: '0987654321',
        role: 'PATIENT',
        isActive: true,
        createdAt: '2026-12-14T10:00:00Z',
      });
    });

    // Peak-End win screen before navigating back to Login
    expect(screen.getByTestId('register-success-card')).toBeVisible();
    expect(screen.getByText('Chào mừng đến với DrMayDay!')).toBeVisible();
    expect(screen.getByText('nguyenvana2')).toBeVisible();
    expect(onSuccess).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập ngay' }));
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith('nguyenvana2');
  });

  test('allows skipping optional step 2 fields via quick submit button', async () => {
    const client = makeClient();
    const write = jest.spyOn(client, 'write').mockResolvedValueOnce({
      userId: 102,
      personId: 203,
      username: 'nguyenvanb',
      fullName: 'Nguyễn Văn A',
      phoneNumber: '0912345678',
      role: 'PATIENT',
      isActive: true,
      createdAt: '2026-12-14T10:00:00Z',
    });
    const onSuccess = jest.fn();

    await render(<RegisterScreen client={client} onBack={jest.fn()} onSuccess={onSuccess} />);

    await fillStep1({ username: 'nguyenvanb' });
    await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    await fireEvent.changeText(screen.getByLabelText('Tỉnh, thành phố'), 'Hà Nội');

    await fireEvent.press(screen.getByRole('button', { name: 'Bỏ qua & tạo tài khoản ngay' }));

    expect(write).toHaveBeenCalledWith(
      'A06',
      {
        body: {
          full_name: 'Nguyễn Văn A',
          phone_number: '0912345678',
          username: 'nguyenvanb',
          password: 'Password123',
          confirm_password: 'Password123',
        },
      },
      expect.any(Function),
    );
    expect(await screen.findByTestId('register-success-card')).toBeVisible();
  });
});
