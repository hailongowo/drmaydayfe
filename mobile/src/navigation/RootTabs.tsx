import { BlurView } from 'expo-blur';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { permits } from '@/core/policy/access';
import { family, FontsReady } from '@/design/Fonts';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes, space, typography } from '@/design/tokens';
import { countUnread, decodeNotificationPage } from '@/features/notifications/notifications';
import {
  clearUnreadNotificationsCount,
  formatUnreadBadge,
  setUnreadNotificationsCount,
  useUnreadNotificationsCount,
} from '@/features/notifications/unreadStore';
import { targetRouteForNotification } from '@/platform/notifications/reminders';
import { createSheetGuard, SheetGuard } from '@/shared/forms/FormSheet';
import { haptics } from '@/shared/motion/haptics';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion, useReduceTransparency } from '@/shared/motion/useReduceMotion';
import { useActions, useSession } from './providers/SessionProvider';
import { href } from './routes';
import { useTree } from './RootStack';

const TAB_ICONS: Record<string, IconName> = {
  home: 'home',
  diary: 'journal',
  history: 'clock',
  notifications: 'bell',
  account: 'person',
};

export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  unreadCount = 0,
}: BottomTabBarProps & { unreadCount?: number }) {
  const guard = useContext(SheetGuard);
  const reduced = useReduceMotion();
  const reduceTransparency = useReduceTransparency();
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
  const useBlur = Platform.OS === 'ios' && !reduceTransparency;

  return (
    <View
      style={[
        styles.bar,
        reduceTransparency && styles.barSolid,
        { paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      {useBlur && (
        <BlurView
          intensity={72}
          tint="light"
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      )}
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
          const badgeText = route.name === 'notifications' ? formatUnreadBadge(unreadCount) : null;
          function activate() {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!selected && !event.defaultPrevented) {
              haptics.selection();
              navigateToTab(route.key);
            }
          }
          return (
            <PressableScale
              key={route.key}
              scaleTo={0.94}
              containerStyle={styles.tabSlot}
              accessibilityRole="tab"
              accessibilityLabel={badgeText ? `${title}, ${badgeText} chưa đọc` : title}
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
                {badgeText !== null && (
                  <View testID="notifications-tab-badge" style={styles.badge}>
                    <Text
                      allowFontScaling={false}
                      style={[
                        styles.badgeText,
                        fontsLoaded && { fontFamily: family[700] },
                      ]}
                    >
                      {badgeText}
                    </Text>
                  </View>
                )}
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
  const { personId } = useSession();
  const { client, consumeFreshLogin } = useActions();
  const reduced = useReduceMotion();
  const { width: windowWidth } = useWindowDimensions();
  const [guard] = useState(createSheetGuard);
  const [animateEnter] = useState(() => process.env.NODE_ENV !== 'test' && consumeFreshLogin());
  const [slideX] = useState(() => new Animated.Value(animateEnter && !reduced ? Math.max(windowWidth, 360) : 0));
  const owner = tree === 'patient' ? (personId ?? null) : null;
  const unreadCount = useUnreadNotificationsCount(owner);
  const handledNotifRef = useRef<string | null>(null);

  useEffect(() => {
    if (tree !== 'patient') return;
    let live = true;

    const handleResponse = (response: Notifications.NotificationResponse | null | undefined) => {
      if (!live || !response) return;
      const reqId = response.notification?.request?.identifier ?? '';
      const key = `${reqId}:${response.notification?.date ?? ''}`;
      if (handledNotifRef.current === key) return;
      handledNotifRef.current = key;
      router.navigate(href(targetRouteForNotification(reqId)));
    };

    if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
      void Notifications.getLastNotificationResponseAsync()
        .then(handleResponse)
        .catch(() => { });
    }

    const sub =
      typeof Notifications.addNotificationResponseReceivedListener === 'function'
        ? Notifications.addNotificationResponseReceivedListener(handleResponse)
        : null;

    return () => {
      live = false;
      sub?.remove();
    };
  }, [tree]);

  useEffect(() => {
    if (owner === null) {
      clearUnreadNotificationsCount();
      return;
    }
    let live = true;
    const q = client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage);
    void q.promise
      .then(res => {
        if (live) setUnreadNotificationsCount(owner, countUnread(res.content));
      })
      .catch(() => {
        // Ignore transient badge fetch failure; badge updates once notifications load.
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, owner]);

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
          tabBar={props => <TabBar {...props} unreadCount={unreadCount} />}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.surface } }}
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
    backgroundColor: Platform.OS === 'ios' ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.96)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    overflow: 'hidden',
  },
  barSolid: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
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
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.onStrong,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
});
