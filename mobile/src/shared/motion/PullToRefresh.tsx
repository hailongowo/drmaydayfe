import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { rubberband, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { TextBlock } from '@/shared/ui/TextBlock';
import { waitMinDelay } from '@/shared/utils/reloadDelay';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING_SIZE = 32;
const RING_STROKE = 2.6;
const RING_RADIUS = (RING_SIZE - RING_STROKE * 2) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const PULL_THRESHOLD = 68;
const HOLD_HEIGHT = 68;

type PullPhase = 'idle' | 'pulling' | 'ready' | 'refreshing';

export type PullScrollProps = {
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollEndDrag: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
  bounces: boolean;
  alwaysBounceVertical: boolean;
  overScrollMode: 'always' | 'auto' | 'never';
};

export type PullToRefreshProps = {
  onRefresh: () => void | Promise<void>;
  refreshing?: boolean;
  children: (scrollProps: PullScrollProps) => ReactNode;
};

/**
 * Fluid pull-to-refresh container with 1:1 circular SVG ring fill,
 * soft rubber-band resistance, threshold haptics, and min 1s refresh hold.
 *
 * Uses an absolute-positioned indicator + GPU translateY so the ScrollView frame
 * never shifts during pull (preventing iOS overscroll layout feedback loops).
 */
export function PullToRefresh({ onRefresh, refreshing = false, children }: PullToRefreshProps) {
  const reduced = useReduceMotion();
  const isIOS = Platform.OS === 'ios';

  const [pullPhase, setPullPhase] = useState<'idle' | 'pulling' | 'ready'>('idle');
  const [refreshSeq, setRefreshSeq] = useState(0);
  // True ONLY while a user-initiated pull-to-refresh cycle is in flight.
  const [userRefreshActive, setUserRefreshActive] = useState(false);
  const [minDelayDone, setMinDelayDone] = useState(true);

  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  const scrollY = useSharedValue(0);
  const touchStartY = useSharedValue(0);
  const touchStartX = useSharedValue(0);
  // Live pull distance (px) used for indicator opacity & SVG ring fill.
  const pullY = useSharedValue(0);
  // GPU translateY applied to the content wrapper (Android pull + both platforms' refreshing hold).
  const contentShiftY = useSharedValue(0);
  const isRefreshingSV = useSharedValue(0);
  // 0 = idle, 1 = pulling, 2 = ready
  const phaseSV = useSharedValue<0 | 1 | 2>(0);
  const spin = useSharedValue(0);

  // Keep the indicator open until BOTH min 1s delay and parent `refreshing` settle.
  const activeRefreshing = userRefreshActive && (!minDelayDone || refreshing);
  const phase: PullPhase = activeRefreshing ? 'refreshing' : pullPhase;

  useEffect(() => {
    if (refreshSeq === 0) return;
    let active = true;
    const startedAt = Date.now();
    void Promise.resolve(onRefreshRef.current())
      .catch(() => {
        // Screen handles its own error state.
      })
      .finally(() => {
        void waitMinDelay(startedAt).then(() => {
          if (active) {
            setMinDelayDone(true);
          }
        });
      });
    return () => {
      active = false;
    };
  }, [refreshSeq]);

  // Once min delay is done and parent loading finishes, end the user refresh session.
  useEffect(() => {
    if (userRefreshActive && minDelayDone && !refreshing) {
      const frame = requestAnimationFrame(() => {
        setUserRefreshActive(false);
        setPullPhase('idle');
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [minDelayDone, refreshing, userRefreshActive]);

  useEffect(() => {
    isRefreshingSV.set(activeRefreshing ? 1 : 0);
    if (activeRefreshing) {
      pullY.set(HOLD_HEIGHT);
      contentShiftY.set(reduced ? HOLD_HEIGHT : withSpring(HOLD_HEIGHT, SPRINGS.ui));
      if (!reduced) {
        spin.set(0);
        spin.set(
          withRepeat(
            withTiming(360, { duration: 900, easing: Easing.linear }),
            -1,
            false,
          ),
        );
      }
    } else {
      cancelAnimation(spin);
      spin.set(0);
      phaseSV.set(0);
      pullY.set(reduced ? 0 : withSpring(0, SPRINGS.ui));
      contentShiftY.set(reduced ? 0 : withSpring(0, SPRINGS.ui));
    }
  }, [activeRefreshing, contentShiftY, isRefreshingSV, phaseSV, pullY, reduced, spin]);

  const updatePullPhase = useCallback((next: 'idle' | 'pulling' | 'ready') => {
    setPullPhase(prev => (prev === next ? prev : next));
  }, []);

  const fireThresholdHaptic = useCallback(() => {
    haptics.impact('medium');
  }, []);

  const triggerRefresh = useCallback(() => {
    haptics.impact('light');
    setMinDelayDone(false);
    setUserRefreshActive(true);
    setRefreshSeq(n => n + 1);
  }, []);

  // iOS: drive pull 1:1 from native UIScrollView negative overscroll.
  // Because the indicator is position: absolute, ScrollView's frame NEVER moves during pull.
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      scrollY.set(y);

      if (!isIOS || isRefreshingSV.get() === 1) return;

      if (y < 0) {
        const pulled = Math.min(-y, 120);
        pullY.set(pulled);
        if (pulled >= PULL_THRESHOLD) {
          if (phaseSV.get() !== 2) {
            phaseSV.set(2);
            fireThresholdHaptic();
            updatePullPhase('ready');
          }
        } else if (pulled > 4) {
          if (phaseSV.get() !== 1) {
            phaseSV.set(1);
            updatePullPhase('pulling');
          }
        }
      } else if (pullY.get() > 0) {
        pullY.set(0);
        if (phaseSV.get() !== 0) {
          phaseSV.set(0);
          updatePullPhase('idle');
        }
      }
    },
    [fireThresholdHaptic, isIOS, isRefreshingSV, phaseSV, pullY, scrollY, updatePullPhase],
  );

  const handleScrollEndDrag = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!isIOS || isRefreshingSV.get() === 1) return;
      const pulled = Math.max(0, -event.nativeEvent.contentOffset.y);
      if (pulled >= PULL_THRESHOLD || phaseSV.get() === 2) {
        isRefreshingSV.set(1);
        phaseSV.set(0);
        pullY.set(HOLD_HEIGHT);
        contentShiftY.set(reduced ? HOLD_HEIGHT : withSpring(HOLD_HEIGHT, SPRINGS.ui));
        triggerRefresh();
      } else if (phaseSV.get() !== 0) {
        phaseSV.set(0);
        updatePullPhase('idle');
      }
    },
    [contentShiftY, isIOS, isRefreshingSV, phaseSV, pullY, reduced, triggerRefresh, updatePullPhase],
  );

  // Android: only activate Pan when scrolled to top and dragging downward; fail immediately for normal scrolling.
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!isIOS)
        .manualActivation(true)
        .onTouchesDown(event => {
          const touch = event.allTouches[0];
          if (touch) {
            touchStartY.set(touch.absoluteY);
            touchStartX.set(touch.absoluteX);
          }
        })
        .onTouchesMove((event, stateManager) => {
          if (isRefreshingSV.get() === 1 || scrollY.get() > 2) {
            stateManager.fail();
            return;
          }
          const touch = event.allTouches[0];
          if (!touch) return;
          const dy = touch.absoluteY - touchStartY.get();
          const dx = Math.abs(touch.absoluteX - touchStartX.get());
          if (dx > 20 || dy < -6) {
            stateManager.fail();
          } else if (dy > 10 && dy > dx) {
            stateManager.activate();
          }
        })
        .onBegin(() => {
          if (isRefreshingSV.get() === 1) return;
          phaseSV.set(0);
        })
        .onUpdate(event => {
          if (isRefreshingSV.get() === 1) return;
          if (scrollY.get() > 4 || event.translationY <= 0) {
            if (pullY.get() > 0) {
              pullY.set(0);
              contentShiftY.set(0);
            }
            if (phaseSV.get() !== 0) {
              phaseSV.set(0);
              scheduleOnRN(updatePullPhase, 'idle');
            }
            return;
          }
          const damped = rubberband(event.translationY, 180, 0.55);
          pullY.set(damped);
          contentShiftY.set(damped);

          if (damped >= PULL_THRESHOLD) {
            if (phaseSV.get() !== 2) {
              phaseSV.set(2);
              scheduleOnRN(fireThresholdHaptic);
              scheduleOnRN(updatePullPhase, 'ready');
            }
          } else if (phaseSV.get() !== 1) {
            phaseSV.set(1);
            scheduleOnRN(updatePullPhase, 'pulling');
          }
        })
        .onEnd(() => {
          if (isRefreshingSV.get() === 1) return;
          if (pullY.get() >= PULL_THRESHOLD) {
            isRefreshingSV.set(1);
            phaseSV.set(0);
            pullY.set(HOLD_HEIGHT);
            contentShiftY.set(reduced ? HOLD_HEIGHT : withSpring(HOLD_HEIGHT, SPRINGS.ui));
            scheduleOnRN(triggerRefresh);
          } else {
            if (phaseSV.get() !== 0) {
              phaseSV.set(0);
              scheduleOnRN(updatePullPhase, 'idle');
            }
            pullY.set(reduced ? 0 : withSpring(0, SPRINGS.ui));
            contentShiftY.set(reduced ? 0 : withSpring(0, SPRINGS.ui));
          }
        })
        .onFinalize(() => {
          if (isRefreshingSV.get() === 0 && pullY.get() > 0) {
            if (phaseSV.get() !== 0) {
              phaseSV.set(0);
              scheduleOnRN(updatePullPhase, 'idle');
            }
            pullY.set(reduced ? 0 : withSpring(0, SPRINGS.ui));
            contentShiftY.set(reduced ? 0 : withSpring(0, SPRINGS.ui));
          }
        }),
    [
      contentShiftY,
      fireThresholdHaptic,
      isIOS,
      isRefreshingSV,
      phaseSV,
      pullY,
      reduced,
      scrollY,
      touchStartX,
      touchStartY,
      triggerRefresh,
      updatePullPhase,
    ],
  );

  const indicatorStyle = useAnimatedStyle(() => {
    const p = Math.max(0, pullY.value);
    const opacity = interpolate(p, [0, 14, PULL_THRESHOLD * 0.75], [0, 0.65, 1], Extrapolation.CLAMP);
    const translateY = interpolate(p, [0, PULL_THRESHOLD], [-14, 0], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }],
    };
  });

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.max(0, contentShiftY.value) }],
  }));

  const ringWrapStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }],
  }));

  const progressCircleProps = useAnimatedProps(() => {
    if (isRefreshingSV.value === 1) {
      return {
        strokeDashoffset: RING_CIRCUMFERENCE * 0.28,
      };
    }
    const progress = interpolate(pullY.value, [8, PULL_THRESHOLD], [0, 1], Extrapolation.CLAMP);
    return {
      strokeDashoffset: RING_CIRCUMFERENCE * (1 - progress),
    };
  });

  const hintText =
    phase === 'refreshing'
      ? 'Đang tải lại…'
      : phase === 'ready'
        ? 'Thả tay để tải lại'
        : 'Kéo tiếp để tải lại trang';

  const scrollProps: PullScrollProps = {
    onScroll: handleScroll,
    onScrollEndDrag: handleScrollEndDrag,
    scrollEventThrottle: 16,
    bounces: isIOS,
    alwaysBounceVertical: isIOS,
    overScrollMode: 'always',
  };

  return (
    <View style={styles.root}>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden={phase === 'idle'}
        style={[styles.indicatorWrap, indicatorStyle]}
      >
        <Animated.View style={[styles.ringWrap, ringWrapStyle]}>
          <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.divider}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            <AnimatedCircle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.primary}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={RING_CIRCUMFERENCE}
              animatedProps={progressCircleProps}
              rotation={-90}
              originX={RING_SIZE / 2}
              originY={RING_SIZE / 2}
            />
          </Svg>
        </Animated.View>
        <TextBlock variant="caption" tone="primary" text={hintText} />
      </Animated.View>

      {isIOS ? (
        <Animated.View style={[styles.content, contentStyle]}>
          {children(scrollProps)}
        </Animated.View>
      ) : (
        <GestureDetector gesture={panGesture}>
          <Animated.View style={[styles.content, contentStyle]}>
            {children(scrollProps)}
          </Animated.View>
        </GestureDetector>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  indicatorWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: HOLD_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: space.padding,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
});
