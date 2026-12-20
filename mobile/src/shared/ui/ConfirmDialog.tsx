import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { type HostInstance, AccessibilityInfo, Animated, Easing, Modal, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { ActionButton } from './ActionButton';
import { TextBlock } from './TextBlock';

export type ConfirmDialogProps = {
  visible: boolean;
  summary: string;
  confirmLabel: string;
  cancelLabel?: string | null;
  detail?: string;
  confirm: () => void;
  cancel: () => void;
  trigger: RefObject<HostInstance | null>;
  busy?: boolean;
  danger?: boolean;
};

export function ConfirmDialog({ visible, summary, detail, confirmLabel, cancelLabel = 'Hủy',
  confirm, cancel, trigger, busy = false, danger = false }: ConfirmDialogProps) {
  const reduced = useReduceMotion();
  const heading = useRef<HostInstance>(null);
  const acted = useRef(false);
  const opened = useRef(false);
  const showing = useRef(visible);
  const [enter] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => { showing.current = visible; }, [visible]);

  const restore = useCallback(() => {
    if (!opened.current || showing.current) return;
    opened.current = false;
    if (trigger.current) AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
  }, [trigger]);

  useEffect(() => {
    if (visible) {
      acted.current = false;
      if (reduced) {
        enter.setValue(1);
      } else {
        enter.setValue(0);
        Animated.timing(enter, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
    } else if (Platform.OS === 'android' && opened.current) {
      // Android does not deliver Modal.onDismiss.
      const frame = requestAnimationFrame(restore);
      return () => cancelAnimationFrame(frame);
    }
  }, [enter, reduced, visible, busy, restore]);

  function choose(action: () => void) {
    if (busy || acted.current || !visible) return;
    acted.current = true;
    action();
  }

  const dialogScale = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1],
  });

  const close = () => choose(cancel);
  return <Modal testID="confirm-dialog" visible={visible} transparent animationType="none" onRequestClose={close}
    onShow={() => {
      opened.current = true;
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    }} onDismiss={restore}>
    <SafeAreaProvider>
      <SafeAreaView style={styles.scrim} accessibilityViewIsModal onAccessibilityEscape={close}>
        <Animated.View style={[styles.dialogWrap, { transform: [{ scale: dialogScale }] }]}>
          <ScrollView style={styles.dialog} contentContainerStyle={styles.content}>
            <TextBlock ref={heading} role="header" variant="question" text={summary} />
            {detail && <TextBlock text={detail} />}
            <ActionButton variant={danger ? 'danger' : 'primary'} label={confirmLabel}
              busy={busy} onPress={() => choose(confirm)} />
            {cancelLabel !== null && <ActionButton variant="secondary" label={cancelLabel} disabled={busy}
              disabledReason="Vui lòng chờ xử lý xong." onPress={close} />}
          </ScrollView>
        </Animated.View>
      </SafeAreaView>
    </SafeAreaProvider>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, padding: space.padding, backgroundColor: colors.scrim, justifyContent: 'center' },
  dialogWrap: { maxWidth: sizes.column, width: '100%', alignSelf: 'center' },
  dialog: {
    ...shadows.overlay, flexGrow: 0, width: '100%',
    backgroundColor: colors.surface, borderRadius: radius.card,
  },
  content: { padding: space.padding, gap: space.padding },
});
