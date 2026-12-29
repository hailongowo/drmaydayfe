import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { Gesture } from 'react-native-gesture-handler';

import { createClient } from '@/core/http/client';
import { getOfflinePopupSnapshot, resetOfflinePopup } from '@/core/network/offline';
import { HoldToDeleteButton } from './HoldToDeleteButton';
import { NotificationsScreen } from './NotificationsScreen';

type PanHandlers = {
  enabled: boolean;
  onBegin?: () => void;
  onUpdate?: (event: { translationX: number }) => void;
  onEnd?: (event: { translationX: number; velocityX: number }) => void;
};

function capturePanGestures() {
  const pans: PanHandlers[] = [];
  jest.spyOn(Gesture, 'Pan').mockImplementation(() => {
    const entry: PanHandlers = { enabled: true };
    pans.push(entry);
    const builder: Record<string, unknown> = {};
    for (const method of [
      'hitSlop', 'manualActivation', 'activeOffsetX', 'activeOffsetY', 'failOffsetX', 'failOffsetY',
      'onTouchesDown', 'onTouchesMove', 'onTouchesUp', 'onTouchesCancelled', 'onStart', 'onFinalize',
    ]) {
      builder[method] = () => builder;
    }
    builder.enabled = (v: boolean) => {
      entry.enabled = v;
      return builder;
    };
    builder.onBegin = (cb: PanHandlers['onBegin']) => {
      entry.onBegin = cb;
      return builder;
    };
    builder.onUpdate = (cb: PanHandlers['onUpdate']) => {
      entry.onUpdate = cb;
      return builder;
    };
    builder.onEnd = (cb: PanHandlers['onEnd']) => {
      entry.onEnd = cb;
      return builder;
    };
    return builder as unknown as ReturnType<typeof Gesture.Pan>;
  });
  return pans;
}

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
  resetOfflinePopup();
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

test('NotificationsScreen deletes notification immediately on swipe without confirmation dialog', async () => {
  const pans = capturePanGestures();
  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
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
  expect(screen.getByText('Thông báo (1)')).toBeVisible();

  // First rendered row corresponds to the first pan gesture captured after rows appear.
  const firstRowPan = pans[pans.length - 2];
  expect(firstRowPan?.enabled).toBe(true);

  await act(async () => {
    firstRowPan.onBegin?.();
    firstRowPan.onUpdate?.({ translationX: -160 });
    firstRowPan.onEnd?.({ translationX: -160, velocityX: -800 });
  });

  expect(screen.queryByText('Xóa thông báo này?')).toBeNull();
  await waitFor(() => {
    expect(screen.queryByText('TB 1')).toBeNull();
  });
  expect(screen.getByText('TB 2')).toBeVisible();
  expect(screen.getByText('Thông báo')).toBeVisible();

  const deleteCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'DELETE');
  expect(deleteCalls).toHaveLength(1);
  expect(String(deleteCalls[0][0])).toContain('/api/v1/notifications/11');
});

test('NotificationsScreen keeps row and shows error when swipe delete fails', async () => {
  const pans = capturePanGestures();
  jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
    if (init?.method === 'DELETE') {
      return { status: 500, json: async () => ({ code: '5000', message: 'error', data: null }) } as Response;
    }
    return ok({
      content: [
        { id: 31, user_id: 1, title: 'TB lỗi', body: 'Nội dung lỗi', type: 'general', is_read: false, created_at: '2026-12-22T08:00:00Z' },
      ],
      page: 1,
      size: 20,
      total_elements: 1,
      total_pages: 1,
    });
  });

  await render(<NotificationsScreen client={makeClient()} />);
  expect(await screen.findByText('TB lỗi')).toBeVisible();

  const rowPan = pans[pans.length - 1];
  await act(async () => {
    rowPan.onBegin?.();
    rowPan.onUpdate?.({ translationX: -160 });
    rowPan.onEnd?.({ translationX: -160, velocityX: -800 });
  });

  expect(await screen.findByText('Không xóa được thông báo. Vui lòng thử lại.')).toBeVisible();
  expect(screen.getByText('TB lỗi')).toBeVisible();
});

test('NotificationsScreen guards offline swipe delete without calling API', async () => {
  const pans = capturePanGestures();
  let offline = false;
  jest.spyOn(Network, 'useNetworkState').mockImplementation(() => ({ isConnected: !offline }));

  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async () =>
    ok({
      content: [
        { id: 41, user_id: 1, title: 'TB offline', body: 'Nội dung offline', type: 'general', is_read: false, created_at: '2026-12-22T08:00:00Z' },
      ],
      page: 1,
      size: 20,
      total_elements: 1,
      total_pages: 1,
    }),
  );

  const client = makeClient();
  const view = await render(<NotificationsScreen client={client} />);
  expect(await screen.findByText('TB offline')).toBeVisible();

  offline = true;
  await view.rerender(<NotificationsScreen client={client} />);

  const rowPan = pans[pans.length - 1];
  await act(async () => {
    rowPan.onBegin?.();
    rowPan.onUpdate?.({ translationX: -160 });
    rowPan.onEnd?.({ translationX: -160, velocityX: -800 });
  });

  const deleteCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'DELETE');
  expect(deleteCalls).toHaveLength(0);
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(getOfflinePopupSnapshot().detail).toBe('Cần có kết nối mạng để xóa thông báo.');
  expect(screen.getByText('TB offline')).toBeVisible();
});

test('NotificationsScreen ignores swipe below delete threshold', async () => {
  const pans = capturePanGestures();
  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async () =>
    ok({
      content: [
        { id: 51, user_id: 1, title: 'TB nhẹ', body: 'Nội dung nhẹ', type: 'general', is_read: false, created_at: '2026-12-22T08:00:00Z' },
      ],
      page: 1,
      size: 20,
      total_elements: 1,
      total_pages: 1,
    }),
  );

  await render(<NotificationsScreen client={makeClient()} />);
  expect(await screen.findByText('TB nhẹ')).toBeVisible();

  const rowPan = pans[pans.length - 1];
  await act(async () => {
    rowPan.onBegin?.();
    rowPan.onUpdate?.({ translationX: -40 });
    rowPan.onEnd?.({ translationX: -40, velocityX: -50 });
  });

  const deleteCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'DELETE');
  expect(deleteCalls).toHaveLength(0);
  expect(screen.getByText('TB nhẹ')).toBeVisible();
});

test('NotificationsScreen marks prescription notification read and jumps to Prescriptions target', async () => {
  const onOpenTarget = jest.fn();
  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    const u = String(url);
    if (init?.method === 'PUT' && u.includes('/api/v1/notifications/61/read')) {
      return ok({
        id: 61,
        user_id: 1,
        title: 'Đơn thuốc mới',
        body: 'Bác sĩ đã kê đơn thuốc mới cho bạn.',
        type: 'general',
        reference_id: '77',
        is_read: true,
        read_at: '2026-12-22T09:00:00Z',
        created_at: '2026-12-22T08:00:00Z',
      });
    }
    if (u.includes('/api/v1/medical-records')) {
      return ok({
        content: [{ record_id: 15, patient_id: 2, record_type: 'MAN', status: 'in_progress' }],
      });
    }
    if (u.includes('/api/v1/prescriptions') && u.includes('record_id=15')) {
      return ok([
        {
          prescription_id: 77,
          record_id: 15,
          exam_id: 101,
          prescribed_date: '2026-12-22',
          prescription_status: 'DANG_DIEU_TRI',
          items: [],
        },
      ]);
    }
    return ok({
      content: [
        {
          id: 61,
          user_id: 1,
          title: 'Đơn thuốc mới',
          body: 'Bác sĩ đã kê đơn thuốc mới cho bạn.',
          type: 'general',
          reference_id: '77',
          is_read: false,
          created_at: '2026-12-22T08:00:00Z',
        },
        {
          id: 62,
          user_id: 1,
          title: 'Chào mừng đến với DrMayDay',
          body: 'Cảm ơn bạn đã sử dụng ứng dụng.',
          type: 'general',
          reference_id: null,
          is_read: false,
          created_at: '2026-12-22T07:00:00Z',
        },
      ],
      page: 1,
      size: 20,
      total_elements: 2,
      total_pages: 1,
    });
  });

  await render(<NotificationsScreen client={makeClient()} onOpenTarget={onOpenTarget} />);
  expect(await screen.findByText('Đơn thuốc mới')).toBeVisible();
  expect(screen.getByText('Xem đơn thuốc')).toBeVisible();

  await fireEvent.press(screen.getByText('Đơn thuốc mới'));

  await waitFor(() => {
    expect(onOpenTarget).toHaveBeenCalledWith({
      kind: 'prescriptions',
      recordId: 15,
      prescriptionId: '77',
    });
  });

  const readCalls = fetchSpy.mock.calls.filter(([u, init]) => init?.method === 'PUT' && String(u).includes('/notifications/61/read'));
  expect(readCalls).toHaveLength(1);

  // Pressing a non-jumpable general notification does not call onOpenTarget again
  await fireEvent.press(screen.getByText('Chào mừng đến với DrMayDay'));
  expect(onOpenTarget).toHaveBeenCalledTimes(1);
});

test('NotificationsScreen jumps to VisitDetail for appointment and ClinicalData for lab_result', async () => {
  const onOpenTarget = jest.fn();
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    const u = String(url);
    if (init?.method === 'PUT' && u.includes('/notifications/')) {
      const id = u.includes('/71/') ? 71 : 72;
      return ok({
        id,
        user_id: 1,
        title: id === 71 ? 'Lịch hẹn tái khám' : 'Đã có kết quả cận lâm sàng',
        body: 'Nội dung',
        type: id === 71 ? 'appointment' : 'lab_result',
        reference_id: '101',
        is_read: true,
        created_at: '2026-12-22T08:00:00Z',
      });
    }
    if (u.includes('/api/v1/exams/101')) {
      return ok({
        exam_id: 101,
        record_id: 10,
        record_type: 'MAN',
        visit_number: 2,
        exam_date: '2026-12-20',
      });
    }
    return ok({
      content: [
        {
          id: 71,
          user_id: 1,
          title: 'Lịch hẹn tái khám',
          body: 'Bác sĩ đã hẹn tái khám.',
          type: 'appointment',
          reference_id: '101',
          is_read: false,
          created_at: '2026-12-22T08:00:00Z',
        },
        {
          id: 72,
          user_id: 1,
          title: 'Đã có kết quả cận lâm sàng',
          body: 'Kết quả đã có.',
          type: 'lab_result',
          reference_id: '101',
          is_read: false,
          created_at: '2026-12-22T07:00:00Z',
        },
      ],
      page: 1,
      size: 20,
      total_elements: 2,
      total_pages: 1,
    });
  });

  await render(<NotificationsScreen client={makeClient()} onOpenTarget={onOpenTarget} />);
  expect(await screen.findByText('Lịch hẹn tái khám')).toBeVisible();
  expect(screen.getByText('Xem lần khám')).toBeVisible();
  expect(screen.getByText('Xem cận lâm sàng')).toBeVisible();

  await fireEvent.press(screen.getByText('Lịch hẹn tái khám'));
  await waitFor(() => {
    expect(onOpenTarget).toHaveBeenCalledWith({ kind: 'visit', recordId: 10, examId: 101 });
  });

  await fireEvent.press(screen.getByText('Đã có kết quả cận lâm sàng'));
  await waitFor(() => {
    expect(onOpenTarget).toHaveBeenCalledWith({
      kind: 'clinicalData',
      recordId: 10,
      recordType: 'MAN',
      examId: 101,
    });
  });
});

test('NotificationsScreen guards offline jump when target is not cached', async () => {
  let offline = false;
  jest.spyOn(Network, 'useNetworkState').mockImplementation(() => ({ isConnected: !offline }));
  const onOpenTarget = jest.fn();

  jest.spyOn(global, 'fetch').mockImplementation(async () =>
    ok({
      content: [
        {
          id: 81,
          user_id: 1,
          title: 'Đơn thuốc mới',
          body: 'Bác sĩ đã kê đơn thuốc mới cho bạn.',
          type: 'general',
          reference_id: '77',
          is_read: false,
          created_at: '2026-12-22T08:00:00Z',
        },
      ],
      page: 1,
      size: 20,
      total_elements: 1,
      total_pages: 1,
    }),
  );

  const client = makeClient();
  const view = await render(<NotificationsScreen client={client} onOpenTarget={onOpenTarget} />);
  expect(await screen.findByText('Đơn thuốc mới')).toBeVisible();

  offline = true;
  await view.rerender(<NotificationsScreen client={client} onOpenTarget={onOpenTarget} />);

  await fireEvent.press(screen.getByText('Đơn thuốc mới'));
  expect(onOpenTarget).not.toHaveBeenCalled();
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(getOfflinePopupSnapshot().detail).toBe('Cần có kết nối mạng để mở nội dung liên quan.');
});
