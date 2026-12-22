import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SPRINGS } from '@/shared/motion/springs';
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
const MIN_PILL_HEIGHT = 44;

export function SectionTabs<T extends string>({ tabs, active, onChange }: Props<T>) {
  const reduced = useReduceMotion();
  const { fontScale } = useWindowDimensions();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number; height: number }>>({});
  const activeLayout = layouts[active];

  const [indicatorX] = useState(() => new Animated.Value(0));
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (!activeLayout) return;
    animRef.current?.stop();

    if (!initialized.current || reduced) {
      indicatorX.setValue(activeLayout.x);
      initialized.current = true;
      return;
    }

    const anim = Animated.spring(indicatorX, {
      toValue: activeLayout.x,
      ...SPRINGS.ui,
      useNativeDriver: true,
    });
    animRef.current = anim;
    anim.start();
  }, [activeLayout, indicatorX, reduced]);

  const compactHorizontal = fontScale < 1.35 && tabs.length <= 3;

  return (
    <View style={styles.bar} accessibilityRole="tablist">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.track, compactHorizontal && styles.trackFill]}
      >
        {activeLayout && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingIndicator,
              {
                width: activeLayout.width,
                height: activeLayout.height,
                borderRadius: activeLayout.height / 2,
                transform: [{ translateX: indicatorX }],
              },
            ]}
          />
        )}
        {tabs.map(tab => {
          const selected = tab.id === active;
          return (
            <View
              key={tab.id}
              style={compactHorizontal ? styles.slotFill : styles.slotAuto}
              onLayout={event => {
                const { x, width, height } = event.nativeEvent.layout;
                setLayouts(prev => {
                  const cur = prev[tab.id];
                  if (
                    cur &&
                    Math.abs(cur.x - x) < 1 &&
                    Math.abs(cur.width - width) < 1 &&
                    Math.abs(cur.height - height) < 1
                  ) {
                    return prev;
                  }
                  return { ...prev, [tab.id]: { x, width, height } };
                });
              }}
            >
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
                  selected && !activeLayout && styles.tabSelectedFallback,
                ]}
              >
                {tab.icon && (
                  <Icon
                    name={tab.icon}
                    color={selected ? colors.onStrong : colors.primary}
                    size={20}
                  />
                )}
                <TextBlock
                  variant="caption"
                  tone={selected ? 'onStrong' : 'ink'}
                  text={tab.label}
                />
              </PressableScale>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderRadius: radius.card,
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
    alignItems: 'stretch',
    gap: space.gap,
  },
  trackFill: {
    flexGrow: 1,
  },
  slidingIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    backgroundColor: colors.primary,
  },
  slotFill: {
    flex: 1,
  },
  slotAuto: {
    flexShrink: 0,
  },
  tabButton: {
    flexDirection: 'row',
    minHeight: MIN_PILL_HEIGHT,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    gap: space.gap,
  },
  tabSelectedFallback: {
    backgroundColor: colors.primary,
  },
});
