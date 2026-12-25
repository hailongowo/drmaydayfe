import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { HoldToDeleteButton } from './HoldToDeleteButton';
import { NotificationsScreen } from './NotificationsScreen';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getDevicePushTokenAsync: jest.fn(async () => ({ data: '' })),
}));

function ok(data: unknown) {
  return { status: 200, json: async () => ({ code: '1000', message: '', data }) } as Response;
}

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'test', tokenVersion: 1 }),
    refresh: async () => { },
  });
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('HoldToDeleteButton cancels on early release and triggers after 2 seconds', async () => {
  jest.useFakeTimers();
  const onDeleteAll = jest.fn(async () => { });

  await render(<HoldToDeleteButton onDeleteAll={onDeleteAll} durationMs={2000} />);
  const btn = screen.getByTestId('hold-delete-all-button');
  await fireEvent(btn, 'layout', { nativeEvent: { layout: { width: 300, height: 52 } } });

  await fireEvent(btn, 'pressIn');
  await act(async () => { jest.advanceTimersByTime(1000); });
  await fireEvent(btn, 'pressOut');
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(onDeleteAll).not.toHaveBeenCalled();

  await fireEvent(btn, 'pressIn');
  await act(async () => { jest.advanceTimersByTime(2100); });
  expect(onDeleteAll).toHaveBeenCalledTimes(1);
});

test('NotificationsScreen removes per-row trash button and deletes all on 2s hold', async () => {
  jest.useFakeTimers();
  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (init?.method === 'DELETE') return ok(null);
    return ok({
      content: [
        { id: 11, user_id: 1, title: 'TB 1', body: 'Nội dung 1', type: 'general', is_read: false, created_at: '2026-12-22T08:00:00Z' },
        { id: 12, user_id: 1, title: 'TB 2', body: 'Nội dung 2', type: 'appointment', is_read: true, created_at: '2026-12-22T07:00:00Z' },
      ],
      page: 1,
      size: 20,
      total_elements: 2,
      total_pages: 1,
    });
  });

  await render(<NotificationsScreen client={makeClient()} />);
  expect(await screen.findByText('TB 1')).toBeVisible();
  expect(screen.getByText('TB 2')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Xóa thông báo' })).toBeNull();
  expect(screen.getByTestId('notification-row-11')).toBeTruthy();

  const holdBtn = screen.getByTestId('hold-delete-all-button');
  await fireEvent(holdBtn, 'pressIn');
  await act(async () => { jest.advanceTimersByTime(2100); });

  const deleteCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'DELETE');
  expect(deleteCalls).toHaveLength(2);
  expect(await screen.findByText('Bạn chưa có thông báo nào.')).toBeVisible();
});

test('NotificationsScreen keeps top controls mounted while refreshing list', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(async () =>
    ok({
      content: [
        { id: 21, user_id: 1, title: 'TB mới', body: 'Nội dung mới', type: 'general', is_read: false, created_at: '2026-12-22T08:00:00Z' },
      ],
      page: 1,
      size: 20,
      total_elements: 1,
      total_pages: 1,
    }),
  );

  await render(<NotificationsScreen client={makeClient()} />);
  expect(await screen.findByText('TB mới')).toBeVisible();
  expect(screen.getByTestId('hold-delete-all-button')).toBeVisible();
  expect(screen.getByText('Tất cả')).toBeVisible();
});
