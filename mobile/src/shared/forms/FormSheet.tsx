import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type HostInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { TextBlock } from '@/shared/ui/TextBlock';

type Leave = (after?: () => void) => void;
export function createSheetGuard() {
  let active: Leave | undefined;
  return {
    register(leave: Leave) {
      active = leave;
      return () => { if (active === leave) active = undefined; };
    },
    request(after: () => void) {
      if (active) active(after);
      else after();
    },
  };
}
export const SheetGuard = createContext<ReturnType<typeof createSheetGuard> | null>(null);

export type FormSheetProps = {
  visible: boolean;
  heading: string;
  children: ReactNode;
  /** Screen content remains mounted behind the sheet, inside the tab scene. */
  background: ReactNode;
  dirty: boolean;
  submitting: boolean;
  onSave: () => void | Promise<void>;
  onCancel: () => void;
  disabledReason?: string;
};

export function FormSheet(props: FormSheetProps) {
  return <View style={styles.screen}>
    <View style={[styles.screen, props.visible && styles.hidden]} accessibilityElementsHidden={props.visible}
      importantForAccessibility={props.visible ? 'no-hide-descendants' : 'auto'}>
      {props.background}
    </View>
    {props.visible && <OpenSheet {...props} />}
  </View>;
}

function OpenSheet({ heading, children, dirty, submitting, onSave, onCancel, disabledReason }: FormSheetProps) {
  const guard = useContext(SheetGuard);
  const title = useRef<HostInstance>(null);
  const cancelButton = useRef<HostInstance>(null);
  const [discard, ask] = useState(false);
  const saving = useRef(false);
  const next = useRef<(() => void) | undefined>(undefined);

  const leave = useCallback((after?: () => void) => {
    if (saving.current || submitting || discard) return;
    Keyboard.dismiss();
    if (dirty) {
      next.current = after;
      ask(true);
    } else {
      onCancel();
      after?.();
    }
  }, [dirty, discard, onCancel, submitting]);

  async function save() {
    if (saving.current || submitting || discard) return;
    saving.current = true;
    try {
      await onSave();
    } finally {
      saving.current = false;
    }
  }

  useLayoutEffect(() => guard?.register(leave), [guard, leave]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (title.current) AccessibilityInfo.sendAccessibilityEvent(title.current, 'focus');
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });
    return () => back.remove();
  }, [leave]);

  return <SafeAreaView edges={['left', 'right']} style={styles.scrim}
    accessibilityViewIsModal onAccessibilityEscape={() => leave()}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <View style={styles.sheet} accessibilityElementsHidden={discard}
        importantForAccessibility={discard ? 'no-hide-descendants' : 'auto'}>
        <View style={styles.handle} />
        <View style={styles.sheetHeader}>
          <View style={{ flex: 1 }}>
            <TextBlock ref={title} role="header" variant="question" text={heading} />
          </View>
          <IconButton icon="close" label="Đóng" variant="tinted" disabled={submitting} onPress={() => leave()} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {children}
          <View style={styles.footerActions}>
            <ActionButton icon="save" label="Lưu" busyLabel="Đang lưu…" busy={submitting}
              disabled={!!disabledReason || !dirty} disabledReason={disabledReason ?? 'Chưa có thay đổi.'} onPress={() => { void save(); }} />
            <ActionButton ref={cancelButton} label="Hủy" variant="secondary" disabled={submitting}
              disabledReason="Vui lòng chờ lưu xong." onPress={() => leave()} />
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
    <ConfirmDialog visible={discard} summary="Bỏ thay đổi chưa lưu?" trigger={cancelButton}
      confirmLabel="Bỏ thay đổi" cancelLabel="Tiếp tục chỉnh sửa" danger busy={submitting}
      cancel={() => { next.current = undefined; ask(false); }}
      confirm={() => {
        const after = next.current;
        next.current = undefined;
        ask(false);
        onCancel();
        after?.();
      }} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  container: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    ...shadows.overlay, maxHeight: '94%', width: '100%', maxWidth: sizes.column,
    alignSelf: 'center', backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet
  },
  handle: {
    alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill,
    backgroundColor: colors.divider, marginTop: 10, marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', gap: space.gap,
    paddingHorizontal: space.padding, paddingBottom: space.gap,
    borderBottomWidth: 1, borderBottomColor: colors.divider,
  },
  content: { padding: space.padding, gap: space.padding },
  footerActions: { gap: space.gap, paddingTop: space.gap },
});
