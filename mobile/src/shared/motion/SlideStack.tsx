import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, shadows } from '@/design/tokens';
import { projectMomentum, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';

export type SlideLayer = {
  key: string;
  content: ReactNode;
};

export type SlideStackProps = {
  base: ReactNode;
  layers: readonly SlideLayer[];
  /** Optional pop callback enabling interactive left-edge swipe-back on the top pushed screen. */
  onPop?: () => void;
};

type RenderEntry = SlideLayer & {
  exiting: boolean;
};

const PARALLAX_RATIO = 0.22;
const EDGE_HIT_WIDTH = 36;

function SlidePane({
  children,
  covered,
  isTopActive,
  exiting,
  width,
  instant,
  topDragProgress,
  isImmediateUnderTop,
  onPop,
  onExited,
}: {
  children: ReactNode;
  covered: boolean;
  isTopActive: boolean;
  exiting: boolean;
  width: number;
  instant: boolean;
  topDragProgress: SharedValue<number>;
  isImmediateUnderTop: boolean;
  onPop?: () => void;
  onExited?: () => void;
}) {
  const safeWidth = Math.max(width, 320);
  const translateX = useSharedValue(instant ? 0 : safeWidth);
  const edgeEligible = useSharedValue(false);
  const swiping = useSharedValue(false);
  const onExitedRef = useRef(onExited);

  useEffect(() => {
    onExitedRef.current = onExited;
  }, [onExited]);

  const notifyExited = useCallback(() => {
    onExitedRef.current?.();
  }, []);

  const notifyPop = useCallback(() => {
    onPop?.();
  }, [onPop]);

  useEffect(() => {
    const target = exiting ? safeWidth : covered ? -safeWidth * PARALLAX_RATIO : 0;

    if (instant) {
      translateX.set(target);
      if (exiting) notifyExited();
      return;
    }

    if (swiping.get() && !exiting) return;

    translateX.set(
      withSpring(target, SPRINGS.ui, finished => {
        if (finished && exiting) {
          scheduleOnRN(notifyExited);
        }
      }),
    );
  }, [covered, exiting, instant, notifyExited, safeWidth, swiping, translateX]);

  const edgePan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(isTopActive && !exiting && Boolean(onPop) && !instant)
        .hitSlop({ left: 0, width: EDGE_HIT_WIDTH })
        .activeOffsetX(10)
        .failOffsetX(-10)
        .failOffsetY([-18, 18])
        .onBegin(event => {
          edgeEligible.set(event.x <= EDGE_HIT_WIDTH);
        })
        .onStart(() => {
          if (!edgeEligible.get()) return;
          swiping.set(true);
          cancelAnimation(translateX);
        })
        .onUpdate(event => {
          if (!edgeEligible.get()) return;
          const nextX = Math.max(0, Math.min(safeWidth, event.translationX));
          translateX.set(nextX);
          topDragProgress.set(nextX / safeWidth);
        })
        .onEnd(event => {
          if (!edgeEligible.get()) return;
          const currentX = Math.max(0, event.translationX);
          const projectedX = currentX + projectMomentum(event.velocityX, 0.992);
          if (projectedX > safeWidth * 0.35) {
            topDragProgress.set(withSpring(1, SPRINGS.ui));
            translateX.set(
              withSpring(
                safeWidth,
                { ...SPRINGS.ui, velocity: Math.max(event.velocityX, 600) },
                finished => {
                  swiping.set(false);
                  if (finished) {
                    topDragProgress.set(0);
                    scheduleOnRN(notifyPop);
                  }
                },
              ),
            );
          } else {
            swiping.set(false);
            topDragProgress.set(withSpring(0, SPRINGS.ui));
            translateX.set(withSpring(0, { ...SPRINGS.ui, velocity: event.velocityX }));
          }
        })
        .onFinalize((_, success) => {
          const wasSwiping = swiping.get();
          edgeEligible.set(false);
          if (wasSwiping && !success) {
            swiping.set(false);
            topDragProgress.set(withSpring(0, SPRINGS.ui));
            translateX.set(withSpring(0, SPRINGS.ui));
          }
        }),
    [edgeEligible, exiting, instant, isTopActive, notifyPop, onPop, safeWidth, swiping, topDragProgress, translateX],
  );

  const paneStyle = useAnimatedStyle(() => {
    const parallaxOffset = isImmediateUnderTop
      ? topDragProgress.value * safeWidth * PARALLAX_RATIO
      : 0;
    return {
      transform: [{ translateX: translateX.value + parallaxOffset }],
    };
  });

  return (
    <GestureDetector gesture={edgePan}>
      <Animated.View
        pointerEvents={covered || exiting ? 'none' : 'auto'}
        accessibilityElementsHidden={covered || exiting}
        importantForAccessibility={covered || exiting ? 'no-hide-descendants' : 'auto'}
        style={[styles.layer, shadows.overlay, paneStyle]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * In-tab slide stack that keeps the base screen and any lower pushed screens mounted
 * while animating pushed screens in from the right and popped screens back to the right.
 * Supports interactive left-edge swipe-back when onPop is provided.
 */
export function SlideStack({ base, layers, onPop }: SlideStackProps) {
  const reduced = useReduceMotion();
  const instant = reduced || process.env.NODE_ENV === 'test';
  const { width } = useWindowDimensions();
  const safeWidth = Math.max(width, 320);

  const baseX = useSharedValue(0);
  const topDragProgress = useSharedValue(0);
  const [tracked, setTracked] = useState<{
    prevLayers: readonly SlideLayer[];
    exitingLayers: SlideLayer[];
  }>({ prevLayers: layers, exitingLayers: [] });

  if (tracked.prevLayers !== layers) {
    const prev = tracked.prevLayers;
    if (instant) {
      setTracked({ prevLayers: layers, exitingLayers: [] });
    } else {
      const currentKeys = new Set(layers.map(item => item.key));
      const removed = prev.filter(item => !currentKeys.has(item.key));
      const nextExiting = tracked.exitingLayers.filter(item => !currentKeys.has(item.key));
      for (const item of removed) {
        if (!nextExiting.some(existing => existing.key === item.key)) {
          nextExiting.push(item);
        }
      }
      setTracked({ prevLayers: layers, exitingLayers: nextExiting });
    }
  }

  const exitingLayers = instant ? [] : tracked.exitingLayers;

  const baseCovered = layers.length > 0;
  const baseDirectlyUnderTop = layers.length === 1;

  useEffect(() => {
    topDragProgress.set(0);
  }, [layers.length, topDragProgress]);

  useEffect(() => {
    const target = baseCovered ? -safeWidth * PARALLAX_RATIO : 0;
    if (instant) {
      baseX.set(target);
      return;
    }
    baseX.set(withSpring(target, SPRINGS.ui));
  }, [baseCovered, baseX, instant, safeWidth]);

  const baseStyle = useAnimatedStyle(() => {
    const parallaxOffset = baseDirectlyUnderTop
      ? topDragProgress.value * safeWidth * PARALLAX_RATIO
      : 0;
    return {
      transform: [{ translateX: baseX.value + parallaxOffset }],
    };
  });

  const entries: RenderEntry[] = [
    ...layers.map(item => ({ ...item, exiting: false })),
    ...exitingLayers
      .filter(item => !layers.some(active => active.key === item.key))
      .map(item => ({ ...item, exiting: true })),
  ];

  const activeCount = layers.length;

  return (
    <View style={styles.root}>
      <Animated.View
        pointerEvents={baseCovered ? 'none' : 'auto'}
        accessibilityElementsHidden={baseCovered}
        importantForAccessibility={baseCovered ? 'no-hide-descendants' : 'auto'}
        style={[styles.base, baseStyle]}
      >
        {base}
      </Animated.View>

      {entries.map((entry, idx) => {
        const covered = !entry.exiting && idx < activeCount - 1;
        const isTopActive = !entry.exiting && idx === activeCount - 1;
        const isImmediateUnderTop = !entry.exiting && activeCount >= 2 && idx === activeCount - 2;
        return (
          <SlidePane
            key={entry.key}
            covered={covered}
            isTopActive={isTopActive}
            isImmediateUnderTop={isImmediateUnderTop}
            exiting={entry.exiting}
            width={safeWidth}
            instant={instant}
            topDragProgress={topDragProgress}
            onPop={onPop}
            onExited={
              entry.exiting
                ? () => {
                  setTracked(cur => ({
                    ...cur,
                    exitingLayers: cur.exitingLayers.filter(item => item.key !== entry.key),
                  }));
                }
                : undefined
            }
          >
            {entry.content}
          </SlidePane>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.canvas,
  },
  base: {
    flex: 1,
  },
  layer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.canvas,
  },
});
