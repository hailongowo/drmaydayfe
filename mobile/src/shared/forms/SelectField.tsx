import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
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
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space, typography } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { CheckMorphIcon, ChevronMorphIcon } from '@/shared/motion/MorphingIcons';
import { PressableScale } from '@/shared/motion/PressableScale';
import { projectMomentum, rubberband, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { IconButton } from '@/shared/ui/IconButton';
import { TextBlock } from '@/shared/ui/TextBlock';
import { FieldLabel } from './FieldLabel';

export type SelectOption = {
  id: string;
  label: string;
  subtitle?: string;
};

export type SelectFieldProps = {
  label: string;
  required?: boolean;
  value: string | null;
  items: readonly SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  icon?: IconName;
  searchable?: boolean;
  disabled?: boolean;
  error?: string;
};

export function SelectField({
  label,
  required,
  value,
  items,
  onChange,
  placeholder = 'Chọn một mục',
  icon,
  searchable = false,
  disabled = false,
  error,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const reduced = useReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
  const dismissDistance = Math.max(windowHeight, 720);

  const enter = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragOffset = useSharedValue(0);
  const dismissing = useSharedValue(false);

  const selected = useMemo(() => items.find(i => i.id === value), [items, value]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      item =>
        item.label.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q)),
    );
  }, [items, query]);

  const openModal = useCallback(() => {
    dismissing.set(false);
    dragOffset.set(0);
    dragY.set(0);
    enter.set(0);
    setOpen(true);
  }, [dismissing, dragOffset, dragY, enter]);

  useEffect(() => {
    if (!open) return;
    if (reduced) {
      enter.set(withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) }));
      return;
    }
    enter.set(withSpring(1, SPRINGS.sheet));
  }, [enter, open, reduced]);

  const close = useCallback(() => {
    dismissing.set(false);
    dragOffset.set(0);
    setOpen(false);
    setQuery('');
  }, [dismissing, dragOffset]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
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

          if (projectedY > dismissThreshold) {
            dismissing.set(true);
            if (reduced) {
              scheduleOnRN(close);
              return;
            }
            dragY.set(
              withSpring(
                dismissDistance,
                { ...SPRINGS.ui, velocity: Math.max(event.velocityY, 600) },
                finished => {
                  if (finished && dismissing.get()) {
                    scheduleOnRN(close);
                  }
                },
              ),
            );
          } else {
            dragOffset.set(0);
            dragY.set(withSpring(0, { ...SPRINGS.sheet, velocity: event.velocityY }));
          }
        }),
    [close, dismissDistance, dismissing, dragOffset, dragY, reduced],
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

  return (
    <View style={styles.group}>
      <FieldLabel text={label} required={required} />
      <PressableScale
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected ? selected.label : placeholder}`}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={openModal}
        style={({ pressed }) => [
          styles.trigger,
          pressed && styles.triggerPressed,
          error && styles.triggerError,
          disabled && styles.triggerDisabled,
        ]}
      >
        {icon && <Icon name={icon} color={disabled ? colors.disabled : colors.primary} size={20} />}
        <View style={{ flex: 1 }}>
          <TextBlock
            text={selected ? selected.label : placeholder}
            tone={selected ? 'ink' : 'primary'}
          />
        </View>
        <ChevronMorphIcon expanded={open} color={disabled ? colors.disabled : colors.primary} size={20} />
      </PressableScale>
      {error && <TextBlock role="alert" tone="danger" text={error} />}

      <Modal visible={open} transparent animationType="none" onRequestClose={close}>
        <GestureHandlerRootView style={styles.modalRoot}>
          <SafeAreaProvider>
            <SafeAreaView style={styles.scrim} accessibilityViewIsModal onAccessibilityEscape={close}>
              <Animated.View pointerEvents="none" style={[styles.scrimBackdrop, scrimStyle]} />
              <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
              <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <Animated.View style={[styles.sheet, sheetStyle]}>
                  <GestureDetector gesture={panGesture}>
                    <View>
                      <View style={styles.handle} />
                      <View style={styles.header}>
                        <View style={{ flex: 1 }}>
                          <TextBlock role="header" variant="action" text={label} />
                        </View>
                        <IconButton icon="close" label="Đóng" variant="tinted" onPress={close} />
                      </View>
                    </View>
                  </GestureDetector>

                  {searchable && (
                    <View style={styles.searchRow}>
                      <Icon name="search" color={colors.primary} size={20} />
                      <TextInput
                        accessibilityLabel={`Tìm trong ${label}`}
                        placeholder="Tìm nhanh…"
                        placeholderTextColor={colors.disabled}
                        value={query}
                        onChangeText={setQuery}
                        autoCorrect={false}
                        style={styles.searchInput}
                      />
                      {!!query && (
                        <IconButton icon="close" label="Xóa tìm kiếm" onPress={() => setQuery('')} size={18} />
                      )}
                    </View>
                  )}

                  <ScrollView
                    style={styles.list}
                    contentContainerStyle={styles.listContent}
                    keyboardShouldPersistTaps="handled"
                    bounces
                    alwaysBounceVertical
                    overScrollMode="always"
                  >
                    {filtered.length === 0 ? (
                      <View style={styles.empty}>
                        <TextBlock variant="caption" text="Không tìm thấy lựa chọn phù hợp." />
                      </View>
                    ) : (
                      filtered.map(item => {
                        const active = item.id === value;
                        return (
                          <PressableScale
                            key={item.id}
                            scaleTo={0.985}
                            accessibilityRole="radio"
                            accessibilityLabel={item.label}
                            accessibilityState={{ checked: active }}
                            onPress={() => {
                              if (item.id !== value) haptics.selection();
                              onChange(item.id);
                              close();
                            }}
                            style={({ pressed }) => [
                              styles.option,
                              (active || pressed) && styles.optionActive,
                            ]}
                          >
                            <View style={{ flex: 1, gap: space.gap }}>
                              <TextBlock text={item.label} tone={active ? 'primary' : 'ink'} />
                              {item.subtitle && <TextBlock variant="caption" text={item.subtitle} />}
                            </View>
                            {active && <CheckMorphIcon checked={active} color={colors.primary} size={20} />}
                          </PressableScale>
                        );
                      })
                    )}
                  </ScrollView>
                </Animated.View>
              </KeyboardAvoidingView>
            </SafeAreaView>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.gap },
  modalRoot: { flex: 1 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    minHeight: sizes.target,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  triggerPressed: { backgroundColor: colors.selected },
  triggerError: { borderColor: colors.danger },
  triggerDisabled: { backgroundColor: colors.disabledSurface, borderColor: colors.disabled },
  scrim: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrimBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  sheet: {
    ...shadows.overlay,
    maxHeight: '80%',
    width: '100%',
    maxWidth: sizes.column,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingBottom: space.padding,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.divider,
    marginTop: space.gap,
    marginBottom: space.gap,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: space.gap,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    marginHorizontal: space.padding,
    marginTop: space.padding,
    paddingLeft: space.padding,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  searchInput: {
    ...typography.body,
    flex: 1,
    minHeight: sizes.target,
    color: colors.ink,
  },
  list: { maxHeight: 380 },
  listContent: { padding: space.padding, gap: space.gap },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    minHeight: sizes.target,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  optionActive: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  empty: { paddingVertical: space.group, alignItems: 'center' },
});
