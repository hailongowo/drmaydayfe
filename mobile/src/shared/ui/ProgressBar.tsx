import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/design/tokens';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { TextBlock } from './TextBlock';

export type ProgressBarProps = {
  /** Progress ratio in [0, 1]. */
  progress: number;
  label?: string;
  stepText?: string;
  testID?: string;
};

export function ProgressBar({ progress, label, stepText, testID }: ProgressBarProps) {
  const reduced = useReduceMotion();
  const clamped = Math.min(1, Math.max(0, progress));
  const percent = Math.round(clamped * 100);
  const [trackWidth, setTrackWidth] = useState(0);
  const [anim] = useState(() => new Animated.Value(reduced ? clamped : clamped));

  useEffect(() => {
    if (reduced) {
      anim.setValue(clamped);
      return;
    }
    Animated.spring(anim, {
      toValue: clamped,
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [anim, clamped, reduced]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-Math.max(trackWidth, 1), 0],
  });

  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Tiến độ hoàn thành'}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.wrap}
    >
      {(label || stepText) && (
        <View style={styles.header}>
          {!!label && (
            <View style={{ flex: 1 }}>
              <TextBlock variant="caption" tone="primary" text={label} style={styles.label} />
            </View>
          )}
          {!!stepText && (
            <TextBlock variant="caption" tone="inkMuted" tabular text={stepText} style={styles.stepText} />
          )}
        </View>
      )}
      <View
        style={styles.track}
        onLayout={event => {
          const next = event.nativeEvent.layout.width;
          if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
        }}
      >
        <Animated.View
          style={[
            styles.fill,
            trackWidth > 0
              ? { width: trackWidth, transform: [{ translateX }] }
              : { width: `${percent}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  label: {
    fontWeight: '600',
  },
  stepText: {
    fontSize: 13,
    lineHeight: 18,
  },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
});
