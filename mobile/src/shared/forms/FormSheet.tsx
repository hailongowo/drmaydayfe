import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { projectMomentum, rubberband, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { FloatingTabBarInsetContext, useFloatingTabBarInset, useTabBarVisibility } from '@/shared/ui/tabBarInset';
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
  const depth = useSharedValue(props.visible ? 1 : 0);

  useEffect(() => {
    if (props.background === undefined) return;
    if (reduced) {
      depth.set(props.visible ? 1 : 0);
      return;
    }
    depth.set(withSpring(props.visible ? 1 : 0, SPRINGS.ui));
  }, [depth, props.background, props.visible, reduced]);

  const bgStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(depth.value, [0, 1], [1, reduced ? 1 : 0.975]) }],
  }));

  if (props.background === undefined) {
    return props.visible ? <OpenSheet {...props} /> : null;
  }

  return <View style={styles.screen}>
    <Animated.View
      style={[styles.screen, bgStyle]}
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
  const tabBarInset = useFloatingTabBarInset();
  const tabBarVisibility = useTabBarVisibility();
  const { height: windowHeight } = useWindowDimensions();
  const dismissDistance = Math.max(windowHeight, 720);
  const title = useRef<HostInstance>(null);
  const cancelButton = useRef<HostInstance>(null);
  const [discard, ask] = useState(false);
  const saving = useRef(false);
  const next = useRef<(() => void) | undefined>(undefined);

  const enter = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragOffset = useSharedValue(0);
  const dismissing = useSharedValue(false);

  useEffect(() => {
    tabBarVisibility?.show();
  }, [tabBarVisibility]);

  useEffect(() => {
    if (reduced) {
      enter.set(withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) }));
      return;
    }
    enter.set(withSpring(1, SPRINGS.sheet));
  }, [enter, reduced]);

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

  const promptDirtyDiscard = useCallback(() => {
    Keyboard.dismiss();
    haptics.impact('light');
    ask(true);
  }, []);

  const dismissFromGesture = useCallback(() => {
    Keyboard.dismiss();
    onCancel();
  }, [onCancel]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!submitting && !discard)
        .activeOffsetY([-6, 6])
        .failOffsetX([-24, 24])
        .onBegin(() => {
          dismissing.set(false);
          cancelAnimation(dragY);
          dragOffset.set(dragY.get());
        })
        .onUpdate(event => {
          const raw = dragOffset.get() + event.translationY;
          dragY.set(raw < 0 ? rubberband(raw, dismissDistance * 0.35, 0.45) : raw);
        })
        .onEnd(event => {
          const currentY = Math.max(0, dragOffset.get() + event.translationY);
          const projectedY = currentY + projectMomentum(event.velocityY, 0.992);
          const dismissThreshold = Math.min(dismissDistance * 0.25, 160);

          if (projectedY <= dismissThreshold) {
            dragOffset.set(0);
            dragY.set(withSpring(0, { ...SPRINGS.sheet, velocity: event.velocityY }));
            return;
          }
          if (dirty) {
            dragOffset.set(0);
            dragY.set(withSpring(0, { ...SPRINGS.sheet, velocity: event.velocityY }));
            scheduleOnRN(promptDirtyDiscard);
            return;
          }
          dismissing.set(true);
          if (reduced) {
            scheduleOnRN(dismissFromGesture);
            return;
          }
          dragY.set(
            withSpring(
              dismissDistance,
              { ...SPRINGS.ui, velocity: Math.max(event.velocityY, 600) },
              finished => {
                if (finished && dismissing.get()) {
                  scheduleOnRN(dismissFromGesture);
                }
              },
            ),
          );
        }),
    [
      dirty,
      discard,
      dismissDistance,
      dismissFromGesture,
      dismissing,
      dragOffset,
      dragY,
      promptDirtyDiscard,
      reduced,
      submitting,
    ],
  );

  const scrimStyle = useAnimatedStyle(() => {
    const dragFade = interpolate(dragY.value, [0, dismissDistance * 0.6], [1, 0], Extrapolation.CLAMP);
    return { opacity: enter.value * dragFade };
  });

  const sheetStyle = useAnimatedStyle(() => {
    const enterY = reduced ? 0 : interpolate(enter.value, [0, 1], [Math.min(dismissDistance, 360), 0]);
    return {
      opacity: reduced ? interpolate(enter.value, [0, 1], [0.01, 1]) : 1,
      transform: [{ translateY: enterY + dragY.value }],
    };
  });

  async function save() {
    if (saving.current || submitting || discard) return;
    saving.current = true;
    try {
      await onSave();
    } finally {
      saving.current = false;
    }
  }

  const leaveRef = useRef(leave);
  useLayoutEffect(() => {
    leaveRef.current = leave;
  }, [leave]);

  useLayoutEffect(() => guard?.register(after => leaveRef.current(after)), [guard]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (title.current) AccessibilityInfo.sendAccessibilityEvent(title.current, 'focus');
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useLayoutEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveRef.current();
      return true;
    });
    return () => back.remove();
  }, []);

  return <SafeAreaView edges={['left', 'right']} style={styles.scrimHost}
    accessibilityViewIsModal onAccessibilityEscape={() => leave()}>
    <Animated.View pointerEvents="none" style={[styles.scrimBackdrop, scrimStyle]} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.container, { paddingTop: insets.top }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        accessible={false}
        onPress={() => leave()}
      />
      <Animated.View
        style={[styles.sheet, sheetStyle]}
        accessibilityElementsHidden={discard}
        importantForAccessibility={discard ? 'no-hide-descendants' : 'auto'}
      >
        <GestureDetector gesture={panGesture}>
          <View style={styles.dragZone}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <TextBlock ref={title} role="header" variant="question" text={heading} />
              </View>
              <IconButton ref={cancelButton} icon="close" label="Hủy" variant="tinted" disabled={submitting} onPress={() => leave()} />
            </View>
          </View>
        </GestureDetector>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          bounces
          alwaysBounceVertical
          overScrollMode="always"
          contentContainerStyle={styles.content}
        >
          <FloatingTabBarInsetContext.Provider value={0}>
            {children}
          </FloatingTabBarInsetContext.Provider>
        </ScrollView>
        <View style={[styles.footerActions, { paddingBottom: Math.max(insets.bottom, space.padding) + tabBarInset }]}>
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
