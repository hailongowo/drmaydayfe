import { BlurView } from 'expo-blur';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  KeyboardAvoidingView,
  KeyboardAwareScrollView,
  KeyboardStickyView,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { type BackgroundVariant, ScreenBackgroundOverlay } from '@/design/icons/BackgroundOverlay';
import { colors, sizes, space } from '@/design/tokens';
import { PullToRefresh } from '@/shared/motion/PullToRefresh';
import { useReduceTransparency } from '@/shared/motion/useReduceMotion';
import { IconButton } from './IconButton';
import { FloatingTabBarInsetContext, useFloatingTabBarInset, useHideTabBar, useTabBarVisibility } from './tabBarInset';
import { TextBlock } from './TextBlock';

const FOOTER_OPEN_BOTTOM_PAD = 12;
const DEFAULT_FOOTER_OPEN_HEIGHT = 76;

export type ScreenFrameProps = {
  title?: string;
  onBack?: () => void;
  headerRight?: ReactNode;
  overlay?: BackgroundVariant;
  surface?: 'canvas' | 'white';
  children: ReactNode;
  footer?: ReactNode;
  safeInsets?: Partial<EdgeInsets>;
  hideTabBar?: boolean;
  scroll?: boolean;
  centered?: boolean;
  onRefresh?: () => void | Promise<void>;
  refreshing?: boolean;
};

export function ScreenFrame({
  title,
  onBack,
  headerRight,
  overlay = 'soft',
  surface = 'canvas',
  children,
  footer,
  safeInsets,
  hideTabBar = false,
  scroll = true,
  centered = false,
  onRefresh,
  refreshing = false,
}: ScreenFrameProps) {
  const insets = useSafeAreaInsets();
  const contextTabBarInset = useFloatingTabBarInset();
  const tabBarInset = hideTabBar ? 0 : contextTabBarInset;
  const tabBarVisibility = useTabBarVisibility();
  useHideTabBar(hideTabBar);
  const { top, bottom, left, right } = { ...insets, ...safeInsets };
  const [footerMeasuredHeight, setFooterMeasuredHeight] = useState<number | null>(null);

  // `tabBarInset` already includes bottom safe area; avoid double-counting `bottom` inside tabs.
  const closedSafeBottom = tabBarInset > 0 ? tabBarInset : bottom;
  const footerClosedPad = tabBarInset > 0
    ? space.padding + tabBarInset
    : Math.max(bottom, space.padding);
  const footerTuckOffset = Math.max(0, footerClosedPad - FOOTER_OPEN_BOTTOM_PAD);
  const footerOpenHeight = footerMeasuredHeight !== null
    ? Math.max(0, footerMeasuredHeight - footerTuckOffset)
    : DEFAULT_FOOTER_OPEN_HEIGHT;
  const effectiveFooterHeight = footerMeasuredHeight ?? (DEFAULT_FOOTER_OPEN_HEIGHT + footerTuckOffset);
  const scrollBottomPad = footer
    ? effectiveFooterHeight + space.group
    : space.padding + closedSafeBottom;
  const keyboardBottomOffset = footer ? footerOpenHeight + space.group : space.group;
  const bodyChildren = scroll || footer ? (
    <FloatingTabBarInsetContext.Provider value={0}>{children}</FloatingTabBarInsetContext.Provider>
  ) : children;

  useEffect(() => {
    if (!hideTabBar && (footer || onBack)) tabBarVisibility?.show();
  }, [footer, hideTabBar, onBack, tabBarVisibility]);
  const { width, height: windowHeight } = useWindowDimensions();
  const reduceTransparency = useReduceTransparency();
  const margin = width - left - right < 400 ? space.padding : space.group;
  const hasHeader = Boolean(title || onBack || headerRight);
  const [scrollY] = useState(() => new Animated.Value(0));

  const headerOpacity = scrollY.interpolate({
    inputRange: [0, 18],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const useHeaderBlur = Platform.OS === 'ios' && !reduceTransparency;
  const pageBg = surface === 'white' ? colors.surface : colors.canvas;
  const headerBackdropBg = overlay !== 'none'
    ? reduceTransparency
      ? '#C5ECE5'
      : Platform.OS === 'ios'
        ? 'rgba(186, 234, 226, 0.36)'
        : 'rgba(196, 237, 230, 0.94)'
    : surface === 'white'
      ? reduceTransparency
        ? colors.surface
        : Platform.OS === 'ios'
          ? 'rgba(255, 255, 255, 0.82)'
          : 'rgba(255, 255, 255, 0.96)'
      : reduceTransparency
        ? colors.canvas
        : Platform.OS === 'ios'
          ? 'rgba(244, 248, 247, 0.78)'
          : 'rgba(244, 248, 247, 0.96)';
  const headerHairlineBg = overlay !== 'none' ? 'rgba(0, 110, 105, 0.12)' : colors.divider;
  const footerMaxHeight = Math.round(windowHeight * 0.35) + footerTuckOffset;
  const dismissMode = Platform.OS === 'ios' ? 'interactive' : 'none';

  const content = (
    <>
      {overlay !== 'none' && (
        <View
          testID="screen-frame-overlay-layer"
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={styles.overlayLayer}
        >
          <ScreenBackgroundOverlay variant={overlay} />
        </View>
      )}
      <View
        testID="screen-frame-content-layer"
        style={[
          styles.contentLayer,
          {
            paddingTop: hasHeader ? 0 : top,
            // When inside tabs (`tabBarInset > 0`), leave `contentLayer` edge-to-edge so child
            // lists (e.g. ResourceList) scroll behind the floating/translucent tab bar and apply
            // `tabBarInset` inside their own `contentContainerStyle` instead of clipping above it.
            paddingBottom: scroll || footer || tabBarInset > 0 ? 0 : bottom,
            paddingLeft: left,
            paddingRight: right,
          },
        ]}
      >
        {hasHeader && (
          <View testID="screen-frame-header" style={[styles.headerChrome, { paddingTop: top }]}>
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: headerBackdropBg, opacity: headerOpacity },
              ]}
            >
              {useHeaderBlur && (
                <BlurView
                  intensity={60}
                  tint="light"
                  pointerEvents="none"
                  style={StyleSheet.absoluteFill}
                />
              )}
              <View style={[styles.headerEdgeHairline, { backgroundColor: headerHairlineBg }]} />
            </Animated.View>
            <View style={[styles.column, styles.headerBar, { paddingHorizontal: margin }]}>
              {onBack && <IconButton icon="arrow-left" label="Quay lại" variant="tinted" onPress={onBack} />}
              {title && (
                <View style={styles.headerTitle}>
                  <TextBlock role="header" variant="question" text={title} />
                </View>
              )}
              {headerRight && <View style={styles.headerRight}>{headerRight}</View>}
            </View>
          </View>
        )}
        {scroll ? (
          onRefresh ? (
            <PullToRefresh onRefresh={onRefresh} refreshing={refreshing}>
              {pullProps => (
                <KeyboardAwareScrollView
                  style={styles.scroll}
                  bottomOffset={keyboardBottomOffset}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={dismissMode}
                  contentInsetAdjustmentBehavior="never"
                  scrollEventThrottle={pullProps.scrollEventThrottle}
                  bounces={pullProps.bounces}
                  alwaysBounceVertical={pullProps.alwaysBounceVertical}
                  overScrollMode={pullProps.overScrollMode}
                  onScrollEndDrag={pullProps.onScrollEndDrag}
                  onScroll={event => {
                    pullProps.onScroll(event);
                    scrollY.setValue(Math.max(0, event.nativeEvent.contentOffset.y));
                    if (!footer && !hideTabBar) tabBarVisibility?.onScroll(event);
                  }}
                  contentContainerStyle={[
                    styles.body,
                    styles.column,
                    { paddingHorizontal: margin, paddingBottom: scrollBottomPad },
                    centered && styles.center,
                  ]}
                >
                  {bodyChildren}
                </KeyboardAwareScrollView>
              )}
            </PullToRefresh>
          ) : (
            <KeyboardAwareScrollView
              style={styles.scroll}
              bottomOffset={keyboardBottomOffset}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={dismissMode}
              contentInsetAdjustmentBehavior="never"
              bounces
              alwaysBounceVertical
              overScrollMode="always"
              scrollEventThrottle={16}
              onScroll={event => {
                scrollY.setValue(Math.max(0, event.nativeEvent.contentOffset.y));
                if (!footer && !hideTabBar) tabBarVisibility?.onScroll(event);
              }}
              contentContainerStyle={[
                styles.body,
                styles.column,
                { paddingHorizontal: margin, paddingBottom: scrollBottomPad },
                centered && styles.center,
              ]}
            >
              {bodyChildren}
            </KeyboardAwareScrollView>
          )
        ) : (
          <View style={[styles.column, styles.nonScrollBody, { paddingHorizontal: margin }]}>
            {bodyChildren}
          </View>
        )}
        {footer && (
          scroll ? (
            <KeyboardStickyView
              testID="screen-frame-footer-sticky"
              offset={{ closed: 0, opened: footerTuckOffset }}
              style={styles.footerStickyHost}
            >
              <ScrollView
                testID="screen-frame-footer"
                style={[styles.fixed, styles.footerChrome, { maxHeight: footerMaxHeight }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                onLayout={event => {
                  const next = Math.ceil(event.nativeEvent.layout.height);
                  if (next > 0) {
                    setFooterMeasuredHeight(prev => (prev !== null && Math.abs(prev - next) <= 1 ? prev : next));
                  }
                }}
                contentContainerStyle={[
                  styles.footer,
                  styles.column,
                  { paddingHorizontal: margin, paddingBottom: footerClosedPad },
                ]}
              >
                {footer}
              </ScrollView>
            </KeyboardStickyView>
          ) : (
            <ScrollView
              testID="screen-frame-footer"
              style={[styles.fixed, styles.footerChrome, { maxHeight: footerMaxHeight }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                styles.footer,
                styles.column,
                { paddingHorizontal: margin, paddingBottom: footerClosedPad },
              ]}
            >
              {footer}
            </ScrollView>
          )
        )}
      </View>
    </>
  );

  if (!scroll) {
    return (
      <KeyboardAvoidingView behavior="padding" style={[styles.page, { backgroundColor: pageBg }]}>
        {content}
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={[styles.page, { backgroundColor: pageBg }]}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  overlayLayer: { ...StyleSheet.absoluteFill, zIndex: 0 },
  contentLayer: { flex: 1, zIndex: 1 },
  column: { width: '100%', maxWidth: sizes.column, alignSelf: 'center' },
  scroll: { flex: 1, width: '100%' },
  nonScrollBody: { flex: 1 },
  headerChrome: {
    position: 'relative',
    zIndex: 2,
  },
  headerEdgeHairline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.padding,
    paddingTop: space.gap,
    paddingBottom: space.gap,
  },
  headerTitle: { flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  footerStickyHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 3,
  },
  fixed: { flexGrow: 0 },
  footerChrome: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
  footer: {
    paddingTop: 12,
    paddingBottom: space.padding,
    gap: space.gap,
  },
  body: { flexGrow: 1, paddingVertical: space.padding, gap: space.padding },
  center: { justifyContent: 'center' },
});
