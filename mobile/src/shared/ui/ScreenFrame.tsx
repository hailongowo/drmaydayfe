import { BlurView } from 'expo-blur';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { type BackgroundVariant, ScreenBackgroundOverlay } from '@/design/icons/BackgroundOverlay';
import { colors, sizes, space } from '@/design/tokens';
import { PullToRefresh } from '@/shared/motion/PullToRefresh';
import { useReduceTransparency } from '@/shared/motion/useReduceMotion';
import { IconButton } from './IconButton';
import { FloatingTabBarInsetContext, useFloatingTabBarInset, useTabBarVisibility } from './tabBarInset';
import { TextBlock } from './TextBlock';

export type ScreenFrameProps = {
  title?: string;
  onBack?: () => void;
  headerRight?: ReactNode;
  overlay?: BackgroundVariant;
  surface?: 'canvas' | 'white';
  children: ReactNode;
  footer?: ReactNode;
  safeInsets?: Partial<EdgeInsets>;
  scroll?: boolean;
  centered?: boolean;
  onRefresh?: () => void | Promise<void>;
  refreshing?: boolean;
};

export function ScreenFrame({
  title,
  onBack,
  headerRight,
  overlay = 'wave',
  surface = 'canvas',
  children,
  footer,
  safeInsets,
  scroll = true,
  centered = false,
  onRefresh,
  refreshing = false,
}: ScreenFrameProps) {
  const insets = useSafeAreaInsets();
  const tabBarInset = useFloatingTabBarInset();
  const tabBarVisibility = useTabBarVisibility();
  const { top, bottom, left, right } = { ...insets, ...safeInsets };
  const scrollBottomPad = !footer && tabBarInset > 0 ? space.padding + tabBarInset : space.padding;
  const bodyChildren = scroll || footer ? (
    <FloatingTabBarInsetContext.Provider value={0}>{children}</FloatingTabBarInsetContext.Provider>
  ) : children;

  useEffect(() => {
    if (footer || onBack) tabBarVisibility?.show();
  }, [footer, onBack, tabBarVisibility]);
  const { width } = useWindowDimensions();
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

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.page, { backgroundColor: pageBg }]}>
      {overlay !== 'none' && (
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={StyleSheet.absoluteFill}
        >
          <ScreenBackgroundOverlay variant={overlay} />
        </View>
      )}
      <View style={{ flex: 1, paddingTop: top, paddingBottom: bottom, paddingLeft: left, paddingRight: right }}>
        {hasHeader && (
          <View style={styles.headerChrome}>
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                styles.headerBackdrop,
                reduceTransparency && styles.headerBackdropSolid,
                { opacity: headerOpacity },
              ]}
            >
              {useHeaderBlur && (
                <BlurView
                  intensity={76}
                  tint="light"
                  pointerEvents="none"
                  style={StyleSheet.absoluteFill}
                />
              )}
              <View style={styles.headerEdgeHairline} />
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
                <ScrollView
                  style={styles.scroll}
                  keyboardShouldPersistTaps="handled"
                  contentInsetAdjustmentBehavior="never"
                  scrollEventThrottle={pullProps.scrollEventThrottle}
                  bounces={pullProps.bounces}
                  alwaysBounceVertical={pullProps.alwaysBounceVertical}
                  overScrollMode={pullProps.overScrollMode}
                  onScrollEndDrag={pullProps.onScrollEndDrag}
                  onScroll={event => {
                    pullProps.onScroll(event);
                    scrollY.setValue(Math.max(0, event.nativeEvent.contentOffset.y));
                    if (!footer) tabBarVisibility?.onScroll(event);
                  }}
                  contentContainerStyle={[
                    styles.body,
                    styles.column,
                    { paddingHorizontal: margin, paddingBottom: scrollBottomPad },
                    centered && styles.center,
                  ]}
                >
                  {bodyChildren}
                </ScrollView>
              )}
            </PullToRefresh>
          ) : (
            <ScrollView
              style={styles.scroll}
              keyboardShouldPersistTaps="handled"
              contentInsetAdjustmentBehavior="never"
              bounces
              alwaysBounceVertical
              overScrollMode="always"
              scrollEventThrottle={16}
              onScroll={event => {
                scrollY.setValue(Math.max(0, event.nativeEvent.contentOffset.y));
                if (!footer) tabBarVisibility?.onScroll(event);
              }}
              contentContainerStyle={[
                styles.body,
                styles.column,
                { paddingHorizontal: margin, paddingBottom: scrollBottomPad },
                centered && styles.center,
              ]}
            >
              {bodyChildren}
            </ScrollView>
          )
        ) : (
          <View style={[styles.column, styles.nonScrollBody, { paddingHorizontal: margin }]}>
            {bodyChildren}
          </View>
        )}
        {footer && (
          <ScrollView
            style={[styles.fixed, styles.footerChrome]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.footer,
              styles.column,
              { paddingHorizontal: margin, paddingBottom: space.padding + tabBarInset },
            ]}
          >
            {footer}
          </ScrollView>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  column: { width: '100%', maxWidth: sizes.column, alignSelf: 'center' },
  scroll: { flex: 1, width: '100%' },
  nonScrollBody: { flex: 1 },
  headerChrome: {
    position: 'relative',
    zIndex: 2,
  },
  headerBackdrop: {
    backgroundColor: Platform.OS === 'ios' ? 'rgba(244, 248, 247, 0.78)' : 'rgba(244, 248, 247, 0.96)',
  },
  headerBackdropSolid: {
    backgroundColor: colors.canvas,
  },
  headerEdgeHairline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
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
  fixed: { flexGrow: 0, maxHeight: '33%' },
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
