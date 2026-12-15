import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

type Item = { id: string; label: string; disabled?: boolean; exclusive?: boolean };
export type ChoiceGroupProps = {
  label: string;
  items: readonly Item[];
  disabled?: boolean;
  error?: string;
  layout?: 'list' | 'row' | 'grid';
} & (
    | { mode: 'single'; value: string | null; onChange: (value: string) => void }
    | { mode: 'multiple'; value: readonly string[]; onChange: (value: string[]) => void }
  );

export function ChoiceGroup(props: ChoiceGroupProps) {
  const layout = props.layout ?? 'list';

  function select(item: Item) {
    if (props.mode === 'single') return props.onChange(item.id);
    const { value, onChange, items } = props;
    if (value.includes(item.id)) return onChange(value.filter(id => id !== item.id));
    const others = value.filter(id => !items.some(candidate => candidate.id === id && candidate.exclusive));
    onChange(item.exclusive ? [item.id] : [...others, item.id]);
  }

  return (
    <View style={styles.group}>
      <TextBlock variant="action" text={props.label} />
      <View
        style={[
          styles.options,
          layout === 'row' && styles.optionsRow,
          layout === 'grid' && styles.optionsGrid,
        ]}
      >
        {props.items.map(item => {
          const checked = props.mode === 'single' ? props.value === item.id : props.value.includes(item.id);
          const disabled = props.disabled || item.disabled;
          const isSingle = props.mode === 'single';
          return (
            <Pressable
              key={item.id}
              accessibilityRole={isSingle ? 'radio' : 'checkbox'}
              accessibilityLabel={item.label}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => select(item)}
              style={({ pressed }) => [
                styles.row,
                layout === 'row' && styles.rowFlex,
                layout === 'grid' && styles.rowGrid,
                (checked || pressed) && styles.selected,
                disabled && styles.disabled,
              ]}
            >
              <View
                style={[
                  styles.indicator,
                  isSingle ? styles.radio : styles.checkbox,
                  checked && styles.indicatorChecked,
                  disabled && styles.indicatorDisabled,
                ]}
              >
                {checked &&
                  (isSingle ? (
                    <View style={styles.radioDot} />
                  ) : (
                    <Icon name="check" color={colors.onStrong} size={14} />
                  ))}
              </View>
              <View style={{ flex: 1 }}>
                <TextBlock text={item.label} tone={checked ? 'primary' : 'ink'} />
              </View>
            </Pressable>
          );
        })}
      </View>
      {props.error && <TextBlock role="alert" tone="danger" text={props.error} />}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.gap },
  options: { gap: space.gap },
  optionsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  optionsGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: sizes.target,
    paddingHorizontal: 14,
    paddingVertical: space.gap,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  rowFlex: { flex: 1, minWidth: 120 },
  rowGrid: { width: '48%', flexGrow: 1 },
  selected: { backgroundColor: colors.selected, borderColor: colors.primary },
  disabled: { backgroundColor: colors.disabledSurface, borderColor: colors.disabled },
  indicator: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  radio: { borderRadius: radius.pill },
  checkbox: { borderRadius: 6 },
  indicatorChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  indicatorDisabled: {
    borderColor: colors.disabled,
    backgroundColor: colors.disabledSurface,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.onStrong,
  },
});
