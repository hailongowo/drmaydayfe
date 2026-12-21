import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { TextBlock } from '@/shared/ui/TextBlock';

export type SectionTabItem<T extends string> = {
  id: T;
  label: string;
  icon?: IconName;
};

type Props<T extends string> = {
  tabs: readonly SectionTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
};

const BAR_PADDING = space.gap;
const PILL_HEIGHT = 44;
const PILL_RADIUS = PILL_HEIGHT / 2;
const ACTIVE_WEIGHT = 2.4;

export function SectionTabs<T extends string>({ tabs, active, onChange }: Props<T>) {
  const reduced = useReduceMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const activeIndex = Math.max(0, tabs.findIndex(t => t.id === active));

  const count = Math.max(1, tabs.length);
  const gapTotal = space.gap * (count - 1);
  const avail = Math.max(0, trackWidth - gapTotal);
  const totalWeight = ACTIVE_WEIGHT + Math.max(0, count - 1);
  const activeWidth = trackWidth > 0 ? (avail * ACTIVE_WEIGHT) / totalWeight : 0;
  const inactiveWidth = trackWidth > 0 ? avail / totalWeight : 0;
  const targetX = activeIndex * (inactiveWidth + space.gap);

  const [indicatorX] = useState(() => new Animated.Value(0));
  const [labelOpacity] = useState(() => new Animated.Value(1));
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (trackWidth <= 0) return;
    animRef.current?.stop();

    if (!initialized.current || reduced) {
      indicatorX.setValue(targetX);
      labelOpacity.setValue(1);
      initialized.current = true;
      return;
    }

    labelOpacity.setValue(0);
    const anim = Animated.parallel([
      Animated.timing(indicatorX, {
        toValue: targetX,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(labelOpacity, {
        toValue: 1,
        duration: 200,
        delay: 40,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animRef.current = anim;
    anim.start();
  }, [indicatorX, labelOpacity, reduced, targetX, trackWidth]);

  return (
    <View style={styles.bar} accessibilityRole="tablist">
      <View
        style={styles.track}
        onLayout={event => {
          const next = event.nativeEvent.layout.width;
          if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
        }}
      >
        {trackWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingIndicator,
              {
                width: activeWidth,
                transform: [{ translateX: indicatorX }],
              },
            ]}
          />
        )}
        {tabs.map(tab => {
          const selected = tab.id === active;
          const slotStyle =
            trackWidth > 0
              ? { width: selected ? activeWidth : inactiveWidth }
              : selected
                ? styles.activeFallback
                : styles.inactiveFallback;

          return (
            <View key={tab.id} style={slotStyle}>
              <PressableScale
                scaleTo={0.96}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (tab.id !== active) onChange(tab.id);
                }}
                style={[
                  styles.tabButton,
                  selected && trackWidth <= 0 && styles.tabSelectedFallback,
                ]}
              >
                {tab.icon && (
                  <Icon
                    name={tab.icon}
                    color={selected ? colors.onStrong : colors.primary}
                    size={20}
                  />
                )}
                {selected && (
                  <Animated.View style={{ opacity: labelOpacity }}>
                    <TextBlock
                      variant="caption"
                      tone="onStrong"
                      text={tab.label}
                    />
                  </Animated.View>
                )}
              </PressableScale>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: BAR_PADDING,
    minHeight: sizes.target,
    justifyContent: 'center',
  },
  track: {
    flexDirection: 'row',
    position: 'relative',
    alignItems: 'center',
    gap: space.gap,
  },
  slidingIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: PILL_HEIGHT,
    borderRadius: PILL_RADIUS,
    backgroundColor: colors.primary,
  },
  activeFallback: {
    flex: ACTIVE_WEIGHT,
  },
  inactiveFallback: {
    flex: 1,
  },
  tabButton: {
    flexDirection: 'row',
    width: '100%',
    height: PILL_HEIGHT,
    borderRadius: PILL_RADIUS,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space.gap,
    gap: space.gap,
  },
  tabSelectedFallback: {
    backgroundColor: colors.primary,
  },
});
