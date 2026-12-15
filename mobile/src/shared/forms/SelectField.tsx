import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space, typography } from '@/design/tokens';
import { IconButton } from '@/shared/ui/IconButton';
import { TextBlock } from '@/shared/ui/TextBlock';

export type SelectOption = {
  id: string;
  label: string;
  subtitle?: string;
};

export type SelectFieldProps = {
  label: string;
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

  function close() {
    setOpen(false);
    setQuery('');
  }

  return (
    <View style={styles.group}>
      <TextBlock text={label} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected ? selected.label : placeholder}`}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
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
        <Icon name="chevron-down" color={disabled ? colors.disabled : colors.primary} size={20} />
      </Pressable>
      {error && <TextBlock role="alert" tone="danger" text={error} />}

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.scrim} accessibilityViewIsModal onAccessibilityEscape={close}>
            <View style={styles.sheet}>
              <View style={styles.handle} />
              <View style={styles.header}>
                <View style={{ flex: 1 }}>
                  <TextBlock role="header" variant="action" text={label} />
                </View>
                <IconButton icon="close" label="Đóng" variant="tinted" onPress={close} />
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
                      <Pressable
                        key={item.id}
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
                        <View style={{ flex: 1, gap: 2 }}>
                          <TextBlock text={item.label} tone={active ? 'primary' : 'ink'} />
                          {item.subtitle && <TextBlock variant="caption" text={item.subtitle} />}
                        </View>
                        {active && <Icon name="check" color={colors.primary} size={20} />}
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </View>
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
    gap: 10,
    minHeight: sizes.target,
    paddingHorizontal: 14,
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
    marginTop: 10,
    marginBottom: 4,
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
    gap: 8,
    marginHorizontal: space.padding,
    marginTop: 12,
    paddingLeft: 12,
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
    gap: 10,
    minHeight: sizes.target,
    paddingHorizontal: 14,
    paddingVertical: 10,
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
