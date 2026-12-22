import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { colors, radius, sizes, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { CheckMorphIcon } from '@/shared/motion/MorphingIcons';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SPRINGS } from '@/shared/motion/springs';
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

export function ScoreSlider({ label, required, options, value, disabled = false, onChange }: Props) {
  const reduced = useReduceMotion();
  const activeIdx = options.findIndex(o => o.id === value);
  const [trackWidth, setTrackWidth] = useState(0);
  const count = Math.max(1, options.length);
  const segWidth = trackWidth > 0 ? (trackWidth - space.gap * (count - 1)) / count : 0;

  const [thumbX] = useState(() => new Animated.Value(0));
  const initialized = useRef(false);

  useEffect(() => {
    if (activeIdx < 0 || segWidth <= 0) return;
    const target = activeIdx * (segWidth + space.gap);
    if (!initialized.current || reduced) {
      thumbX.setValue(target);
      initialized.current = true;
      return;
    }
    Animated.spring(thumbX, {
      toValue: target,
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [activeIdx, reduced, segWidth, thumbX]);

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
          />
        </View>
      </View>

      {/* Interactive segmented slider track with sliding highlight */}
      <View
        style={styles.trackRow}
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
              { width: segWidth, transform: [{ translateX: thumbX }] },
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
              style={({ pressed }) => [
                styles.segment,
                filled && !exact && styles.segmentFilled,
                exact && segWidth <= 0 && styles.segmentExact,
                exact && segWidth > 0 && styles.segmentExactTransparent,
                pressed && styles.segmentPressed,
                disabled && styles.segmentDisabled,
              ]}
            >
              <TextBlock
                variant="action"
                tone={exact ? 'onStrong' : filled ? 'primary' : 'ink'}
                text={opt.id}
              />
            </PressableScale>
          );
        })}
      </View>

      {/* Clinical description options (exact labels preserved for clarity and accessibility) */}
      <View style={styles.list}>
        {options.map(opt => {
          const checked = opt.id === value;
          return (
            <PressableScale
              key={opt.id}
              scaleTo={0.985}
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
                <CheckMorphIcon checked={checked} color={colors.onStrong} size={14} />
              </View>
              <View style={{ flex: 1 }}>
                <TextBlock text={opt.label} tone={checked ? 'primary' : 'ink'} />
              </View>
            </PressableScale>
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
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  pill: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  pillActive: {
    backgroundColor: colors.primary,
  },
  trackRow: {
    flexDirection: 'row',
    position: 'relative',
    gap: space.gap,
  },
  slidingThumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.control,
    backgroundColor: colors.primary,
    zIndex: 1,
  },
  segmentSlot: {
    flex: 1,
    zIndex: 2,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.disabled,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentFilled: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  segmentExact: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  segmentExactTransparent: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  segmentPressed: { opacity: 0.85 },
  segmentDisabled: { backgroundColor: colors.disabledSurface, borderColor: colors.disabled },
  list: { gap: space.gap },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    minHeight: sizes.target,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.disabled,
    backgroundColor: colors.surface,
  },
  rowSelected: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  rowDisabled: {
    backgroundColor: colors.disabledSurface,
    borderColor: colors.disabled,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  radioChecked: {
    backgroundColor: colors.primary,
  },
});
