import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { createSheetPanResponder, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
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
  /** Screen content remains mounted behind the sheet, inside the tab scene. Optional when rendered as a standalone overlay. */
  background?: ReactNode;
  dirty: boolean;
  submitting: boolean;
  onSave: () => void | Promise<void>;
  onCancel: () => void;
  saveLabel?: string;
  disabledReason?: string;
};

export function FormSheet(props: FormSheetProps) {
  const reduced = useReduceMotion();
  const [depth] = useState(() => new Animated.Value(props.visible ? 1 : 0));

  useEffect(() => {
    if (props.background === undefined) return;
    if (reduced) {
      depth.setValue(props.visible ? 1 : 0);
      return;
    }
    Animated.spring(depth, {
      toValue: props.visible ? 1 : 0,
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [depth, props.background, props.visible, reduced]);

  if (props.background === undefined) {
    return props.visible ? <OpenSheet {...props} /> : null;
  }

  const bgScale = depth.interpolate({
    inputRange: [0, 1],
    outputRange: [1, reduced ? 1 : 0.975],
  });

  return <View style={styles.screen}>
    <Animated.View
      style={[styles.screen, { transform: [{ scale: bgScale }] }]}
      pointerEvents={props.visible ? 'none' : 'auto'}
      accessibilityElementsHidden={props.visible}
      importantForAccessibility={props.visible ? 'no-hide-descendants' : 'auto'}
    >
      {props.background}
    </Animated.View>
    {props.visible && <OpenSheet {...props} />}
  </View>;
}

function OpenSheet({ heading, children, dirty, submitting, onSave, onCancel, saveLabel = 'Lưu', disabledReason }: FormSheetProps) {
  const guard = useContext(SheetGuard);
  const reduced = useReduceMotion();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const dismissDistance = Math.max(windowHeight, 720);
  const title = useRef<HostInstance>(null);
  const cancelButton = useRef<HostInstance>(null);
  const [discard, ask] = useState(false);
  const saving = useRef(false);
  const next = useRef<(() => void) | undefined>(undefined);
  const [enter] = useState(() => new Animated.Value(0));
  const [dragY] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      Animated.timing(enter, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      return;
    }
    Animated.spring(enter, {
      toValue: 1,
      ...SPRINGS.sheet,
      useNativeDriver: true,
    }).start();
  }, [enter, reduced]);

  const sheetTranslateY = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : Math.min(dismissDistance, 360), 0],
  });
  const combinedTranslateY = Animated.add(sheetTranslateY, dragY);
  const dragScrim = dragY.interpolate({
    inputRange: [0, dismissDistance * 0.6],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const scrimOpacity = Animated.multiply(enter, dragScrim);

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

  const panResponder = useMemo(
    () =>
      createSheetPanResponder({
        dragY,
        dismissDistance,
        reduced,
        disabled: submitting || discard,
        dirty,
        onDirtyAttempt: () => ask(true),
        onDismiss: onCancel,
      }),
    [dirty, discard, dismissDistance, dragY, onCancel, reduced, submitting],
  );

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

  return <SafeAreaView edges={['left', 'right']} style={styles.scrimHost}
    accessibilityViewIsModal onAccessibilityEscape={() => leave()}>
    <Animated.View pointerEvents="none" style={[styles.scrimBackdrop, { opacity: scrimOpacity }]} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.container, { paddingTop: insets.top }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        accessible={false}
        onPress={() => leave()}
      />
      <Animated.View
        style={[styles.sheet, { opacity: reduced ? enter : 1, transform: [{ translateY: combinedTranslateY }] }]}
        accessibilityElementsHidden={discard}
        importantForAccessibility={discard ? 'no-hide-descendants' : 'auto'}
      >
        <View {...panResponder.panHandlers} style={styles.dragZone}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <TextBlock ref={title} role="header" variant="question" text={heading} />
            </View>
            <IconButton ref={cancelButton} icon="close" label="Hủy" variant="tinted" disabled={submitting} onPress={() => leave()} />
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {children}
        </ScrollView>
        <View style={[styles.footerActions, { paddingBottom: Math.max(insets.bottom, space.padding) }]}>
          <ActionButton icon="save" label={saveLabel} busyLabel="Đang lưu…" busy={submitting}
            disabled={!!disabledReason || !dirty} disabledReason={disabledReason ?? 'Chưa có thay đổi.'} onPress={() => { void save(); }} />
        </View>
      </Animated.View>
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
  scrimHost: { ...StyleSheet.absoluteFill },
  scrimBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  container: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    ...shadows.overlay, maxHeight: '94%', width: '100%', maxWidth: sizes.column,
    alignSelf: 'center', backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet
  },
  dragZone: { paddingTop: space.gap },
  handle: {
    alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill,
    backgroundColor: colors.divider, marginTop: 0, marginBottom: space.gap,
  },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', gap: space.gap,
    paddingHorizontal: space.padding, paddingBottom: space.gap,
    borderBottomWidth: 1, borderBottomColor: colors.divider,
  },
  content: { padding: space.padding, gap: space.padding },
  footerActions: {
    gap: space.gap,
    paddingHorizontal: space.padding,
    paddingTop: space.gap,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
});
