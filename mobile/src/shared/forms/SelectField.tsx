import { useCallback, useMemo, useState } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space, typography } from '@/design/tokens';
import { CheckMorphIcon, ChevronMorphIcon } from '@/shared/motion/MorphingIcons';
import { PressableScale } from '@/shared/motion/PressableScale';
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
  const [dismissing, setDismissing] = useState(false);
  const [query, setQuery] = useState('');
  const reduced = useReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
  const dismissDistance = Math.max(windowHeight, 720);
  const [dragY] = useState(() => new Animated.Value(0));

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
    setDismissing(false);
    dragY.setValue(0);
    setOpen(true);
  }, [dragY]);

  const close = useCallback(() => {
    setDismissing(false);
    setOpen(false);
    setQuery('');
  }, []);

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gesture) =>
      !dismissing && gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderMove: (_, gesture) => {
      if (dismissing) return;
      dragY.setValue(Math.max(0, gesture.dy));
    },
    onPanResponderRelease: (_, gesture) => {
      if (dismissing) return;
      if (gesture.dy > 80 || gesture.vy > 0.55) {
        setDismissing(true);
        if (reduced) {
          close();
          return;
        }
        Animated.timing(dragY, {
          toValue: dismissDistance,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) close();
        });
      } else {
        Animated.spring(dragY, {
          toValue: 0,
          speed: 32,
          bounciness: 4,
          useNativeDriver: true,
        }).start();
      }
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
  }), [close, dismissDistance, dismissing, dragY, reduced]);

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

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.scrim} accessibilityViewIsModal onAccessibilityEscape={close}>
            <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
            <Animated.View style={[styles.sheet, { transform: [{ translateY: dragY }] }]}>
              <View {...panResponder.panHandlers}>
                <View style={styles.handle} />
                <View style={styles.header}>
                  <View style={{ flex: 1 }}>
                    <TextBlock role="header" variant="action" text={label} />
                  </View>
                  <IconButton icon="close" label="Đóng" variant="tinted" onPress={close} />
                </View>
              </View>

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
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.gap },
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
    minHeight: 44,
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
