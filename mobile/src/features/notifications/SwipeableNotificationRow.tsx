import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { projectMomentum, rubberband, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';

type Props = {
  children: ReactNode;
  onDelete: () => Promise<boolean> | boolean | void;
  onDismissed?: () => void;
  disabled?: boolean;
  itemGap?: number;
  testID?: string;
};

export function SwipeableNotificationRow({
  children,
  onDelete,
  onDismissed,
  disabled = false,
  itemGap = space.gap,
  testID,
}: Props) {
  const reduced = useReduceMotion();
  const callbacksRef = useRef({ onDelete, onDismissed });
  const handledRequestRef = useRef<{ velocityX: number } | null>(null);
  const [deleteRequest, setDeleteRequest] = useState<{ velocityX: number } | null>(null);
  const rowWidth = useSharedValue(320);
  const measuredHeight = useSharedValue(0);
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const collapse = useSharedValue(1);
  const deleting = useSharedValue(false);
  const crossedThreshold = useSharedValue(false);

  useEffect(() => {
    callbacksRef.current = { onDelete, onDismissed };
  }, [onDelete, onDismissed]);

  const fireThresholdHaptic = useCallback(() => {
    haptics.impact('medium');
  }, []);

  const triggerDelete = useCallback((velocityX: number) => {
    setDeleteRequest({ velocityX });
  }, []);

  const restoreRow = useCallback(() => {
    deleting.set(false);
    if (reduced) {
      collapse.set(1);
      translateX.set(0);
      return;
    }
    collapse.set(withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) }));
    translateX.set(withSpring(0, SPRINGS.ui));
  }, [collapse, deleting, reduced, translateX]);

  useEffect(() => {
    if (!deleteRequest || handledRequestRef.current === deleteRequest) return;
    handledRequestRef.current = deleteRequest;

    let result: Promise<boolean> | boolean | void;
    try {
      result = callbacksRef.current.onDelete();
    } catch {
      restoreRow();
      return;
    }

    if (result === false) {
      restoreRow();
      return;
    }

    haptics.notification('warning');

    let live = true;
    let settled = false;
    let animationDone = false;
    let deleteResult: boolean | undefined;

    const tryComplete = () => {
      if (settled) return;
      if (deleteResult === false) {
        settled = true;
        if (live) {
          cancelAnimation(translateX);
          cancelAnimation(collapse);
          restoreRow();
        }
        return;
      }
      if (deleteResult === true && animationDone) {
        settled = true;
        callbacksRef.current.onDismissed?.();
      }
    };

    const markAnimationDone = () => {
      animationDone = true;
      tryComplete();
    };

    const offscreenX = -Math.max(rowWidth.get(), 360);
    if (reduced) {
      translateX.set(offscreenX);
      collapse.set(0);
      animationDone = true;
    } else {
      translateX.set(
        withSpring(
          offscreenX,
          { ...SPRINGS.ui, velocity: Math.min(deleteRequest.velocityX, -500) },
          finished => {
            if (!finished) {
              scheduleOnRN(markAnimationDone);
              return;
            }
            collapse.set(
              withTiming(
                0,
                { duration: 220, easing: Easing.out(Easing.cubic) },
                () => {
                  scheduleOnRN(markAnimationDone);
                },
              ),
            );
          },
        ),
      );
    }

    void Promise.resolve(result)
      .catch(() => false)
      .then(res => {
        deleteResult = res !== false;
        tryComplete();
      });

    return () => {
      live = false;
      animationDone = true;
      tryComplete();
    };
  }, [collapse, deleteRequest, reduced, restoreRow, rowWidth, translateX]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .activeOffsetX([-8, 8])
        .failOffsetY([-12, 12])
        .onBegin(() => {
          if (deleting.get()) return;
          cancelAnimation(translateX);
          startX.set(translateX.get());
          crossedThreshold.set(false);
        })
        .onUpdate(event => {
          if (deleting.get()) return;
          const width = Math.max(rowWidth.get(), 280);
          const raw = startX.get() + event.translationX;
          const nextX = raw > 0 ? rubberband(raw, width * 0.25, 0.35) : raw;
          translateX.set(nextX);

          const threshold = -Math.max(120, width * 0.4);
          if (nextX <= threshold && !crossedThreshold.get()) {
            crossedThreshold.set(true);
            scheduleOnRN(fireThresholdHaptic);
          } else if (nextX > threshold + 12 && crossedThreshold.get()) {
            crossedThreshold.set(false);
          }
        })
        .onEnd(event => {
          if (deleting.get()) return;
          const width = Math.max(rowWidth.get(), 280);
          const currentX = startX.get() + event.translationX;
          const projectedX = currentX + projectMomentum(event.velocityX, 0.99);
          const releaseThreshold = -Math.max(120, width * 0.4);

          if (currentX < -36 && projectedX <= releaseThreshold) {
            deleting.set(true);
            scheduleOnRN(triggerDelete, event.velocityX);
          } else {
            if (reduced) {
              translateX.set(0);
            } else {
              translateX.set(
                withSpring(0, {
                  ...SPRINGS.momentum,
                  velocity: event.velocityX,
                }),
              );
            }
          }
        }),
    [
      crossedThreshold,
      deleting,
      disabled,
      fireThresholdHaptic,
      reduced,
      rowWidth,
      startX,
      translateX,
      triggerDelete,
    ],
  );

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0) rowWidth.set(width);
    if (!deleting.get() && height > 0 && Math.abs(height - measuredHeight.get()) > 1) {
      measuredHeight.set(Math.ceil(height));
    }
  }

  const outerStyle = useAnimatedStyle(() => {
    if (measuredHeight.value <= 0) {
      return { marginBottom: itemGap };
    }
    return {
      height: interpolate(collapse.value, [0, 1], [0, measuredHeight.value]),
      marginBottom: interpolate(collapse.value, [0, 1], [0, itemGap]),
      opacity: collapse.value,
    };
  });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-40, -6, 0], [1, 0.75, 0], Extrapolation.CLAMP),
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: interpolate(translateX.value, [-140, -64, 0], [1.18, 1, 0.72], Extrapolation.CLAMP),
      },
    ],
  }));

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <Animated.View testID={testID} style={[styles.outer, outerStyle]}>
      <View onLayout={handleLayout} style={styles.inner}>
        <Animated.View pointerEvents="none" style={[styles.deleteBackdrop, backdropStyle]}>
          <Animated.View style={iconStyle}>
            <Icon name="trash" color={colors.onStrong} size={24} />
          </Animated.View>
        </Animated.View>

        <GestureDetector gesture={panGesture}>
          <Animated.View style={rowStyle}>{children}</Animated.View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    overflow: 'hidden',
  },
  inner: {
    position: 'relative',
  },
  deleteBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.card,
    backgroundColor: colors.danger,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: space.group,
  },
});
