import { Picker, PickerIOS } from '@react-native-picker/picker';
import { useCallback, useMemo, useState } from 'react';
import { Keyboard, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { ChevronMorphIcon } from '@/shared/motion/MorphingIcons';
import { PressableScale } from '@/shared/motion/PressableScale';
import { TextBlock } from '@/shared/ui/TextBlock';
import { FieldLabel } from './FieldLabel';

const PLACEHOLDER_VALUE = '__select_placeholder__';

export type SelectOption = {
  id: string;
  label: string;
};

export type SelectFieldProps = {
  label: string;
  required?: boolean;
  value: string | null;
  items: readonly SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  icon?: IconName;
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
  disabled = false,
  error,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>('');
  const [focused, setFocused] = useState(false);

  const selected = useMemo(() => items.find(i => i.id === value), [items, value]);
  const isDisabled = disabled || items.length === 0;
  const displayLabel = selected ? selected.label : placeholder;
  const triggerAccessibilityLabel = `${label}: ${displayLabel}`;

  const openIosPicker = useCallback(() => {
    if (isDisabled) return;
    Keyboard.dismiss();
    setDraft(selected ? selected.id : items[0].id);
    setOpen(true);
  }, [isDisabled, items, selected]);

  const closeIosPicker = useCallback(() => {
    setOpen(false);
  }, []);

  const confirmIosPicker = useCallback(() => {
    setOpen(false);
    if (!items.some(item => item.id === draft)) return;
    if (draft !== value) {
      haptics.selection();
      onChange(draft);
    }
  }, [draft, items, onChange, value]);

  const handleAndroidChange = useCallback(
    (nextValue: string) => {
      if (isDisabled || nextValue === PLACEHOLDER_VALUE) return;
      if (nextValue === value) return;
      if (!items.some(item => item.id === nextValue)) return;
      haptics.selection();
      onChange(nextValue);
    },
    [isDisabled, items, onChange, value],
  );

  const triggerContent = (
    <>
      {icon && <Icon name={icon} color={isDisabled ? colors.disabled : colors.primary} size={20} />}
      <View style={styles.triggerText}>
        <TextBlock text={displayLabel} tone={selected ? 'ink' : 'primary'} />
      </View>
      <ChevronMorphIcon
        expanded={Platform.OS === 'ios' ? open : focused}
        color={isDisabled ? colors.disabled : colors.primary}
        size={20}
      />
    </>
  );

  if (Platform.OS === 'android') {
    const androidValue = selected ? selected.id : PLACEHOLDER_VALUE;
    return (
      <View style={styles.group}>
        <FieldLabel text={label} required={required} />
        <View
          style={[
            styles.trigger,
            focused && styles.triggerPressed,
            error && styles.triggerError,
            isDisabled && styles.triggerDisabled,
          ]}
        >
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            style={styles.androidTriggerRow}
          >
            {triggerContent}
          </View>
          <Picker
            testID="select-picker-android"
            mode="dialog"
            prompt={label}
            enabled={!isDisabled}
            accessibilityLabel={triggerAccessibilityLabel}
            selectedValue={androidValue}
            onFocus={() => {
              Keyboard.dismiss();
              setFocused(true);
            }}
            onBlur={() => setFocused(false)}
            onValueChange={itemValue => handleAndroidChange(String(itemValue))}
            style={styles.androidPickerOverlay}
          >
            {!selected && (
              <Picker.Item
                label={placeholder}
                value={PLACEHOLDER_VALUE}
                color={colors.disabled}
              />
            )}
            {items.map(item => (
              <Picker.Item key={item.id} label={item.label} value={item.id} />
            ))}
          </Picker>
        </View>
        {error && <TextBlock role="alert" tone="danger" text={error} />}
      </View>
    );
  }

  return (
    <View style={styles.group}>
      <FieldLabel text={label} required={required} />
      <PressableScale
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={triggerAccessibilityLabel}
        accessibilityState={{ disabled: isDisabled, expanded: open }}
        disabled={isDisabled}
        onPress={openIosPicker}
        style={({ pressed }) => [
          styles.trigger,
          pressed && styles.triggerPressed,
          error && styles.triggerError,
          isDisabled && styles.triggerDisabled,
        ]}
      >
        {triggerContent}
      </PressableScale>
      {error && <TextBlock role="alert" tone="danger" text={error} />}

      <Modal visible={open} transparent animationType="slide" onRequestClose={closeIosPicker}>
        <SafeAreaProvider>
          <View style={styles.scrim} accessibilityViewIsModal onAccessibilityEscape={closeIosPicker}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng danh sách chọn"
              style={StyleSheet.absoluteFill}
              onPress={closeIosPicker}
            />
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.iosSheet}>
              <View style={styles.iosToolbar}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hủy"
                  onPress={closeIosPicker}
                  style={({ pressed }) => [styles.toolbarButton, pressed && styles.toolbarButtonPressed]}
                >
                  <TextBlock variant="action" tone="inkMuted" text="Hủy" />
                </Pressable>
                <View style={styles.toolbarTitle}>
                  <TextBlock role="header" variant="action" text={label} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Xong"
                  onPress={confirmIosPicker}
                  style={({ pressed }) => [styles.toolbarButton, pressed && styles.toolbarButtonPressed]}
                >
                  <TextBlock variant="action" tone="primary" text="Xong" />
                </Pressable>
              </View>
              <PickerIOS
                testID="select-picker-ios"
                selectedValue={draft}
                themeVariant="light"
                accessibilityLabel={label}
                itemStyle={styles.iosPickerItem}
                onValueChange={itemValue => setDraft(String(itemValue))}
              >
                {items.map(item => (
                  <PickerIOS.Item key={item.id} label={item.label} value={item.id} color={colors.ink} />
                ))}
              </PickerIOS>
            </SafeAreaView>
          </View>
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
    overflow: 'hidden',
  },
  triggerPressed: { backgroundColor: colors.selected },
  triggerError: { borderColor: colors.danger },
  triggerDisabled: { backgroundColor: colors.disabledSurface, borderColor: colors.disabled },
  triggerText: { flex: 1 },
  androidTriggerRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  androidPickerOverlay: {
    ...StyleSheet.absoluteFill,
    opacity: 0,
  },
  scrim: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
  },
  iosSheet: {
    ...shadows.overlay,
    width: '100%',
    maxWidth: sizes.column,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: 'hidden',
  },
  iosToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: sizes.target,
    paddingHorizontal: space.gap,
    backgroundColor: colors.surfaceMuted,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  toolbarButton: {
    minHeight: sizes.target,
    minWidth: sizes.target,
    paddingHorizontal: space.padding,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.control,
  },
  toolbarButtonPressed: {
    backgroundColor: colors.selected,
  },
  toolbarTitle: {
    flex: 1,
    alignItems: 'center',
  },
  iosPickerItem: {
    color: colors.ink,
    fontSize: 20,
  },
});
