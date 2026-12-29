import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  KeyboardAwareScrollView,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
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
import { FloatingTabBarInsetContext, useFloatingTabBarInset, useHideTabBar } from '@/shared/ui/tabBarInset';
import { TextBlock } from '@/shared/ui/TextBlock';

type PortalEntry = { id: string; node: ReactNode };

export function createSheetPortalStore() {
  let entries: PortalEntry[] = [];
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    snapshot() {
      return entries;
    },
    mount(id: string, node: ReactNode) {
      const idx = entries.findIndex(e => e.id === id);
      if (idx >= 0) {
        if (entries[idx].node === node) return;
        entries = entries.map(e => (e.id === id ? { id, node } : e));
      } else {
        entries = [...entries, { id, node }];
      }
      emit();
    },
    unmount(id: string) {
      if (!entries.some(e => e.id === id)) return;
      entries = entries.filter(e => e.id !== id);
      emit();
    },
  };
}

export type SheetPortalStore = ReturnType<typeof createSheetPortalStore>;
export const SheetPortalContext = createContext<SheetPortalStore | null>(null);

export function SheetOverlayHost() {
  const portal = useContext(SheetPortalContext);
  const subscribe = useCallback(
    (listener: () => void) => (portal ? portal.subscribe(listener) : () => { }),
    [portal],
  );
  const getSnapshot = useCallback(
    () => (portal ? portal.snapshot() : EMPTY_ENTRIES),
    [portal],
  );
  const entries = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (entries.length === 0) return null;
  return (
    <View testID="sheet-overlay-host" pointerEvents="box-none" style={styles.overlayHost}>
      <FloatingTabBarInsetContext.Provider value={0}>
        {entries.map(entry => (
          <Fragment key={entry.id}>{entry.node}</Fragment>
        ))}
      </FloatingTabBarInsetContext.Provider>
    </View>
  );
}

const EMPTY_ENTRIES: PortalEntry[] = [];

function SheetPortal({ portal, children }: { portal: SheetPortalStore; children: ReactNode }) {
  const id = useId();
  useLayoutEffect(() => {
    portal.mount(id, children);
  }, [portal, id, children]);
  useLayoutEffect(() => () => {
    portal.unmount(id);
  }, [portal, id]);
  return null;
}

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
  const portal = useContext(SheetPortalContext);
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

  const overlay = props.visible ? (
    portal ? <SheetPortal portal={portal}><OpenSheet {...props} /></SheetPortal> : <OpenSheet {...props} />
  ) : null;

  if (props.background === undefined) {
    return overlay;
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
    {overlay}
  </View>;
}

function OpenSheet({ heading, children, dirty, submitting, onSave, onCancel, saveLabel = 'Lưu', disabledReason }: FormSheetProps) {
  const guard = useContext(SheetGuard);
  useHideTabBar(true);
  const reduced = useReduceMotion();
  const insets = useSafeAreaInsets();
  const tabBarInset = useFloatingTabBarInset();
  const { height: windowHeight } = useWindowDimensions();
  const dismissDistance = Math.max(windowHeight, 720);
  const title = useRef<HostInstance>(null);
  const [discard, ask] = useState(false);
  const saving = useRef(false);
  const next = useRef<(() => void) | undefined>(undefined);
  const { progress: keyboardProgress } = useReanimatedKeyboardAnimation();
  // When portaled above TabBar, `tabBarInset` is 0; keep fallback for standalone non-tab mounts.
  const closedExtraBottomPad = tabBarInset > 0
    ? tabBarInset
    : Math.max(insets.bottom - space.padding, 0);
  const headerSaveLabel = saveLabel.length <= 10 ? saveLabel : 'Lưu';

  const enter = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragOffset = useSharedValue(0);
  const dismissing = useSharedValue(false);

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

  const closedPadStyle = useAnimatedStyle(() => ({
    height: interpolate(
      keyboardProgress.value,
      [0, 1],
      [closedExtraBottomPad, 0],
      Extrapolation.CLAMP,
    ),
  }), [closedExtraBottomPad]);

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
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Pressable
        testID="form-sheet-scrim"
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
              <ActionButton
                size="compact"
                icon="save"
                label={headerSaveLabel}
                accessibilityLabel={saveLabel}
                busyLabel="Đang lưu…"
                busy={submitting}
                disabled={!!disabledReason || !dirty}
                disabledReason={disabledReason ?? 'Chưa có thay đổi.'}
                onPress={() => { void save(); }}
              />
            </View>
          </View>
        </GestureDetector>
        <KeyboardAwareScrollView
          testID="form-sheet-scroll"
          mode="layout"
          bottomOffset={space.group}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
          bounces
          alwaysBounceVertical
          overScrollMode="always"
          contentContainerStyle={styles.content}
        >
          <FloatingTabBarInsetContext.Provider value={0}>
            {children}
          </FloatingTabBarInsetContext.Provider>
          <Animated.View testID="form-sheet-closed-pad" style={closedPadStyle} />
        </KeyboardAwareScrollView>
      </Animated.View>
    </View>
    <ConfirmDialog visible={discard} summary="Bỏ thay đổi chưa lưu?" trigger={title}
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
  overlayHost: { ...StyleSheet.absoluteFill, zIndex: 1000, elevation: 1000 },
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
});
