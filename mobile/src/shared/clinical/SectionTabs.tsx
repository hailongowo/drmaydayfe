import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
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

const BAR_PADDING = 4;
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
                borderRadius: radius.control,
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
                  if (tab.id !== active) {
                    haptics.selection();
                    onChange(tab.id);
                  }
                }}
                style={[
                  styles.tabButton,
                  selected && !activeLayout && styles.tabSelectedFallback,
                ]}
              >
                {tab.icon && (
                  <Icon
                    name={tab.icon}
                    color={selected ? colors.primary : colors.inkMuted}
                    size={18}
                  />
                )}
                <TextBlock
                  variant={selected ? 'action' : 'caption'}
                  tone={selected ? 'primary' : 'inkMuted'}
                  text={tab.label}
                  style={styles.tabLabel}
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
    backgroundColor: colors.surfaceMuted,
    padding: BAR_PADDING,
    minHeight: sizes.target,
    justifyContent: 'center',
  },
  track: {
    flexDirection: 'row',
    position: 'relative',
    alignItems: 'stretch',
    gap: 4,
  },
  trackFill: {
    flexGrow: 1,
  },
  slidingIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    backgroundColor: colors.surface,
    ...shadows.pill,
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
    borderRadius: radius.control,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: space.gap,
    gap: 6,
  },
  tabLabel: {
    fontSize: 15,
    lineHeight: 20,
  },
  tabSelectedFallback: {
    backgroundColor: colors.surface,
    ...shadows.pill,
  },
});
