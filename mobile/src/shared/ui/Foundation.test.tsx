import { createRef } from 'react';
import { AccessibilityInfo, type HostInstance, Platform, TextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { FontsReady } from '@/design/Fonts';
import { Icon } from '@/design/icons/Icon';
import { ActionButton } from './ActionButton';
import { ConfirmDialog } from './ConfirmDialog';
import { ScreenFrame } from './ScreenFrame';
import { StatusPanel } from './StatusPanel';

afterEach(() => { jest.clearAllMocks(); jest.restoreAllMocks(); jest.useRealTimers(); });

test('font swap and inset changes preserve input and scalable heading', async () => {
  const content = (ready: boolean) => <FontsReady.Provider value={ready}>
    <ScreenFrame title="Điều trị" safeInsets={{ bottom: ready ? 0 : 28 }}
      footer={<Icon name="shield-check" />}>
      <TextInput accessibilityLabel="Nội dung" />
    </ScreenFrame>
  </FontsReady.Provider>;
  await render(content(false));
  const heading = screen.getByRole('header');
  expect(heading).toHaveStyle({ fontWeight: '700' });
  expect(heading.props.allowFontScaling).toBe(true);
  expect(heading.props.numberOfLines).toBeUndefined();
  const field = screen.getByLabelText('Nội dung');
  await screen.rerender(content(true));
  expect(screen.getByLabelText('Nội dung') === field).toBe(true);
  expect(screen.getByRole('header')).toHaveStyle({ fontFamily: 'BeVietnamPro-Bold' });
  expect(screen.queryByRole('image')).toBeNull();
});

test('button grows, reports progress and prevents disabled presses', async () => {
  const onPress = jest.fn();
  const props = { label: 'Tiếp tục', onPress };
  await render(<ActionButton {...props} />);
  const button = screen.getByRole('button');
  expect(button).toHaveStyle({ minHeight: 52, minWidth: 52 });
  await fireEvent.press(button);
  await screen.rerender(<ActionButton {...props} busy busyLabel="Đang lưu…" />);
  await fireEvent.press(screen.getByRole('button', { busy: true, name: 'Đang lưu…' }));
  await screen.rerender(<ActionButton {...props} disabled disabledReason="Chưa đủ dữ liệu" />);
  expect(screen.getByText('Chưa đủ dữ liệu')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { disabled: true }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('only an explicitly recoverable error offers retry', async () => {
  const retry = jest.fn();
  await render(<StatusPanel state="error" message="Kiểm tra kết nối" retry={retry} />);
  expect(screen.getByRole('alert')).toBeVisible();
  expect(retry).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  expect(retry).toHaveBeenCalledTimes(1);
  for (const state of ['error', 'success', 'empty'] as const) {
    await screen.rerender(<StatusPanel state={state} message={state} />);
    expect(screen.getByText(state)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  }
  await screen.rerender(<StatusPanel state="loading" message="loading" />);
  expect(screen.getByRole('progressbar', { busy: true, name: 'loading' })).toBeVisible();
  expect(screen.queryByText('loading')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  await screen.rerender(<StatusPanel state="saved" message="Ngoại tuyến" updatedAt="09:45 14/12/2026" />);
  expect(screen.getByText(/Bản lưu lúc 09:45/)).toBeVisible();
});

test('loading state renders skeleton shimmer placeholders without visible loading text', async () => {
  await render(<StatusPanel state="loading" message="Đang tải hồ sơ…" />);
  expect(screen.getByRole('progressbar', { busy: true, name: 'Đang tải hồ sơ…' })).toBeVisible();
  expect(screen.queryByText('Đang tải hồ sơ…')).toBeNull();
  expect(screen.getByTestId('skeleton-card', { includeHiddenElements: true })).toBeTruthy();

  for (const variant of ['list', 'detail', 'inline'] as const) {
    await screen.rerender(<StatusPanel state="loading" skeleton={variant} message={`Đang tải ${variant}…`} />);
    expect(screen.getByTestId(`skeleton-${variant}`, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(`Đang tải ${variant}…`)).toBeNull();
  }
});

test('confirmation is single-use, Back and cancel follow the busy guard', async () => {
  const confirm = jest.fn();
  const cancel = jest.fn();
  const props = { trigger: createRef<HostInstance>(), summary: 'Xác nhận?', confirmLabel: 'Đồng ý', confirm, cancel };
  await render(<ConfirmDialog {...props} visible />);
  const button = screen.getByRole('button', { name: 'Đồng ý' });
  await fireEvent.press(button);
  await fireEvent.press(button);
  expect(confirm).toHaveBeenCalledTimes(1);
  await screen.rerender(<ConfirmDialog {...props} visible busy />);
  await fireEvent(screen.getByTestId('confirm-dialog'), 'requestClose');
  expect(cancel).not.toHaveBeenCalled();
  await screen.rerender(<ConfirmDialog {...props} visible />);
  await fireEvent(screen.getByTestId('confirm-dialog'), 'requestClose');
  expect(cancel).toHaveBeenCalledTimes(1);
});

test.each(['ios', 'android'] as const)('cancel restores focus on %s after dismissal', async os => {
  jest.replaceProperty(Platform, 'OS', os);
  jest.useFakeTimers();
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => { });
  const trigger = createRef<HostInstance>();
  const dialog = (visible: boolean) => <>
    <ActionButton ref={trigger} label="Mở" onPress={jest.fn()} />
    <ConfirmDialog trigger={trigger} visible={visible} summary="Xác nhận?" confirmLabel="Tiếp"
      confirm={jest.fn()} cancel={jest.fn()} />
  </>;
  await render(dialog(true));
  const modal = screen.getByTestId('confirm-dialog');
  await fireEvent(modal, 'show');
  expect(focus).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy' }));
  await screen.rerender(dialog(false));
  if (Platform.OS === 'ios') await act(() => modal.props.onDismiss());
  else await act(() => jest.advanceTimersByTime(32));
  expect(focus).toHaveBeenCalledTimes(2);
  expect(focus.mock.calls[1][0] === trigger.current).toBe(true);
});

type JsonNode = { type?: string; props?: Record<string, unknown>; children?: unknown[] };

function findHostNode(node: unknown, type: string): JsonNode | undefined {
  if (!node || typeof node !== 'object') return undefined;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findHostNode(child, type);
      if (hit) return hit;
    }
    return undefined;
  }
  const el = node as JsonNode;
  if (el.type === type) return el;
  return findHostNode(el.children, type);
}

test('ScreenFrame enables top and bottom elastic scroll with and without onRefresh', async () => {
  const { rerender } = await render(
    <ScreenFrame title="Màn hình thường">
      <TextInput accessibilityLabel="Ô nhập" />
    </ScreenFrame>,
  );
  const plainScroll = findHostNode(screen.toJSON(), 'RCTScrollView');
  expect(plainScroll?.props?.bounces).toBe(true);
  expect(plainScroll?.props?.alwaysBounceVertical).toBe(true);
  expect(plainScroll?.props?.overScrollMode).toBe('always');

  await rerender(
    <ScreenFrame title="Màn hình có tải lại" onRefresh={jest.fn()}>
      <TextInput accessibilityLabel="Ô nhập" />
    </ScreenFrame>,
  );
  const refreshScroll = findHostNode(screen.toJSON(), 'RCTScrollView');
  expect(refreshScroll?.props?.overScrollMode).toBe('always');
  expect(refreshScroll?.props?.alwaysBounceVertical).toBe(Platform.OS === 'ios');
});
