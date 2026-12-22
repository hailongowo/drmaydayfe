import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { type BackgroundVariant, ScreenBackgroundOverlay } from '@/design/icons/BackgroundOverlay';
import { colors, sizes, space } from '@/design/tokens';
import { PullToRefresh } from '@/shared/motion/PullToRefresh';
import { IconButton } from './IconButton';
import { TextBlock } from './TextBlock';

export type ScreenFrameProps = {
  title?: string;
  onBack?: () => void;
  headerRight?: ReactNode;
  overlay?: BackgroundVariant;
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
  children,
  footer,
  safeInsets,
  scroll = true,
  centered = false,
  onRefresh,
  refreshing = false,
}: ScreenFrameProps) {
  const insets = useSafeAreaInsets();
  const { top, bottom, left, right } = { ...insets, ...safeInsets };
  const { width } = useWindowDimensions();
  const margin = width - left - right < 400 ? space.padding : space.group;
  const hasHeader = Boolean(title || onBack || headerRight);
  const [scrolled, setScrolled] = useState(false);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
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
          <View style={[styles.headerChrome, scrolled && styles.headerScrolled]}>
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
                  onScrollEndDrag={pullProps.onScrollEndDrag}
                  onScroll={event => {
                    pullProps.onScroll(event);
                    const next = event.nativeEvent.contentOffset.y > 4;
                    if (next !== scrolled) setScrolled(next);
                  }}
                  contentContainerStyle={[styles.body, styles.column, { paddingHorizontal: margin }, centered && styles.center]}
                >
                  {children}
                </ScrollView>
              )}
            </PullToRefresh>
          ) : (
            <ScrollView
              style={styles.scroll}
              keyboardShouldPersistTaps="handled"
              contentInsetAdjustmentBehavior="never"
              scrollEventThrottle={16}
              onScroll={event => {
                const next = event.nativeEvent.contentOffset.y > 4;
                if (next !== scrolled) setScrolled(next);
              }}
              contentContainerStyle={[styles.body, styles.column, { paddingHorizontal: margin }, centered && styles.center]}
            >
              {children}
            </ScrollView>
          )
        ) : (
          <View style={[styles.column, styles.nonScrollBody, { paddingHorizontal: margin }]}>
            {children}
          </View>
        )}
        {footer && (
          <ScrollView
            style={styles.fixed}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.footer, styles.column, { paddingHorizontal: margin }]}
          >
            {footer}
          </ScrollView>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  column: { width: '100%', maxWidth: sizes.column, alignSelf: 'center' },
  scroll: { flex: 1, width: '100%' },
  nonScrollBody: { flex: 1 },
  headerChrome: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'transparent',
  },
  headerScrolled: {
    borderBottomColor: colors.divider,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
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
  footer: {
    paddingTop: space.gap,
    paddingBottom: space.padding,
    gap: space.gap,
  },
  body: { flexGrow: 1, paddingVertical: space.padding, gap: space.padding },
  center: { justifyContent: 'center' },
});
