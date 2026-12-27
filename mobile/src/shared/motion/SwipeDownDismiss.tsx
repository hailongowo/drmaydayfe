import { type ReactNode, useCallback, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { projectMomentum, rubberband, SPRINGS } from './springs';
import { useReduceMotion } from './useReduceMotion';

type Props = {
  children: ReactNode;
  enabled?: boolean;
  backgroundColor?: string;
  onDismiss: () => void;
};

/**
 * Full-screen dark media overlay wrapper supporting 1:1 vertical drag-to-dismiss
 * with progressive backdrop fade, rubber-banding upward, and velocity momentum projection.
 */
export function SwipeDownDismiss({
  children,
  enabled = true,
  backgroundColor = 'rgba(16, 30, 29, 0.96)',
  onDismiss,
}: Props) {
  const reduced = useReduceMotion();
  const { height } = useWindowDimensions();
  const dismissDistance = Math.max(height, 720);
  const dragY = useSharedValue(0);
  const dismissing = useSharedValue(false);

  const finishDismiss = useCallback(() => {
    onDismiss();
  }, [onDismiss]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .activeOffsetY(10)
        .failOffsetY(-10)
        .failOffsetX([-24, 24])
        .onBegin(() => {
          dismissing.set(false);
          cancelAnimation(dragY);
        })
        .onUpdate(event => {
          const raw = event.translationY;
          dragY.set(raw < 0 ? rubberband(raw, dismissDistance * 0.25, 0.4) : raw);
        })
        .onEnd(event => {
          const currentY = Math.max(0, event.translationY);
          const projectedY = currentY + projectMomentum(event.velocityY, 0.992);
          const threshold = Math.min(dismissDistance * 0.22, 150);

          if (projectedY > threshold) {
            dismissing.set(true);
            if (reduced) {
              scheduleOnRN(finishDismiss);
              return;
            }
            dragY.set(
              withSpring(
                dismissDistance,
                { ...SPRINGS.ui, velocity: Math.max(event.velocityY, 600) },
                finished => {
                  if (finished && dismissing.get()) {
                    scheduleOnRN(finishDismiss);
                  }
                },
              ),
            );
            return;
          }

          if (reduced) {
            dragY.set(0);
          } else {
            dragY.set(withSpring(0, { ...SPRINGS.sheet, velocity: event.velocityY }));
          }
        }),
    [dismissDistance, dismissing, dragY, enabled, finishDismiss, reduced],
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragY.value, [0, dismissDistance * 0.45], [1, 0.15], Extrapolation.CLAMP),
  }));

  const contentStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: dragY.value },
      { scale: interpolate(dragY.value, [0, dismissDistance * 0.5], [1, 0.92], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <GestureHandlerRootView style={styles.host}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor }, backdropStyle]}
      />
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.content, contentStyle]}>{children}</Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
