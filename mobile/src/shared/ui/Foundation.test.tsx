import { createRef } from 'react';
import { AccessibilityInfo, type HostInstance, Platform, TextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { FontsReady } from '@/design/Fonts';
import { Icon } from '@/design/icons/Icon';
import { ActionButton } from './ActionButton';
import { ConfirmDialog } from './ConfirmDialog';
import { ScreenFrame } from './ScreenFrame';
import { StatusPanel } from './StatusPanel';
import { FloatingTabBarInsetContext, TabBarVisibilityContext, useFloatingTabBarInset } from './tabBarInset';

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

test('ScreenFrame tucks tab-bar footer padding behind keyboard and keeps focused input clear of footer', async () => {
  await render(
    <FloatingTabBarInsetContext.Provider value={100}>
      <ScreenFrame
        title="Tự khai (1/1)"
        safeInsets={{ top: 44, bottom: 34, left: 0, right: 0 }}
        footer={<ActionButton label="Lưu & hoàn tất khai báo" onPress={jest.fn()} />}
      >
        <TextInput accessibilityLabel="Thực phẩm hoặc thuốc nghi ngờ" />
      </ScreenFrame>
    </FloatingTabBarInsetContext.Provider>,
  );

  // Inside tabs (`tabBarInset = 100`), closed footer padding is `space.padding (16) + 100 = 116`
  // (never double-counting `bottom = 34`), and `opened` tucks `116 - 12 = 104` behind the keyboard.
  const sticky = screen.getByTestId('screen-frame-footer-sticky');
  expect(sticky.props.offset).toEqual({ closed: 0, opened: 104 });

  // After footer measures at 180pt (12 top + 52 button + 116 closed bottom),
  // open footer height is 76pt and scroll view reserves 76 + 24 = 100pt above keyboard.
  const footerScroll = screen.getByTestId('screen-frame-footer');
  await fireEvent(footerScroll, 'layout', { nativeEvent: { layout: { width: 390, height: 180, x: 0, y: 0 } } });
  const bodyScroll = findHostNode(screen.toJSON(), 'RCTScrollView');
  expect(bodyScroll?.props?.bottomOffset).toBe(100);
});

test('ScreenFrame outside tabs tucks bottom safe-area inset when keyboard opens', async () => {
  await render(
    <ScreenFrame
      title="Đăng ký"
      safeInsets={{ top: 44, bottom: 34, left: 0, right: 0 }}
      footer={<ActionButton label="Tiếp tục" onPress={jest.fn()} />}
    >
      <TextInput accessibilityLabel="Họ tên" />
    </ScreenFrame>,
  );

  // Outside tabs (`tabBarInset = 0`), closed footer padding is `Math.max(34, 16) = 34`,
  // and `opened` tucks `34 - 12 = 22` so the button sits 12pt above the keyboard.
  expect(screen.getByTestId('screen-frame-footer-sticky').props.offset).toEqual({ closed: 0, opened: 22 });
});

test('ScreenFrame hideTabBar suppresses TabBar and drops tabBarInset reservation', async () => {
  const release = jest.fn();
  const acquireHide = jest.fn(() => release);
  const show = jest.fn();
  const view = await render(
    <FloatingTabBarInsetContext.Provider value={100}>
      <TabBarVisibilityContext.Provider value={{ onScroll: jest.fn(), show, acquireHide }}>
        <ScreenFrame
          title="Tự khai"
          hideTabBar
          safeInsets={{ top: 44, bottom: 34, left: 0, right: 0 }}
          footer={<ActionButton label="Tiếp tục" onPress={jest.fn()} />}
        >
          <TextInput accessibilityLabel="Triệu chứng" />
        </ScreenFrame>
      </TabBarVisibilityContext.Provider>
    </FloatingTabBarInsetContext.Provider>,
  );

  expect(acquireHide).toHaveBeenCalledTimes(1);
  expect(show).not.toHaveBeenCalled();
  // With hideTabBar, footer uses safe area bottom (34 -> tuck 22) instead of tabBarInset (100 -> tuck 104).
  expect(screen.getByTestId('screen-frame-footer-sticky').props.offset).toEqual({ closed: 0, opened: 22 });

  await view.unmount();
  expect(release).toHaveBeenCalledTimes(1);
});

test('ScreenFrame places background overlay strictly beneath content layer without intercepting touches', async () => {
  const { rerender } = await render(
    <ScreenFrame title="Nhật ký">
      <TextInput accessibilityLabel="Ghi chú" />
    </ScreenFrame>,
  );

  const overlayLayer = screen.getByTestId('screen-frame-overlay-layer', { includeHiddenElements: true });
  const contentLayer = screen.getByTestId('screen-frame-content-layer');
  expect(overlayLayer.props.pointerEvents).toBe('none');
  expect(overlayLayer).toHaveStyle({ zIndex: 0 });
  expect(contentLayer).toHaveStyle({ zIndex: 1 });
  expect(screen.getByTestId('screen-bg-soft-skia', { includeHiddenElements: true })).toBeTruthy();

  await rerender(
    <ScreenFrame title="Trang chủ" overlay="ambient">
      <TextInput accessibilityLabel="Ghi chú" />
    </ScreenFrame>,
  );
  expect(screen.getByTestId('screen-bg-ambient-skia', { includeHiddenElements: true })).toBeTruthy();

  await rerender(
    <ScreenFrame title="Cấp cứu" overlay="none">
      <TextInput accessibilityLabel="Ghi chú" />
    </ScreenFrame>,
  );
  expect(screen.queryByTestId('screen-frame-overlay-layer', { includeHiddenElements: true })).toBeNull();
});

test('ScreenFrame extends header backdrop seamlessly through top safe area', async () => {
  await render(
    <ScreenFrame title="Hồ sơ của tôi" safeInsets={{ top: 59, bottom: 0, left: 0, right: 0 }}>
      <TextInput accessibilityLabel="Họ tên" />
    </ScreenFrame>,
  );

  expect(screen.getByTestId('screen-frame-content-layer')).toHaveStyle({ paddingTop: 0 });
  expect(screen.getByTestId('screen-frame-header')).toHaveStyle({ paddingTop: 59 });
});

test('ScreenFrame with scroll={false} inside tabs stays edge-to-edge so lists scroll behind glass tab bar', async () => {
  let receivedInset = -1;
  function InsetProbe() {
    receivedInset = useFloatingTabBarInset();
    return <TextInput accessibilityLabel="Danh sách" />;
  }
  await render(
    <FloatingTabBarInsetContext.Provider value={96}>
      <ScreenFrame title="Thông báo" scroll={false} safeInsets={{ top: 59, bottom: 0, left: 0, right: 0 }}>
        <InsetProbe />
      </ScreenFrame>
    </FloatingTabBarInsetContext.Provider>,
  );

  expect(screen.getByTestId('screen-frame-content-layer')).toHaveStyle({ paddingBottom: 0 });
  expect(receivedInset).toBe(96);
});
