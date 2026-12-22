import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { permits } from '@/core/policy/access';
import { family, FontsReady } from '@/design/Fonts';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, sizes, space, typography } from '@/design/tokens';
import { createSheetGuard, SheetGuard } from '@/shared/forms/FormSheet';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { useActions } from './providers/SessionProvider';
import { useTree } from './RootStack';

const TAB_ICONS: Record<string, IconName> = {
  home: 'home',
  diary: 'journal',
  history: 'clock',
  notifications: 'bell',
  account: 'person',
};

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const guard = useContext(SheetGuard);
  const reduced = useReduceMotion();
  const fontsLoaded = useContext(FontsReady);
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
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [indicatorX, reduced, slotWidth, state.index]);

  const bottomPad = Math.max(insets.bottom, space.gap);

  return (
    <View style={[styles.bar, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View
        style={[styles.row, { paddingBottom: bottomPad }]}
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
              style={({ pressed }) => [
                styles.tab,
                selected && slotWidth <= 0 && styles.tabSelectedFallback,
                pressed && styles.pressed,
              ]}
            >
              {selected && slotWidth <= 0 && <View pointerEvents="none" style={styles.topAccent} />}
              <View style={styles.iconBox}>
                <Icon name={iconName} color={selected ? colors.primary : colors.ink} size={22} />
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.92}
                maxFontSizeMultiplier={1.25}
                style={[
                  styles.tabLabel,
                  fontsLoaded && { fontFamily: selected ? family[600] : family[400] },
                  { color: selected ? colors.primary : colors.ink },
                ]}
              >
                {title}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export function RootTabs() {
  const tree = useTree();
  const { consumeFreshLogin } = useActions();
  const reduced = useReduceMotion();
  const { width: windowWidth } = useWindowDimensions();
  const [guard] = useState(createSheetGuard);
  const [animateEnter] = useState(() => process.env.NODE_ENV !== 'test' && consumeFreshLogin());
  const [slideX] = useState(() => new Animated.Value(animateEnter && !reduced ? Math.max(windowWidth, 360) : 0));

  useEffect(() => {
    if (!animateEnter || reduced) {
      slideX.setValue(0);
      return;
    }
    Animated.spring(slideX, {
      toValue: 0,
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [animateEnter, reduced, slideX]);

  if (tree === 'public') return null;
  return (
    <Animated.View style={[styles.sceneHost, { transform: [{ translateX: slideX }] }]}>
      <SheetGuard.Provider value={guard}>
        <Tabs
          key={tree}
          backBehavior="initialRoute"
          tabBar={props => <TabBar {...props} />}
          screenOptions={{ headerTintColor: colors.ink, sceneStyle: { backgroundColor: colors.surface } }}
        >
          <Tabs.Protected guard={permits(tree, 'HOME')}>
            <Tabs.Screen name="home" options={{ title: 'Trang chủ' }} />
          </Tabs.Protected>
          <Tabs.Protected guard={permits(tree, 'J')}>
            <Tabs.Screen name="diary" options={{ title: 'Nhật ký' }} />
            <Tabs.Screen name="history" options={{ title: 'Lịch sử' }} />
          </Tabs.Protected>
          <Tabs.Protected guard={permits(tree, 'N')}>
            <Tabs.Screen name="notifications" options={{ title: 'Thông báo' }} />
          </Tabs.Protected>
          <Tabs.Protected guard={permits(tree, 'A')}>
            <Tabs.Screen name="account" options={{ title: 'Tài khoản' }} />
          </Tabs.Protected>
        </Tabs>
      </SheetGuard.Provider>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sceneHost: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  row: {
    flexDirection: 'row',
    position: 'relative',
  },
  sliderTrack: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.selected,
  },
  topAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: colors.primary,
  },
  tabSlot: {
    flex: 1,
    minWidth: 0,
  },
  tab: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: sizes.target,
    paddingTop: space.gap,
    paddingHorizontal: 4,
    gap: 2,
  },
  tabLabel: {
    ...typography.caption,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  tabSelectedFallback: {
    backgroundColor: colors.selected,
  },
  pressed: { opacity: 0.85 },
  iconBox: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
