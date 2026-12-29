import { fireEvent, render, screen } from '@testing-library/react-native';
import * as network from 'expo-network';

import { createClient } from '@/core/http/client';
import { getOfflinePopupSnapshot, resetOfflinePopup } from '@/core/network/offline';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import { pack } from '@/features/triage/__fixtures__/screening';
import { createGate } from '@/features/triage/gate';
import { Questionnaire } from '@/features/triage/Questionnaire';
import { OfflinePopup } from '@/shared/ui/OfflinePopup';

const env = { name: 'development', origin: 'https://example.test' } as const;

afterEach(() => {
  resetOfflinePopup();
  jest.restoreAllMocks();
});

test('LoginScreen blocks login, register, and recovery with offline popup when offline', async () => {
  jest.spyOn(network, 'useNetworkState').mockReturnValue({ isConnected: false });
  const submit = jest.fn(async () => { });
  const onRegister = jest.fn();
  const onRecovery = jest.fn();

  await render(
    <>
      <LoginScreen
        submit={submit}
        back={() => { }}
        expired={false}
        onRegister={onRegister}
        onRecovery={onRecovery}
      />
      <OfflinePopup />
    </>,
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  expect(submit).not.toHaveBeenCalled();
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(screen.getByText('Đang ngoại tuyến')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Đã hiểu' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Đăng ký bệnh nhân' }));
  expect(onRegister).not.toHaveBeenCalled();
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Đã hiểu' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Quên mật khẩu' }));
  expect(onRecovery).not.toHaveBeenCalled();
  expect(getOfflinePopupSnapshot().visible).toBe(true);
});

test('NotificationsScreen blocks mark-read while offline without sending write', async () => {
  const net = jest.spyOn(network, 'useNetworkState').mockReturnValue({ isConnected: true });
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
    status: 200,
    json: async () => ({
      code: '1000',
      message: '',
      data: {
        content: [
          {
            id: 10,
            user_id: 1,
            type: 'appointment',
            title: 'Nhắc lịch tái khám ngày mai',
            body: 'Ngày mai tái khám',
            is_read: false,
            created_at: '2026-12-28T08:00:00Z',
          },
        ],
        page: 1,
        size: 20,
        total_elements: 1,
        total_pages: 1,
      },
    }),
  } as Response);
  const client = createClient(env, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'tok', tokenVersion: 1 }),
    refresh: async () => { },
  });

  const view = await render(
    <>
      <NotificationsScreen client={client} owner={2} />
      <OfflinePopup />
    </>,
  );
  expect(await screen.findByText('Nhắc lịch tái khám ngày mai')).toBeVisible();

  net.mockReturnValue({ isConnected: false });
  await view.rerender(
    <>
      <NotificationsScreen client={client} owner={2} />
      <OfflinePopup />
    </>,
  );

  await fireEvent.press(screen.getByText('Nhắc lịch tái khám ngày mai'));
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Đã hiểu' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('Questionnaire shows offline popup when trying to proceed offline via negative choice', async () => {
  const fetch = jest.spyOn(global, 'fetch');
  const gate = createGate(createClient(env));

  await render(
    <>
      <Questionnaire gate={gate} pack={pack} online={false} message="Offline" />
      <OfflinePopup />
    </>,
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Không có dấu hiệu nào' }));
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(screen.getByText('Đang ngoại tuyến')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

test('Questionnaire flips badge to Offline when network drops and shows inline offline popup when tapping proceed-to-login in warning', async () => {
  const net = jest.spyOn(network, 'useNetworkState').mockReturnValue({ isConnected: true, isInternetReachable: true });
  const fetch = jest.spyOn(global, 'fetch');
  const gate = createGate(createClient(env));
  gate.configure(pack);

  const view = await render(
    <>
      <Questionnaire gate={gate} pack={pack} online message="" />
      <OfflinePopup />
    </>,
  );

  expect(screen.getByRole('button', { name: 'Online' })).toBeVisible();
  net.mockReturnValue({ isConnected: false, isInternetReachable: false, type: 'NONE' } as ReturnType<typeof network.useNetworkState>);
  await view.rerender(
    <>
      <Questionnaire gate={gate} pack={pack} online message="" />
      <OfflinePopup />
    </>,
  );
  expect(screen.getByRole('button', { name: 'Offline' })).toBeVisible();

  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  await fireEvent.press(screen.getByText('Đến đăng nhập'));
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(screen.getByTestId('offline-popup-inline')).toBeVisible();
  expect(screen.getByText('Đang ngoại tuyến')).toBeVisible();
  expect(gate.snapshot()).toMatchObject({ overlay: true, proceedToLogin: false });
  expect(fetch).not.toHaveBeenCalled();
});
