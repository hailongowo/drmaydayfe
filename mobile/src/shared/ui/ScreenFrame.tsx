import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { colors, sizes, space } from '@/design/tokens';
import { ActionButton } from './ActionButton';
import { TextBlock } from './TextBlock';

export type ScreenFrameProps = {
  title?: string;
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  safeInsets?: Partial<EdgeInsets>;
  scroll?: boolean;
  centered?: boolean;
};

export function ScreenFrame({ title, onBack, children, footer, safeInsets,
  scroll = true, centered = false }: ScreenFrameProps) {
  const insets = useSafeAreaInsets();
  const { top, bottom, left, right } = { ...insets, ...safeInsets };
  const { width } = useWindowDimensions();
  const margin = width - left - right < 400 ? space.padding : space.group;

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
    <View style={{ flex: 1, paddingTop: top, paddingBottom: bottom, paddingLeft: left, paddingRight: right }}>
      <View style={[styles.column, { paddingHorizontal: margin }]}>
        {(title || onBack) && <ScrollView style={styles.fixed} contentContainerStyle={styles.group}>
          {onBack && <ActionButton variant="text" label="Quay lại" onPress={onBack} />}
          {title && <TextBlock role="header" variant="question" text={title} />}
        </ScrollView>}
        {scroll ? <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.group, styles.body, centered && styles.center]}>
          {children}
        </ScrollView> : children}
        {footer && <ScrollView style={styles.fixed} keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.group}>{footer}</ScrollView>}
      </View>
    </View>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  column: { flex: 1, width: '100%', maxWidth: sizes.column, alignSelf: 'center' },
  fixed: { flexGrow: 0, maxHeight: '33%' },
  group: { paddingVertical: space.gap, gap: space.gap },
  body: { flexGrow: 1, paddingVertical: space.padding },
  center: { justifyContent: 'center' },
});
