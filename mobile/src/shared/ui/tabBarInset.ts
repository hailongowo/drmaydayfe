import { createContext, useContext, useEffect } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

export const FloatingTabBarInsetContext = createContext(0);

export function useFloatingTabBarInset(): number {
  return useContext(FloatingTabBarInsetContext);
}

export type TabBarVisibilityController = {
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  show: () => void;
  acquireHide?: () => () => void;
};

export const TabBarVisibilityContext = createContext<TabBarVisibilityController | null>(null);

export function useTabBarVisibility(): TabBarVisibilityController | null {
  return useContext(TabBarVisibilityContext);
}

export function useHideTabBar(active = true) {
  const controller = useTabBarVisibility();
  useEffect(() => {
    if (!active || !controller?.acquireHide) return;
    return controller.acquireHide();
  }, [active, controller]);
}

export type ScrollMetrics = {
  y: number;
  contentHeight: number;
  layoutHeight: number;
};

const TOP_REVEAL_Y = 16;
const HIDE_START_Y = 48;
const HIDE_DELTA_THRESHOLD = 24;
const SHOW_DELTA_THRESHOLD = 16;
const MIN_SCROLLABLE_OVERFLOW = 24;

export function createTabBarScrollTracker(onHiddenChange: (hidden: boolean) => void) {
  let lastY: number | null = null;
  let accumulatedDy = 0;
  let hidden = false;

  const setHidden = (next: boolean) => {
    if (hidden === next) return;
    hidden = next;
    onHiddenChange(next);
  };

  return {
    reset() {
      lastY = null;
      accumulatedDy = 0;
      setHidden(false);
    },
    onScroll({ y, contentHeight, layoutHeight }: ScrollMetrics) {
      const hasMetrics = contentHeight > 0 && layoutHeight > 0;
      const maxScrollY = hasMetrics ? contentHeight - layoutHeight : Infinity;

      if (hasMetrics && maxScrollY <= MIN_SCROLLABLE_OVERFLOW) {
        lastY = Math.max(0, y);
        accumulatedDy = 0;
        setHidden(false);
        return;
      }

      if (y <= TOP_REVEAL_Y) {
        lastY = Math.max(0, y);
        accumulatedDy = 0;
        setHidden(false);
        return;
      }

      if (hasMetrics && y >= maxScrollY) {
        lastY = maxScrollY;
        accumulatedDy = 0;
        return;
      }

      if (lastY === null) {
        lastY = y;
        return;
      }

      const dy = y - lastY;
      lastY = y;
      if (Math.abs(dy) < 0.5) return;

      if ((dy > 0 && accumulatedDy < 0) || (dy < 0 && accumulatedDy > 0)) {
        accumulatedDy = 0;
      }
      accumulatedDy += dy;

      if (!hidden && y > HIDE_START_Y && accumulatedDy >= HIDE_DELTA_THRESHOLD) {
        accumulatedDy = 0;
        setHidden(true);
      } else if (hidden && accumulatedDy <= -SHOW_DELTA_THRESHOLD) {
        accumulatedDy = 0;
        setHidden(false);
      }
    },
  };
}
