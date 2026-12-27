import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, Text } from 'react-native';

import { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';

import { ChangePasswordSheet } from './ChangePasswordSheet';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' });
}

afterEach(() => {
  jest.restoreAllMocks();
});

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

  test('intercepts Android hardwareBackPress stably while typing and shows discard confirmation', async () => {
    const client = makeClient();
    const onClose = jest.fn();
    let backCallback: Parameters<typeof BackHandler.addEventListener>[1] | undefined;
    const addSpy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, cb) => {
      if (event === 'hardwareBackPress') backCallback = cb;
      return { remove: jest.fn() };
    });

    await render(
      <ChangePasswordSheet
        client={client}
        visible={true}
        onClose={onClose}
        onChanged={jest.fn()}
        background={<Text>Account</Text>}
      />,
    );

    const initialCalls = addSpy.mock.calls.filter(([evt]) => evt === 'hardwareBackPress').length;
    expect(initialCalls).toBe(1);

    await fireEvent.changeText(screen.getByLabelText('Mật khẩu hiện tại'), 'DraftPass1');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), 'NewPass123');

    // BackHandler subscription must remain stable across keystrokes
    expect(addSpy.mock.calls.filter(([evt]) => evt === 'hardwareBackPress')).toHaveLength(1);

    let handled: boolean | null | undefined;
    await act(async () => {
      handled = backCallback?.({} as Parameters<typeof backCallback>[0]);
    });

    expect(handled).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Bỏ thay đổi chưa lưu?')).toBeVisible();
  });
});
