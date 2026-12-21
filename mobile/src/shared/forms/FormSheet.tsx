import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Keyboard, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, shadows, sizes, space } from '@/design/tokens';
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
  if (props.background === undefined) {
    return props.visible ? <OpenSheet {...props} /> : null;
  }
  return <View style={styles.screen}>
    <View
      style={styles.screen}
      pointerEvents={props.visible ? 'none' : 'auto'}
      accessibilityElementsHidden={props.visible}
      importantForAccessibility={props.visible ? 'no-hide-descendants' : 'auto'}
    >
      {props.background}
    </View>
    {props.visible && <OpenSheet {...props} />}
  </View>;
}

function OpenSheet({ heading, children, dirty, submitting, onSave, onCancel, saveLabel = 'Lưu', disabledReason }: FormSheetProps) {
  const guard = useContext(SheetGuard);
  const reduced = useReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
  const dismissDistance = Math.max(windowHeight, 720);
  const title = useRef<HostInstance>(null);
  const cancelButton = useRef<HostInstance>(null);
  const [discard, ask] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const saving = useRef(false);
  const next = useRef<(() => void) | undefined>(undefined);
  const [enter] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const [dragY] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      enter.setValue(1);
      return;
    }
    Animated.timing(enter, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter, reduced]);

  const sheetTranslateY = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [48, 0],
  });
  const combinedTranslateY = Animated.add(sheetTranslateY, dragY);
  const scrimOpacity = dragY.interpolate({
    inputRange: [0, dismissDistance * 0.6],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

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

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gesture) =>
      !submitting && !discard && !dismissing && gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderMove: (_, gesture) => {
      if (submitting || discard || dismissing) return;
      dragY.setValue(Math.max(0, gesture.dy));
    },
    onPanResponderRelease: (_, gesture) => {
      if (dismissing) return;
      const shouldDismiss = !submitting && !discard && (gesture.dy > 80 || gesture.vy > 0.55);
      if (!shouldDismiss) {
        Animated.spring(dragY, {
          toValue: 0,
          speed: 32,
          bounciness: 4,
          useNativeDriver: true,
        }).start();
        return;
      }
      if (dirty) {
        Animated.spring(dragY, {
          toValue: 0,
          speed: 32,
          bounciness: 4,
          useNativeDriver: true,
        }).start();
        Keyboard.dismiss();
        ask(true);
        return;
      }
      setDismissing(true);
      Keyboard.dismiss();
      if (reduced) {
        onCancel();
        return;
      }
      Animated.timing(dragY, {
        toValue: dismissDistance,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) onCancel();
      });
    },
    onPanResponderTerminate: () => {
      if (dismissing) return;
      Animated.spring(dragY, {
        toValue: 0,
        speed: 32,
        bounciness: 4,
        useNativeDriver: true,
      }).start();
    },
  }), [dirty, discard, dismissDistance, dismissing, dragY, onCancel, reduced, submitting]);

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
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <Pressable
        style={StyleSheet.absoluteFill}
        accessible={false}
        onPress={() => leave()}
      />
      <Animated.View
        style={[styles.sheet, { transform: [{ translateY: combinedTranslateY }] }]}
        accessibilityElementsHidden={discard}
        importantForAccessibility={discard ? 'no-hide-descendants' : 'auto'}
      >
        <View {...panResponder.panHandlers} style={styles.dragZone}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <TextBlock ref={title} role="header" variant="question" text={heading} />
            </View>
            <IconButton icon="close" label="Đóng" variant="tinted" disabled={submitting} onPress={() => leave()} />
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {children}
          <View style={styles.footerActions}>
            <ActionButton icon="save" label={saveLabel} busyLabel="Đang lưu…" busy={submitting}
              disabled={!!disabledReason || !dirty} disabledReason={disabledReason ?? 'Chưa có thay đổi.'} onPress={() => { void save(); }} />
            <ActionButton ref={cancelButton} label="Hủy" variant="secondary" disabled={submitting}
              disabledReason="Vui lòng chờ lưu xong." onPress={() => leave()} />
          </View>
        </ScrollView>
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
  footerActions: { gap: space.gap, paddingTop: space.gap },
});
