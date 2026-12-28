import { fireEvent, render, screen } from '@testing-library/react-native';
import * as GlassEffect from 'expo-glass-effect';
import { Platform } from 'react-native';

import * as reduceMotion from '@/shared/motion/useReduceMotion';
import { createTabBarScrollTracker } from '@/shared/ui/tabBarInset';
import { TabBar } from './RootTabs';

function makeTabBarProps(activeIndex = 0) {
  const routes = [
    { key: 'home-key', name: 'home' },
    { key: 'diary-key', name: 'diary' },
    { key: 'history-key', name: 'history' },
    { key: 'notifications-key', name: 'notifications' },
    { key: 'account-key', name: 'account' },
  ];
  const descriptors = {
    'home-key': { options: { title: 'Trang chủ' } },
    'diary-key': { options: { title: 'Nhật ký' } },
    'history-key': { options: { title: 'Lịch sử' } },
    'notifications-key': { options: { title: 'Thông báo' } },
    'account-key': { options: { title: 'Tài khoản' } },
  };
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const navigateToTab = jest.fn();
  return {
    props: {
      state: { index: activeIndex, routes },
      descriptors,
      emitter: { emit },
      navigateToTab,
      insets: { top: 0, right: 0, bottom: 20, left: 0 },
    } as unknown as Parameters<typeof TabBar>[0],
    emit,
    navigateToTab,
  };
}

describe('Liquid Glass TabBar', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    jest.restoreAllMocks();
  });

  test('renders native expo-glass-effect GlassView on iOS when Liquid Glass API is available', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    jest.spyOn(GlassEffect, 'isLiquidGlassAvailable').mockReturnValue(true);
    jest.spyOn(GlassEffect, 'isGlassEffectAPIAvailable').mockReturnValue(true);
    jest.spyOn(reduceMotion, 'useReduceTransparency').mockReturnValue(false);

    const { props } = makeTabBarProps(0);
    await render(<TabBar {...props} unreadCount={3} />);

    const nativeGlass = screen.getByTestId('root-tab-bar-native-glass');
    expect(nativeGlass.props.glassEffectStyle).toBe('regular');
    expect(nativeGlass.props.colorScheme).toBe('light');
    expect(nativeGlass.props.isInteractive).toBe(true);
    expect(screen.queryByTestId('root-tab-bar-classic')).toBeNull();
    expect(screen.getByTestId('notifications-tab-badge')).toBeVisible();
  });

  test('keeps classic docked tab bar on Android instead of glass', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    jest.spyOn(GlassEffect, 'isLiquidGlassAvailable').mockReturnValue(true);
    jest.spyOn(GlassEffect, 'isGlassEffectAPIAvailable').mockReturnValue(true);
    jest.spyOn(reduceMotion, 'useReduceTransparency').mockReturnValue(false);

    const { props, navigateToTab } = makeTabBarProps(0);
    await render(<TabBar {...props} />);

    expect(screen.getByTestId('root-tab-bar-classic')).toBeVisible();
    expect(screen.queryByTestId('root-tab-bar-native-glass')).toBeNull();

    await fireEvent.press(screen.getByRole('tab', { name: 'Nhật ký' }));
    expect(navigateToTab).toHaveBeenCalledWith('diary-key');
  });

  test('switches to classic solid tab bar when Reduce Transparency is enabled on iOS', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    jest.spyOn(GlassEffect, 'isLiquidGlassAvailable').mockReturnValue(true);
    jest.spyOn(GlassEffect, 'isGlassEffectAPIAvailable').mockReturnValue(true);
    jest.spyOn(reduceMotion, 'useReduceTransparency').mockReturnValue(true);

    const { props } = makeTabBarProps(2);
    await render(<TabBar {...props} />);

    expect(screen.getByTestId('root-tab-bar-classic')).toBeVisible();
    expect(screen.queryByTestId('root-tab-bar-native-glass')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Lịch sử', selected: true })).toBeVisible();
  });

  test('disables pointer events and hides accessibility when collapsed on scroll', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    jest.spyOn(GlassEffect, 'isLiquidGlassAvailable').mockReturnValue(true);
    jest.spyOn(GlassEffect, 'isGlassEffectAPIAvailable').mockReturnValue(true);
    jest.spyOn(reduceMotion, 'useReduceTransparency').mockReturnValue(false);

    const { props } = makeTabBarProps(0);
    const onShowRequest = jest.fn();
    const { rerender } = await render(<TabBar {...props} hidden onShowRequest={onShowRequest} />);

    expect(screen.queryByTestId('root-tab-bar-animated-host')).toBeNull();
    const host = screen.getByTestId('root-tab-bar-animated-host', { includeHiddenElements: true });
    expect(host.props.pointerEvents).toBe('none');
    expect(host.props.accessibilityElementsHidden).toBe(true);

    const next = makeTabBarProps(1);
    await rerender(<TabBar {...next.props} hidden={false} onShowRequest={onShowRequest} />);
    expect(onShowRequest).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('root-tab-bar-animated-host').props.pointerEvents).toBe('box-none');
  });
});

describe('createTabBarScrollTracker', () => {
  test('hides when scrolling down past threshold and reappears when scrolling up', () => {
    const events: boolean[] = [];
    const tracker = createTabBarScrollTracker(hidden => events.push(hidden));
    const page = { contentHeight: 1600, layoutHeight: 700 };

    tracker.onScroll({ y: 0, ...page });
    tracker.onScroll({ y: 40, ...page });
    tracker.onScroll({ y: 70, ...page });
    expect(events).toEqual([true]);

    // Small upward tremor below threshold should not flicker
    tracker.onScroll({ y: 62, ...page });
    expect(events).toEqual([true]);

    // Deliberate scroll up reveals tab bar
    tracker.onScroll({ y: 48, ...page });
    expect(events).toEqual([true, false]);
  });

  test('never hides on short content or top elastic bounce rebound', () => {
    const events: boolean[] = [];
    const tracker = createTabBarScrollTracker(hidden => events.push(hidden));

    // Short non-scrollable content
    tracker.onScroll({ y: 0, contentHeight: 680, layoutHeight: 700 });
    tracker.onScroll({ y: 80, contentHeight: 680, layoutHeight: 700 });
    expect(events).toEqual([]);

    // Pull-to-refresh / top bounce rebound back toward 0
    const page = { contentHeight: 1600, layoutHeight: 700 };
    tracker.onScroll({ y: -40, ...page });
    tracker.onScroll({ y: -10, ...page });
    tracker.onScroll({ y: 5, ...page });
    expect(events).toEqual([]);
  });

  test('ignores bottom elastic bounce rebound and resets cleanly', () => {
    const events: boolean[] = [];
    const tracker = createTabBarScrollTracker(hidden => events.push(hidden));
    const page = { contentHeight: 1600, layoutHeight: 700 }; // maxScrollY = 900

    tracker.onScroll({ y: 100, ...page });
    tracker.onScroll({ y: 150, ...page });
    expect(events).toEqual([true]);

    // Bounce past bottom edge (930 -> 905) should not show tab bar
    tracker.onScroll({ y: 930, ...page });
    tracker.onScroll({ y: 905, ...page });
    expect(events).toEqual([true]);

    // Reset (e.g. tab switch) immediately shows tab bar
    tracker.reset();
    expect(events).toEqual([true, false]);
  });
});
