import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';

import { ChangePasswordSheet } from './ChangePasswordSheet';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' });
}

describe('ChangePasswordSheet', () => {
  test('shows 1007 error without triggering logout and succeeds on A01 1000', async () => {
    const client = makeClient();
    const write = jest.spyOn(client, 'write')
      .mockRejectedValueOnce(new RequestError('api', 401, '1007'))
      .mockResolvedValueOnce(undefined);
    const onChanged = jest.fn();

    await render(
      <ChangePasswordSheet
        client={client}
        visible={true}
        onClose={jest.fn()}
        onChanged={onChanged}
        background={<Text>Account</Text>}
      />,
    );

    await fireEvent.changeText(screen.getByLabelText('Mật khẩu hiện tại'), 'WrongPass1');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), 'NewPass123');
    await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu mới'), 'NewPass123');
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu' }));

    expect(screen.getByText('Mật khẩu hiện tại không đúng.')).toBeVisible();
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Mật khẩu hiện tại').props.value).toBe('');

    await fireEvent.changeText(screen.getByLabelText('Mật khẩu hiện tại'), 'CorrectPass1');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), 'NewPass123');
    await fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu mới'), 'NewPass123');
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu' }));

    expect(write).toHaveBeenLastCalledWith(
      'A01',
      {
        body: {
          current_password: 'CorrectPass1',
          new_password: 'NewPass123',
          confirm_password: 'NewPass123',
        },
      },
      expect.any(Function),
    );
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});
