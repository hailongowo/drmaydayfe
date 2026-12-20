import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { permits } from '@/core/policy/access';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { createSheetGuard, SheetGuard } from '@/shared/forms/FormSheet';
import { PressableScale } from '@/shared/motion/PressableScale';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { TextBlock } from '@/shared/ui/TextBlock';
import { useTree } from './RootStack';

const TAB_ICONS: Record<string, IconName> = {
  records: 'clipboard',
  diary: 'journal',
  history: 'clock',
  account: 'person',
};

const PILL_WIDTH = 56;
const BAR_INDICATOR_WIDTH = 36;

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const guard = useContext(SheetGuard);
  const reduced = useReduceMotion();
  const [rowWidth, setRowWidth] = useState(0);
  const tabCount = Math.max(1, state.routes.length);
  const slotWidth = rowWidth / tabCount;
  const [indicatorX] = useState(() => new Animated.Value(0));
  const initialized = useRef(false);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = state.index * slotWidth;
    if (!initialized.current || reduced) {
      indicatorX.setValue(target);
      initialized.current = true;
      return;
    }
    Animated.spring(indicatorX, {
      toValue: target,
      speed: 24,
      bounciness: 5,
      useNativeDriver: true,
    }).start();
  }, [indicatorX, reduced, slotWidth, state.index]);

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View
        style={styles.row}
        onLayout={event => {
          const next = event.nativeEvent.layout.width;
          if (next > 0 && Math.abs(next - rowWidth) > 1) setRowWidth(next);
        }}
      >
        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sliderTrack,
              { width: slotWidth, transform: [{ translateX: indicatorX }] },
            ]}
          >
            <View style={styles.topAccent} />
            <View style={styles.slidingPill} />
          </Animated.View>
        )}
        {state.routes.map((route, index) => {
          const selected = state.index === index;
          const title = descriptors[route.key].options.title ?? route.name;
          const iconName = TAB_ICONS[route.name] ?? 'clipboard';
          function activate() {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!selected && !event.defaultPrevented) navigateToTab(route.key);
          }
          return (
            <PressableScale
              key={route.key}
              scaleTo={0.94}
              containerStyle={styles.tabSlot}
              accessibilityRole="tab"
              accessibilityLabel={title}
              accessibilityState={{ selected }}
              onPress={() => (guard ? guard.request(activate) : activate())}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            >
              <View style={[styles.pill, selected && slotWidth <= 0 && styles.pillFallback]}>
                <Icon name={iconName} color={selected ? colors.primary : colors.ink} size={22} />
              </View>
              <TextBlock text={title} variant="caption" tone={selected ? 'primary' : 'ink'} />
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export function RootTabs() {
  const tree = useTree();
  const [guard] = useState(createSheetGuard);
  if (tree === 'public') return null;
  return (
    <SheetGuard.Provider value={guard}>
      <Tabs
        key={tree}
        backBehavior="initialRoute"
        tabBar={props => <TabBar {...props} />}
        screenOptions={{ headerTintColor: colors.ink, sceneStyle: { backgroundColor: colors.surface } }}
      >
        <Tabs.Protected guard={permits(tree, 'D')}>
          <Tabs.Screen name="records" options={{ title: 'Bệnh án' }} />
        </Tabs.Protected>
        <Tabs.Protected guard={permits(tree, 'J')}>
          <Tabs.Screen name="diary" options={{ title: 'Nhật ký' }} />
          <Tabs.Screen name="history" options={{ title: 'Lịch sử' }} />
        </Tabs.Protected>
        <Tabs.Protected guard={permits(tree, 'A')}>
          <Tabs.Screen name="account" options={{ title: 'Tài khoản' }} />
        </Tabs.Protected>
      </Tabs>
    </SheetGuard.Provider>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  row: {
    flexDirection: 'row',
    position: 'relative',
    paddingTop: space.xs,
  },
  sliderTrack: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
  },
  topAccent: {
    width: BAR_INDICATOR_WIDTH,
    height: 3,
    borderBottomLeftRadius: radius.pill,
    borderBottomRightRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  slidingPill: {
    marginTop: 5,
    width: PILL_WIDTH,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  tabSlot: {
    flex: 1,
  },
  tab: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: sizes.target,
    paddingVertical: space.xs,
    paddingHorizontal: space.gap,
    gap: 2,
  },
  pressed: { opacity: 0.85 },
  pill: {
    width: PILL_WIDTH,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  pillFallback: {
    backgroundColor: colors.selected,
  },
});
