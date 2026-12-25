import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';

import { RegisterScreen } from './RegisterScreen';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' });
}

describe('RegisterScreen', () => {
  test('blocks submission when confirm password mismatches', async () => {
    const client = makeClient();
    const write = jest.spyOn(client, 'write');
    const onSuccess = jest.fn();

    await render(<RegisterScreen client={client} onBack={jest.fn()} onSuccess={onSuccess} />);

    await fireEvent.changeText(screen.getByLabelText('Họ và tên'), 'Nguyễn Văn A');
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0912345678');
    await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập'), 'nguyenvana');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'Password123');
    await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu'), 'Password999');
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    expect(write).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByText('Mật khẩu xác nhận không khớp.')).toBeVisible();
  });

  test('handles 409 duplicate account, prevents double submit, and returns to L on 201 without creating session', async () => {
    const client = makeClient();
    let resolveWrite!: (v: unknown) => void;
    const write = jest.spyOn(client, 'write')
      .mockRejectedValueOnce(new RequestError('api', 409, '1005'))
      .mockImplementationOnce(() => new Promise(res => { resolveWrite = res; }));
    const onSuccess = jest.fn();

    await render(<RegisterScreen client={client} onBack={jest.fn()} onSuccess={onSuccess} />);

    await fireEvent.changeText(screen.getByLabelText('Họ và tên'), 'Nguyễn Văn A');
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0912345678');
    await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập'), 'nguyenvana');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'Password123');
    await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu'), 'Password123');

    await fireEvent.press(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    expect(screen.getByText(/đã được sử dụng/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Đi đến Đăng nhập' })).toBeVisible();
    expect(onSuccess).not.toHaveBeenCalled();

    // Update phone/username and submit twice rapidly
    await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0987654321');
    expect(screen.queryByRole('button', { name: 'Đi đến Đăng nhập' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập'), 'nguyenvana2');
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

    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});
