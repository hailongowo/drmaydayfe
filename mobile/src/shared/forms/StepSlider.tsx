import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type AccessibilityActionEvent, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, radius, shadows, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { TextBlock } from '@/shared/ui/TextBlock';

export type StepSliderProps = {
  label: string;
  min?: number;
  max?: number;
  step?: number;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
};

const THUMB_SIZE = 26;
const TRACK_HEIGHT = 6;

function snapValue(raw: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const clamped = Math.max(min, Math.min(max, raw));
  const steps = Math.round((clamped - min) / safeStep);
  return Math.max(min, Math.min(max, min + steps * safeStep));
}

export function StepSlider({
  label,
  min = 0,
  max = 10,
  step = 1,
  value,
  disabled = false,
  onChange,
}: StepSliderProps) {
  const reduced = useReduceMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const safeRange = Math.max(1, max - min);
  const safeStep = step > 0 ? step : 1;
  const stepCount = Math.floor(safeRange / safeStep);
  const clampedValue = snapValue(value, min, max, safeStep);
  const usableWidth = Math.max(0, trackWidth - THUMB_SIZE);

  const thumbX = useSharedValue(0);
  const thumbScale = useSharedValue(1);
  const usableWidthSV = useSharedValue(0);
  const lastValueSV = useSharedValue(clampedValue);
  const dragging = useSharedValue(false);
  const initialized = useRef(false);

  useEffect(() => {
    usableWidthSV.set(usableWidth);
  }, [usableWidth, usableWidthSV]);

  useEffect(() => {
    lastValueSV.set(clampedValue);
    if (usableWidth <= 0 || dragging.get()) return;
    const ratio = (clampedValue - min) / safeRange;
    const target = ratio * usableWidth;
    if (!initialized.current || reduced) {
      thumbX.set(target);
      initialized.current = true;
      return;
    }
    thumbX.set(withSpring(target, SPRINGS.ui));
  }, [clampedValue, dragging, lastValueSV, min, reduced, safeRange, thumbX, usableWidth]);

  const commitValue = useCallback(
    (next: number) => {
      const snapped = snapValue(next, min, max, safeStep);
      if (snapped === clampedValue) return;
      haptics.selection();
      onChange(snapped);
    },
    [clampedValue, max, min, onChange, safeStep],
  );

  const handleTrackPress = useCallback(
    (locationX: number) => {
      if (disabled || usableWidth <= 0) return;
      const ratio = Math.max(0, Math.min(1, (locationX - THUMB_SIZE / 2) / usableWidth));
      commitValue(min + ratio * safeRange);
    },
    [commitValue, disabled, min, safeRange, usableWidth],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .activeOffsetX([-4, 4])
        .failOffsetY([-14, 14])
        .onBegin(() => {
          dragging.set(true);
          cancelAnimation(thumbX);
          thumbScale.set(reduced ? 1 : withSpring(1.12, SPRINGS.ui));
        })
        .onUpdate(event => {
          const width = usableWidthSV.get();
          if (width <= 0) return;
          const clampedX = Math.max(0, Math.min(width, event.x - THUMB_SIZE / 2));
          thumbX.set(clampedX);
          const ratio = clampedX / width;
          const steps = Math.round((ratio * safeRange) / safeStep);
          const next = Math.max(min, Math.min(max, min + steps * safeStep));
          if (next !== lastValueSV.get()) {
            lastValueSV.set(next);
            scheduleOnRN(commitValue, next);
          }
        })
        .onEnd(() => {
          dragging.set(false);
          thumbScale.set(reduced ? 1 : withSpring(1, SPRINGS.ui));
          const width = usableWidthSV.get();
          if (width <= 0) return;
          const target = ((lastValueSV.get() - min) / safeRange) * width;
          if (reduced) thumbX.set(target);
          else thumbX.set(withSpring(target, SPRINGS.ui));
        })
        .onFinalize(() => {
          dragging.set(false);
          thumbScale.set(reduced ? 1 : withSpring(1, SPRINGS.ui));
        }),
    [commitValue, disabled, dragging, lastValueSV, max, min, reduced, safeRange, safeStep, thumbScale, thumbX, usableWidthSV],
  );

  const handleAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (disabled) return;
      if (event.nativeEvent.actionName === 'increment') {
        commitValue(clampedValue + safeStep);
      } else if (event.nativeEvent.actionName === 'decrement') {
        commitValue(clampedValue - safeStep);
      }
    },
    [clampedValue, commitValue, disabled, safeStep],
  );

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }, { scale: thumbScale.value }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: thumbX.value,
  }));

  const ticks = useMemo(() => {
    const count = Math.min(20, Math.max(0, stepCount));
    return Array.from({ length: count + 1 }, (_, i) => i);
  }, [stepCount]);

  return (
    <View style={[styles.container, disabled && styles.disabled]}>
      <View style={styles.header}>
        <TextBlock variant="action" tone="ink" text={label} />
        <View style={[styles.valuePill, clampedValue > min && styles.valuePillActive]}>
          <TextBlock
            variant="caption"
            tone={clampedValue > min ? 'onStrong' : 'primary'}
            tabular
            text={String(clampedValue)}
            style={styles.valueText}
          />
        </View>
      </View>

      <View style={styles.sliderRow}>
        <TextBlock variant="caption" tone="inkMuted" tabular text={String(min)} style={styles.boundLabel} />
        <GestureDetector gesture={panGesture}>
          <Pressable
            style={styles.trackHitArea}
            disabled={disabled}
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            accessibilityValue={{ min, max, now: clampedValue }}
            accessibilityActions={[
              { name: 'increment', label: `Tăng ${label}` },
              { name: 'decrement', label: `Giảm ${label}` },
            ]}
            onAccessibilityAction={handleAccessibilityAction}
            onPress={event => handleTrackPress(event.nativeEvent.locationX)}
            onLayout={event => {
              const next = event.nativeEvent.layout.width;
              if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
            }}
          >
            <View style={styles.trackBase}>
              <Animated.View pointerEvents="none" style={[styles.trackFill, fillStyle]} />
              <View pointerEvents="none" style={styles.ticksRow}>
                {ticks.map(idx => (
                  <View key={idx} style={styles.tickDot} />
                ))}
              </View>
            </View>
            <Animated.View pointerEvents="none" style={[styles.thumb, thumbStyle]} />
          </Pressable>
        </GestureDetector>
        <TextBlock variant="caption" tone="inkMuted" tabular text={String(max)} style={styles.boundLabelRight} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  disabled: {
    opacity: 0.55,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  valuePill: {
    minWidth: 34,
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  valuePillActive: {
    backgroundColor: colors.primary,
  },
  valueText: {
    fontWeight: '600',
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  boundLabel: {
    minWidth: 16,
    textAlign: 'left',
  },
  boundLabelRight: {
    minWidth: 20,
    textAlign: 'right',
  },
  trackHitArea: {
    flex: 1,
    height: 44,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBase: {
    height: TRACK_HEIGHT,
    marginHorizontal: THUMB_SIZE / 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  trackFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  ticksRow: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  tickDot: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.14)',
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 2.5,
    borderColor: colors.primary,
    ...shadows.pill,
  },
});
