import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { type BackgroundVariant, ScreenBackgroundOverlay } from '@/design/icons/BackgroundOverlay';
import { colors, sizes, space } from '@/design/tokens';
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
}: ScreenFrameProps) {
  const insets = useSafeAreaInsets();
  const { top, bottom, left, right } = { ...insets, ...safeInsets };
  const { width } = useWindowDimensions();
  const margin = width - left - right < 400 ? space.padding : space.group;
  const hasHeader = Boolean(title || onBack || headerRight);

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
        <View style={[styles.column, { paddingHorizontal: margin }]}>
          {hasHeader && (
            <View style={styles.headerBar}>
              {onBack && <IconButton icon="arrow-left" label="Quay lại" variant="tinted" onPress={onBack} />}
              {title && (
                <View style={styles.headerTitle}>
                  <TextBlock role="header" variant="question" text={title} />
                </View>
              )}
              {headerRight && <View style={styles.headerRight}>{headerRight}</View>}
            </View>
          )}
          {scroll ? (
            <ScrollView
              style={{ flex: 1 }}
              keyboardShouldPersistTaps="handled"
              contentInsetAdjustmentBehavior="never"
              contentContainerStyle={[styles.group, styles.body, centered && styles.center]}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
          {footer && (
            <ScrollView
              style={styles.fixed}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.footer}
            >
              {footer}
            </ScrollView>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  column: { flex: 1, width: '100%', maxWidth: sizes.column, alignSelf: 'center' },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  group: { paddingVertical: space.gap, gap: space.padding },
  body: { flexGrow: 1, paddingVertical: space.padding },
  center: { justifyContent: 'center' },
});
