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
import { FieldLabel } from './FieldLabel';

export type ScoreOption = {
  id: string;
  label: string;
  shortLabel?: string;
  detail?: string;
};

type Props = {
  label: string;
  required?: boolean;
  options: readonly ScoreOption[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

const THUMB_SIZE = 26;
const HALF_THUMB = THUMB_SIZE / 2;
const TRACK_HEIGHT = 6;
const DOT_SIZE = 12;

function resolveStopLabel(option: ScoreOption, index: number): string | null {
  if (index === 0) return null;
  if (option.shortLabel !== undefined) {
    const trimmed = option.shortLabel.trim();
    return trimmed ? trimmed : null;
  }
  const stripped = option.label
    .replace(/^\s*\d+\s*[·—–-]\s*/, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  return stripped || null;
}

export function ScoreSlider({ label, required, options, value, disabled = false, onChange }: Props) {
  const reduced = useReduceMotion();
  const activeIdx = options.findIndex(o => o.id === value);
  const activeOpt = activeIdx >= 0 ? options[activeIdx] : undefined;
  const count = Math.max(2, options.length);
  const maxIdx = count - 1;

  const [trackWidth, setTrackWidth] = useState(0);
  const usableWidth = Math.max(0, trackWidth - THUMB_SIZE);
  const stepSpacing = maxIdx > 0 ? usableWidth / maxIdx : 0;

  const thumbX = useSharedValue(0);
  const thumbScale = useSharedValue(1);
  const thumbOpacity = useSharedValue(activeIdx >= 0 ? 1 : 0);
  const usableWidthSV = useSharedValue(0);
  const maxIdxSV = useSharedValue(maxIdx);
  const lastStepIdx = useSharedValue(activeIdx);
  const dragging = useSharedValue(false);
  const initialized = useRef(false);

  useEffect(() => {
    usableWidthSV.set(usableWidth);
    maxIdxSV.set(maxIdx);
  }, [maxIdx, maxIdxSV, usableWidth, usableWidthSV]);

  useEffect(() => {
    lastStepIdx.set(activeIdx);
    if (dragging.get()) return;
    if (activeIdx < 0) {
      thumbOpacity.set(0);
      thumbX.set(0);
      return;
    }
    thumbOpacity.set(1);
    if (usableWidth <= 0) return;
    const target = (activeIdx / maxIdx) * usableWidth;
    if (!initialized.current || reduced) {
      thumbX.set(target);
      initialized.current = true;
      return;
    }
    thumbX.set(withSpring(target, SPRINGS.ui));
  }, [activeIdx, dragging, lastStepIdx, maxIdx, reduced, thumbOpacity, thumbX, usableWidth]);

  const commitIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(options.length - 1, idx));
      const targetOpt = options[clamped];
      if (!targetOpt || targetOpt.id === value) return;
      haptics.selection();
      onChange(targetOpt.id);
    },
    [onChange, options, value],
  );

  const handleTrackPress = useCallback(
    (locationX: number) => {
      if (disabled || usableWidth <= 0) return;
      const ratio = Math.max(0, Math.min(1, (locationX - HALF_THUMB) / usableWidth));
      commitIndex(Math.round(ratio * maxIdx));
    },
    [commitIndex, disabled, maxIdx, usableWidth],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .activeOffsetX([-4, 4])
        .failOffsetY([-14, 14])
        .onBegin(event => {
          dragging.set(true);
          cancelAnimation(thumbX);
          thumbScale.set(reduced ? 1 : withSpring(1.12, SPRINGS.ui));
          const width = usableWidthSV.get();
          const topIdx = maxIdxSV.get();
          if (width <= 0 || topIdx <= 0) return;
          const clampedX = Math.max(0, Math.min(width, event.x - HALF_THUMB));
          thumbX.set(clampedX);
          thumbOpacity.set(1);
          const nextIdx = Math.max(0, Math.min(topIdx, Math.round((clampedX / width) * topIdx)));
          if (nextIdx !== lastStepIdx.get()) {
            lastStepIdx.set(nextIdx);
            scheduleOnRN(commitIndex, nextIdx);
          }
        })
        .onUpdate(event => {
          const width = usableWidthSV.get();
          const topIdx = maxIdxSV.get();
          if (width <= 0 || topIdx <= 0) return;
          const clampedX = Math.max(0, Math.min(width, event.x - HALF_THUMB));
          thumbX.set(clampedX);
          thumbOpacity.set(1);
          const nextIdx = Math.max(0, Math.min(topIdx, Math.round((clampedX / width) * topIdx)));
          if (nextIdx !== lastStepIdx.get()) {
            lastStepIdx.set(nextIdx);
            scheduleOnRN(commitIndex, nextIdx);
          }
        })
        .onEnd(() => {
          dragging.set(false);
          thumbScale.set(reduced ? 1 : withSpring(1, SPRINGS.ui));
          const width = usableWidthSV.get();
          const topIdx = maxIdxSV.get();
          if (width <= 0 || topIdx <= 0) return;
          const snappedIdx = Math.max(0, Math.min(topIdx, lastStepIdx.get() >= 0 ? lastStepIdx.get() : 0));
          const target = (snappedIdx / topIdx) * width;
          if (reduced) thumbX.set(target);
          else thumbX.set(withSpring(target, SPRINGS.ui));
        })
        .onFinalize(() => {
          dragging.set(false);
          thumbScale.set(reduced ? 1 : withSpring(1, SPRINGS.ui));
        }),
    [commitIndex, disabled, dragging, lastStepIdx, maxIdxSV, reduced, thumbOpacity, thumbScale, thumbX, usableWidthSV],
  );

  const handleAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (disabled) return;
      if (event.nativeEvent.actionName === 'increment') {
        commitIndex(activeIdx < 0 ? 0 : activeIdx + 1);
      } else if (event.nativeEvent.actionName === 'decrement') {
        commitIndex(activeIdx < 0 ? 0 : activeIdx - 1);
      }
    },
    [activeIdx, commitIndex, disabled],
  );

  const thumbStyle = useAnimatedStyle(() => ({
    opacity: thumbOpacity.value,
    transform: [{ translateX: thumbX.value }, { scale: thumbScale.value }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: thumbOpacity.value > 0 ? thumbX.value : 0,
  }));

  const stopLabels = useMemo(
    () => options.map((opt, idx) => resolveStopLabel(opt, idx)),
    [options],
  );
  const needsTallTopRow = useMemo(
    () => stopLabels.some(text => text !== null && text.length > 12),
    [stopLabels],
  );

  return (
    <View style={[styles.card, disabled && styles.cardDisabled]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <FieldLabel variant="action" text={label} required={required} />
        </View>
        <View style={[styles.pill, activeIdx >= 0 && styles.pillActive]}>
          <TextBlock
            variant="caption"
            tone={activeIdx >= 0 ? 'onStrong' : 'primary'}
            tabular
            text={activeIdx >= 0 ? `${value}/${maxIdx}` : 'Chưa chọn'}
            style={styles.pillText}
          />
        </View>
      </View>

      <View
        style={styles.sliderBlock}
        onLayout={event => {
          const next = event.nativeEvent.layout.width;
          if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
        }}
      >
        {/* Top stop descriptions: stop 0 is intentionally empty; stops 1..3 show their short labels */}
        <View
          style={[
            styles.topLabelsRow,
            trackWidth > 0 && (needsTallTopRow ? styles.topLabelsRowTall : styles.topLabelsRowCompact),
            trackWidth <= 0 && styles.topLabelsFallbackRow,
          ]}
        >
          {options.map((opt, idx) => {
            const topText = stopLabels[idx];
            if (!topText) {
              return trackWidth <= 0 ? <View key={`top-${opt.id}`} style={styles.topFallbackSlot} /> : null;
            }
            const exact = opt.id === value;
            const isLast = idx === options.length - 1;
            const centerX = HALF_THUMB + idx * stepSpacing;
            const boxWidth = Math.max(58, Math.floor(stepSpacing - 4));
            const positionedStyle =
              trackWidth > 0
                ? isLast
                  ? {
                    position: 'absolute' as const,
                    bottom: 0,
                    right: 0,
                    maxWidth: Math.max(66, Math.floor(stepSpacing * 0.96)),
                    alignItems: 'flex-end' as const,
                  }
                  : {
                    position: 'absolute' as const,
                    bottom: 0,
                    left: Math.max(0, centerX - boxWidth / 2),
                    width: boxWidth,
                    alignItems: 'center' as const,
                  }
                : [styles.topFallbackSlot, isLast ? styles.alignEnd : styles.alignCenter];

            return (
              <Pressable
                key={`top-${opt.id}`}
                disabled={disabled}
                hitSlop={6}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                onPress={() => commitIndex(idx)}
                style={positionedStyle}
              >
                <TextBlock
                  variant="caption"
                  tone={exact ? 'primary' : 'inkMuted'}
                  text={topText}
                  style={[
                    styles.topLabelText,
                    isLast ? styles.textRight : styles.textCenter,
                    exact && styles.labelActive,
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        {/* Interactive 4-stop slider track */}
        <GestureDetector gesture={panGesture}>
          <Pressable
            style={styles.trackHitArea}
            disabled={disabled}
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            accessibilityValue={{
              min: 0,
              max: maxIdx,
              now: activeIdx >= 0 ? activeIdx : 0,
              text: activeOpt?.label ?? 'Chưa chọn',
            }}
            accessibilityActions={[
              { name: 'increment', label: `Tăng ${label}` },
              { name: 'decrement', label: `Giảm ${label}` },
            ]}
            onAccessibilityAction={handleAccessibilityAction}
            onPress={event => handleTrackPress(event.nativeEvent.locationX)}
          >
            <View style={styles.trackBase}>
              <Animated.View pointerEvents="none" style={[styles.trackFill, fillStyle]} />
            </View>
            <View pointerEvents="none" style={styles.dotsRow}>
              {options.map((opt, idx) => {
                const filled = activeIdx >= 0 && idx <= activeIdx;
                return (
                  <View
                    key={`dot-${opt.id}`}
                    style={[styles.stopDot, filled && styles.stopDotFilled]}
                  />
                );
              })}
            </View>
            <Animated.View pointerEvents="none" style={[styles.thumb, thumbStyle]} />
          </Pressable>
        </GestureDetector>

        {/* Bottom stop numbers (0, 1, 2, 3), aligned with each stop center */}
        <View style={styles.bottomNumbersRow}>
          {options.map((opt, idx) => {
            const exact = opt.id === value;
            return (
              <Pressable
                key={`num-${opt.id}`}
                disabled={disabled}
                hitSlop={{ top: 6, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={`${label}: ${opt.label}`}
                accessibilityState={{ selected: exact, disabled }}
                onPress={() => commitIndex(idx)}
                style={styles.numberSlot}
              >
                <TextBlock
                  variant="caption"
                  tone={exact ? 'primary' : 'inkMuted'}
                  tabular
                  text={opt.id}
                  style={[styles.numberText, exact && styles.labelActive]}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {!!activeOpt?.detail && (
        <View style={styles.detailRow}>
          <TextBlock variant="caption" tone="inkMuted" text={activeOpt.detail} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 10,
    ...shadows.card,
  },
  cardDisabled: {
    opacity: 0.6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  pillActive: {
    backgroundColor: colors.primary,
  },
  pillText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  sliderBlock: {
    gap: 2,
  },
  topLabelsRow: {
    position: 'relative',
    width: '100%',
  },
  topLabelsRowCompact: {
    minHeight: 20,
  },
  topLabelsRowTall: {
    minHeight: 34,
  },
  topLabelsFallbackRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  topFallbackSlot: {
    flex: 1,
  },
  alignCenter: {
    alignItems: 'center',
  },
  alignEnd: {
    alignItems: 'flex-end',
  },
  topLabelText: {
    fontSize: 12,
    lineHeight: 15,
  },
  textCenter: {
    textAlign: 'center',
  },
  textRight: {
    textAlign: 'right',
  },
  labelActive: {
    fontWeight: '700',
  },
  trackHitArea: {
    width: '100%',
    height: 40,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBase: {
    height: TRACK_HEIGHT,
    marginHorizontal: HALF_THUMB,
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
  dotsRow: {
    position: 'absolute',
    left: HALF_THUMB - DOT_SIZE / 2,
    right: HALF_THUMB - DOT_SIZE / 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stopDot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: 'rgba(0, 110, 105, 0.28)',
  },
  stopDotFilled: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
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
  bottomNumbersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  numberSlot: {
    width: THUMB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  numberText: {
    fontSize: 13,
    lineHeight: 18,
  },
  detailRow: {
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
});
