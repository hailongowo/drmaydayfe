import { BlurView } from 'expo-blur';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { useOffline } from '@/core/network/offline';
import { permits } from '@/core/policy/access';
import { family, FontsReady } from '@/design/Fonts';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, typography } from '@/design/tokens';
import type { PatientProfile } from '@/features/account/patient/patient';
import type { Person } from '@/features/account/person/person';
import { LaunchScreen } from '@/features/triage/LaunchScreen';
import { countUnread, decodeNotificationPage } from '@/features/notifications/notifications';
import {
  clearUnreadNotificationsCount,
  formatUnreadBadge,
  setUnreadNotificationsCount,
  useUnreadNotificationsCount,
} from '@/features/notifications/unreadStore';
import { targetRouteForNotification } from '@/platform/notifications/reminders';
import {
  createSheetGuard,
  createSheetPortalStore,
  SheetGuard,
  SheetOverlayHost,
  SheetPortalContext,
} from '@/shared/forms/FormSheet';
import { haptics } from '@/shared/motion/haptics';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion, useReduceTransparency } from '@/shared/motion/useReduceMotion';
import { LiquidGlassSurface, useLiquidGlassEnabled } from '@/shared/ui/liquidGlass';
import {
  createTabBarScrollTracker,
  FloatingTabBarInsetContext,
  TabBarVisibilityContext,
  type TabBarVisibilityController,
} from '@/shared/ui/tabBarInset';
import { preloadPatientTabs } from './preload';
import { useActions, useSession } from './providers/SessionProvider';
import { href } from './routes';
import { useTree } from './RootStack';

const TAB_ICONS: Record<string, IconName> = {
  home: 'home',
  diary: 'journal',
  history: 'clipboard',
  notifications: 'bell',
  account: 'person',
};

const FLOATING_CAPSULE_HEIGHT = 60;
const CLASSIC_BAR_MIN_HEIGHT = 56;
const FLOATING_MIN_BOTTOM_GAP = 10;

export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  unreadCount = 0,
  hidden = false,
  onShowRequest,
  onHeightChange,
}: BottomTabBarProps & {
  unreadCount?: number;
  hidden?: boolean;
  onShowRequest?: () => void;
  onHeightChange?: (height: number) => void;
}) {
  const guard = useContext(SheetGuard);
  const reduced = useReduceMotion();
  const reduceTransparency = useReduceTransparency();
  const useLiquidGlass = useLiquidGlassEnabled();
  const fontsLoaded = useContext(FontsReady);
  const [trackWidth, setTrackWidth] = useState(0);
  const [barHeight, setBarHeight] = useState(0);
  const tabCount = Math.max(1, state.routes.length);
  const slotWidth = trackWidth / tabCount;
  const [indicatorX] = useState(() => new Animated.Value(0));
  const [hideProgress] = useState(() => new Animated.Value(hidden ? 1 : 0));
  const initialized = useRef(false);
  const prevIndexRef = useRef(state.index);

  useEffect(() => {
    if (prevIndexRef.current !== state.index) {
      prevIndexRef.current = state.index;
      onShowRequest?.();
    }
  }, [onShowRequest, state.index]);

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

  useEffect(() => {
    const toValue = hidden ? 1 : 0;
    if (reduced) {
      Animated.timing(hideProgress, {
        toValue,
        duration: 140,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      return;
    }
    Animated.spring(hideProgress, {
      toValue,
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [hidden, hideProgress, reduced]);

  const bottomPad = Math.max(insets.bottom, FLOATING_MIN_BOTTOM_GAP);
  const hideDistance = Math.max(
    barHeight,
    (useLiquidGlass ? FLOATING_CAPSULE_HEIGHT : CLASSIC_BAR_MIN_HEIGHT) + bottomPad,
  ) + 20;
  const translateY = hideProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, hideDistance],
  });
  const glassOpacity = hideProgress.interpolate({
    inputRange: [0, 0.85, 1],
    outputRange: [1, 0.25, 0],
  });
  const glassScale = hideProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, reduced ? 1 : 0.94],
  });
  const classicOpacity = hideProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.15],
  });

  if (useLiquidGlass) {
    const sidePadLeft = Math.max(insets.left + 12, 12);
    const sidePadRight = Math.max(insets.right + 12, 12);

    return (
      <Animated.View
        testID="root-tab-bar-animated-host"
        pointerEvents={hidden ? 'none' : 'box-none'}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        style={[
          styles.floatingHost,
          {
            paddingLeft: sidePadLeft,
            paddingRight: sidePadRight,
            paddingBottom: bottomPad,
            opacity: glassOpacity,
            transform: [{ translateY }, { scale: glassScale }],
          },
        ]}
        onLayout={event => {
          const nextHeight = Math.ceil(event.nativeEvent.layout.height);
          if (nextHeight > 0) {
            setBarHeight(prev => (Math.abs(prev - nextHeight) <= 1 ? prev : nextHeight));
            onHeightChange?.(nextHeight);
          }
        }}
      >
        <View testID="root-tab-bar-capsule" style={styles.capsuleShadow}>
          <LiquidGlassSurface
            testID="root-tab-bar-native-glass"
            glassEffectStyle="regular"
            colorScheme="light"
            isInteractive
            style={styles.nativeGlassCapsule}
          >
            <View style={styles.capsuleInner}>
              <View
                style={styles.glassRow}
                onLayout={event => {
                  const next = event.nativeEvent.layout.width;
                  if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
                }}
              >
                {slotWidth > 0 && (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.glassSliderTrack,
                      { width: slotWidth, transform: [{ translateX: indicatorX }] },
                    ]}
                  >
                    <View style={styles.activePillNativeGlass} />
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
                      scaleTo={0.93}
                      containerStyle={styles.tabSlot}
                      accessibilityRole="tab"
                      accessibilityLabel={badgeText ? `${title}, ${badgeText} chưa đọc` : title}
                      accessibilityState={{ selected }}
                      onPress={() => (guard ? guard.request(activate) : activate())}
                      onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
                      style={({ pressed }) => [
                        styles.glassTab,
                        selected && trackWidth <= 0 && styles.tabSelectedGlassFallback,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.glassIconBox}>
                        <Icon name={iconName} color={selected ? colors.primary : colors.inkMuted} size={21} />
                        {badgeText !== null && (
                          <View testID="notifications-tab-badge" style={styles.glassBadge}>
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
                        minimumFontScale={0.85}
                        maxFontSizeMultiplier={1.2}
                        style={[
                          styles.glassTabLabel,
                          fontsLoaded && { fontFamily: selected ? family[600] : family[400] },
                          { color: selected ? colors.primary : colors.inkMuted },
                        ]}
                      >
                        {title}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
            </View>
          </LiquidGlassSurface>
        </View>
      </Animated.View>
    );
  }

  const useBlur = Platform.OS === 'ios' && !reduceTransparency;

  return (
    <Animated.View
      testID="root-tab-bar-classic"
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[
        styles.classicOverlayHost,
        styles.bar,
        reduceTransparency && styles.barSolid,
        {
          paddingLeft: insets.left,
          paddingRight: insets.right,
          opacity: classicOpacity,
          transform: [{ translateY }],
        },
      ]}
      onLayout={event => {
        const nextHeight = Math.ceil(event.nativeEvent.layout.height);
        if (nextHeight > 0) {
          setBarHeight(prev => (Math.abs(prev - nextHeight) <= 1 ? prev : nextHeight));
          onHeightChange?.(nextHeight);
        }
      }}
    >
      {useBlur && (
        <BlurView
          intensity={82}
          tint="light"
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[styles.row, { paddingBottom: bottomPad }]}
        onLayout={event => {
          const next = event.nativeEvent.layout.width;
          if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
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
            <View style={styles.activePill} />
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
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.iconBox, selected && slotWidth <= 0 && styles.iconBoxSelectedFallback]}>
                <Icon name={iconName} color={selected ? colors.primary : colors.inkMuted} size={22} />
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
                  { color: selected ? colors.primary : colors.inkMuted },
                ]}
              >
                {title}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </Animated.View>
  );
}

export function RootTabs() {
  const tree = useTree();
  const { generation, userId, personId, role, expiresAt } = useSession();
  const { client, snapshots, consumeFreshLogin } = useActions();
  const offline = useOffline();
  const reduced = useReduceMotion();
  const useLiquidGlass = useLiquidGlassEnabled();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [guard] = useState(createSheetGuard);
  const [sheetPortal] = useState(createSheetPortalStore);
  const [measuredBarHeight, setMeasuredBarHeight] = useState<number | null>(null);
  const [tabBarHidden, setTabBarHidden] = useState(false);
  const [hideLockCount, setHideLockCount] = useState(0);
  const keyboardVisible = useKeyboardState(state => state.isVisible);
  const owner = tree === 'patient' ? (personId ?? null) : null;
  const shouldGatePreload = process.env.NODE_ENV !== 'test' && owner !== null && !offline;
  const [gatedOnMount] = useState(() => shouldGatePreload);
  const [animateEnter] = useState(() => {
    const fresh = consumeFreshLogin();
    return process.env.NODE_ENV !== 'test' && fresh && !shouldGatePreload;
  });
  const [slideX] = useState(() => new Animated.Value(animateEnter && !reduced ? Math.max(windowWidth, 360) : 0));
  const [preloadedGen, setPreloadedGen] = useState<number | null>(() =>
    shouldGatePreload ? null : generation,
  );
  const preloading = shouldGatePreload && preloadedGen !== generation;
  const unreadCount = useUnreadNotificationsCount(owner);
  const handledNotifRef = useRef<string | null>(null);
  const offlineRef = useRef(offline);
  useEffect(() => {
    offlineRef.current = offline;
  }, [offline]);
  const fallbackInset =
    (useLiquidGlass ? FLOATING_CAPSULE_HEIGHT : CLASSIC_BAR_MIN_HEIGHT) +
    Math.max(insets.bottom, FLOATING_MIN_BOTTOM_GAP) +
    (useLiquidGlass ? 8 : 0);
  const tabBarInset = measuredBarHeight ?? fallbackInset;

  const [tracker] = useState(() => createTabBarScrollTracker(setTabBarHidden));

  const visibilityController = useMemo<TabBarVisibilityController>(() => ({
    onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      tracker.onScroll({
        y: contentOffset.y,
        contentHeight: contentSize.height,
        layoutHeight: layoutMeasurement.height,
      });
    },
    show() {
      tracker.reset();
    },
    acquireHide() {
      let released = false;
      setHideLockCount(n => n + 1);
      return () => {
        if (released) return;
        released = true;
        setHideLockCount(n => Math.max(0, n - 1));
      };
    },
  }), [tracker]);

  useEffect(() => {
    tracker.reset();
  }, [tracker, tree]);

  useEffect(() => {
    if (tree !== 'patient' || owner === null) return;
    if (process.env.NODE_ENV === 'test') return;
    if (preloadedGen === generation) return;
    if (offlineRef.current) {
      setPreloadedGen(generation);
      return;
    }

    let live = true;
    let syncedPerson: Person | undefined;
    let syncedPatient: PatientProfile | undefined;

    const persistProfileSnapshot = () => {
      if (!userId || !personId || role !== 'PATIENT') return;
      void snapshots.save({
        userId,
        personId,
        role,
        expiresAt: expiresAt ?? Date.now() + 3600_000,
        syncedAt: new Date().toISOString(),
        person: syncedPerson,
        patient: syncedPatient,
      }).catch(() => { });
    };

    void preloadPatientTabs(client, owner, {
      onPersonSynced: person => {
        syncedPerson = person;
        persistProfileSnapshot();
      },
      onPatientSynced: patient => {
        syncedPatient = patient;
        persistProfileSnapshot();
      },
    }).finally(() => {
      if (live) setPreloadedGen(generation);
    });

    return () => {
      live = false;
    };
  }, [client, expiresAt, generation, owner, personId, preloadedGen, role, snapshots, tree, userId]);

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
    if (preloading) return;
    if (!animateEnter || reduced) {
      slideX.setValue(0);
      return;
    }
    Animated.spring(slideX, {
      toValue: 0,
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [animateEnter, preloading, reduced, slideX]);

  if (tree === 'public') return null;
  return (
    <LaunchScreen
      ready={!preloading}
      testID="session-preload-screen"
      caption={null}
      holdMs={0}
      exitMs={gatedOnMount ? undefined : 0}
      animateEnter={false}
    >
      {preloading ? null : (
        <Animated.View style={[styles.sceneHost, { transform: [{ translateX: slideX }] }]}>
          <FloatingTabBarInsetContext.Provider value={tabBarInset}>
            <TabBarVisibilityContext.Provider value={visibilityController}>
              <SheetGuard.Provider value={guard}>
                <SheetPortalContext.Provider value={sheetPortal}>
                  <Tabs
                    key={tree}
                    backBehavior="initialRoute"
                    tabBar={props => (
                      <TabBar
                        {...props}
                        unreadCount={unreadCount}
                        hidden={tabBarHidden || keyboardVisible || hideLockCount > 0}
                        onShowRequest={visibilityController.show}
                        onHeightChange={height => {
                          setMeasuredBarHeight(prev => (prev !== null && Math.abs(prev - height) <= 1 ? prev : height));
                        }}
                      />
                    )}
                    screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }}
                  >
                    <Tabs.Protected guard={permits(tree, 'HOME')}>
                      <Tabs.Screen name="home" options={{ title: 'Trang chủ' }} />
                    </Tabs.Protected>
                    <Tabs.Protected guard={permits(tree, 'J')}>
                      <Tabs.Screen name="diary" options={{ title: 'Nhật ký' }} />
                      <Tabs.Screen name="history" options={{ title: 'Bệnh án' }} />
                    </Tabs.Protected>
                    <Tabs.Protected guard={permits(tree, 'N')}>
                      <Tabs.Screen name="notifications" options={{ title: 'Thông báo' }} />
                    </Tabs.Protected>
                    <Tabs.Protected guard={permits(tree, 'A')}>
                      <Tabs.Screen name="account" options={{ title: 'Tài khoản' }} />
                    </Tabs.Protected>
                  </Tabs>
                  <SheetOverlayHost />
                </SheetPortalContext.Provider>
              </SheetGuard.Provider>
            </TabBarVisibilityContext.Provider>
          </FloatingTabBarInsetContext.Provider>
        </Animated.View>
      )}
    </LaunchScreen>
  );
}

const styles = StyleSheet.create({
  sceneHost: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  // Classic docked tab bar (Android, iOS < 26, Reduce Transparency)
  classicOverlayHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bar: {
    backgroundColor: Platform.OS === 'ios' ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.96)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(218, 231, 229, 0.9)',
    overflow: 'hidden',
  },
  barSolid: {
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
    top: 8,
    left: 0,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activePill: {
    width: 52,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  tabSlot: {
    flex: 1,
    minWidth: 0,
  },
  tab: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 54,
    paddingTop: 8,
    paddingBottom: 2,
    paddingHorizontal: 4,
    gap: 3,
  },
  tabLabel: {
    ...typography.caption,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  iconBoxSelectedFallback: {
    backgroundColor: colors.selected,
    borderRadius: radius.pill,
  },
  pressed: { opacity: 0.85 },
  iconBox: {
    height: 30,
    minWidth: 52,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 6,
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
  // Floating Liquid Glass tab bar (iOS 26+)
  floatingHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 6,
    alignItems: 'center',
  },
  capsuleShadow: {
    width: '100%',
    maxWidth: 460,
    borderRadius: radius.pill,
    shadowColor: colors.ink,
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  nativeGlassCapsule: {
    borderRadius: radius.pill,
  },
  capsuleInner: {
    padding: 4,
    minHeight: FLOATING_CAPSULE_HEIGHT,
    justifyContent: 'center',
  },
  glassRow: {
    flexDirection: 'row',
    position: 'relative',
    alignItems: 'center',
  },
  glassSliderTrack: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    paddingHorizontal: 2,
  },
  activePillNativeGlass: {
    flex: 1,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0, 110, 105, 0.13)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.65)',
  },
  glassTab: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 5,
    paddingHorizontal: 4,
    gap: 2,
    borderRadius: radius.pill,
  },
  tabSelectedGlassFallback: {
    backgroundColor: 'rgba(0, 110, 105, 0.13)',
  },
  glassTabLabel: {
    ...typography.caption,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.1,
    textAlign: 'center',
  },
  glassIconBox: {
    height: 24,
    minWidth: 34,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  glassBadge: {
    position: 'absolute',
    top: -4,
    right: -2,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
