import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
import { CheckMorphIcon } from '@/shared/motion/MorphingIcons';
import { PressableScale } from '@/shared/motion/PressableScale';
import { rubberband, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { TextBlock } from '@/shared/ui/TextBlock';
import { FieldLabel } from './FieldLabel';

export type ScoreOption = {
  id: string;
  label: string;
};

type Props = {
  label: string;
  required?: boolean;
  options: readonly ScoreOption[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

const TRACK_PAD = 4;

export function ScoreSlider({ label, required, options, value, disabled = false, onChange }: Props) {
  const reduced = useReduceMotion();
  const activeIdx = options.findIndex(o => o.id === value);
  const [trackWidth, setTrackWidth] = useState(0);
  const count = Math.max(1, options.length);
  const innerWidth = Math.max(0, trackWidth - TRACK_PAD * 2);
  const segWidth = innerWidth > 0 ? innerWidth / count : 0;

  const thumbX = useSharedValue(0);
  const segWidthSV = useSharedValue(0);
  const countSV = useSharedValue(count);
  const lastStepIdx = useSharedValue(-1);
  const dragging = useSharedValue(false);
  const initialized = useRef(false);

  useEffect(() => {
    segWidthSV.set(segWidth);
    countSV.set(count);
  }, [count, countSV, segWidth, segWidthSV]);

  useEffect(() => {
    if (activeIdx < 0 || segWidth <= 0 || dragging.get()) return;
    const target = activeIdx * segWidth;
    lastStepIdx.set(activeIdx);
    if (!initialized.current || reduced) {
      thumbX.set(target);
      initialized.current = true;
      return;
    }
    thumbX.set(withSpring(target, SPRINGS.ui));
  }, [activeIdx, dragging, lastStepIdx, reduced, segWidth, thumbX]);

  const commitIndex = useCallback(
    (idx: number) => {
      const targetOpt = options[idx];
      if (!targetOpt || targetOpt.id === value) return;
      haptics.selection();
      onChange(targetOpt.id);
    },
    [onChange, options, value],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .activeOffsetX([-6, 6])
        .failOffsetY([-14, 14])
        .onBegin(() => {
          dragging.set(true);
          cancelAnimation(thumbX);
        })
        .onUpdate(event => {
          const sw = segWidthSV.get();
          const cnt = countSV.get();
          if (sw <= 0 || cnt <= 0) return;
          const maxPos = (cnt - 1) * sw;
          const raw = event.x - TRACK_PAD - sw / 2;
          let clamped = raw;
          if (raw < 0) clamped = rubberband(raw, sw * 0.5, 0.4);
          else if (raw > maxPos) clamped = maxPos + rubberband(raw - maxPos, sw * 0.5, 0.4);
          thumbX.set(clamped);

          const nextIdx = Math.max(0, Math.min(cnt - 1, Math.round(raw / sw)));
          if (nextIdx !== lastStepIdx.get()) {
            lastStepIdx.set(nextIdx);
            scheduleOnRN(commitIndex, nextIdx);
          }
        })
        .onEnd(() => {
          dragging.set(false);
          const sw = segWidthSV.get();
          const cnt = countSV.get();
          if (sw <= 0 || cnt <= 0) return;
          const snappedIdx = Math.max(0, Math.min(cnt - 1, lastStepIdx.get() >= 0 ? lastStepIdx.get() : 0));
          const target = snappedIdx * sw;
          if (reduced) thumbX.set(target);
          else thumbX.set(withSpring(target, SPRINGS.ui));
        })
        .onFinalize(() => {
          dragging.set(false);
        }),
    [commitIndex, countSV, disabled, dragging, lastStepIdx, reduced, segWidthSV, thumbX],
  );

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <FieldLabel variant="action" text={label} required={required} />
        </View>
        <View style={[styles.pill, activeIdx >= 0 && styles.pillActive]}>
          <TextBlock
            variant="caption"
            tone={activeIdx >= 0 ? 'onStrong' : 'primary'}
            tabular
            text={activeIdx >= 0 ? `${value}/3` : 'Chưa chọn'}
            style={styles.pillText}
          />
        </View>
      </View>

      {/* Interactive 1:1 draggable segmented slider track */}
      <GestureDetector gesture={panGesture}>
        <View
          style={styles.trackTray}
          onLayout={event => {
            const next = event.nativeEvent.layout.width;
            if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
          }}
        >
          {activeIdx >= 0 && segWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingThumb,
                { width: segWidth },
                thumbStyle,
              ]}
            />
          )}
          {options.map((opt, idx) => {
            const filled = activeIdx >= 0 && idx <= activeIdx;
            const exact = opt.id === value;
            return (
              <PressableScale
                key={`seg-${opt.id}`}
                scaleTo={0.94}
                containerStyle={styles.segmentSlot}
                accessibilityRole="button"
                accessibilityLabel={`${label} mức ${opt.id}`}
                accessibilityState={{ selected: exact, disabled }}
                disabled={disabled}
                onPress={() => {
                  if (opt.id !== value) haptics.selection();
                  onChange(opt.id);
                }}
                style={[
                  styles.segment,
                  exact && segWidth <= 0 && styles.segmentExactFallback,
                  disabled && styles.segmentDisabled,
                ]}
              >
                <TextBlock
                  variant="action"
                  tone={exact ? 'onStrong' : filled ? 'primary' : 'inkMuted'}
                  tabular
                  text={opt.id}
                />
              </PressableScale>
            );
          })}
        </View>
      </GestureDetector>

      {/* Compact Apple inset-grouped clinical descriptions (all labels preserved) */}
      <View style={styles.insetList}>
        {options.map((opt, idx) => {
          const checked = opt.id === value;
          return (
            <View key={opt.id}>
              {idx > 0 && <View style={styles.insetDivider} />}
              <PressableScale
                scaleTo={0.99}
                accessibilityRole="radio"
                accessibilityLabel={opt.label}
                accessibilityState={{ checked, disabled }}
                disabled={disabled}
                onPress={() => {
                  if (opt.id !== value) haptics.selection();
                  onChange(opt.id);
                }}
                style={({ pressed }) => [
                  styles.row,
                  (checked || pressed) && styles.rowSelected,
                  disabled && styles.rowDisabled,
                ]}
              >
                <View style={[styles.radio, checked && styles.radioChecked]}>
                  <CheckMorphIcon checked={checked} color={colors.onStrong} size={13} />
                </View>
                <View style={{ flex: 1 }}>
                  <TextBlock
                    variant="caption"
                    text={opt.label}
                    tone={checked ? 'primary' : 'ink'}
                    style={checked ? styles.rowTextChecked : undefined}
                  />
                </View>
              </PressableScale>
            </View>
          );
        })}
      </View>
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
    gap: 12,
    ...shadows.card,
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
  trackTray: {
    flexDirection: 'row',
    position: 'relative',
    padding: TRACK_PAD,
    borderRadius: radius.control + 2,
    backgroundColor: colors.surfaceMuted,
  },
  slidingThumb: {
    position: 'absolute',
    top: TRACK_PAD,
    bottom: TRACK_PAD,
    left: TRACK_PAD,
    borderRadius: radius.control - 2,
    backgroundColor: colors.primary,
    ...shadows.pill,
    zIndex: 1,
  },
  segmentSlot: {
    flex: 1,
    zIndex: 2,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.control - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentExactFallback: {
    backgroundColor: colors.primary,
  },
  segmentDisabled: { opacity: 0.5 },
  insetList: {
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  insetDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginLeft: 44,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  rowSelected: {
    backgroundColor: colors.selected,
  },
  rowDisabled: {
    backgroundColor: colors.disabledSurface,
  },
  rowTextChecked: {
    fontWeight: '600',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 1.8,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  radioChecked: {
    backgroundColor: colors.primary,
  },
});
