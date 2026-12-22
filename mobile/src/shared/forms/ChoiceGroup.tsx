import { StyleSheet, View } from 'react-native';

import { colors, radius, sizes, space } from '@/design/tokens';
import { CheckMorphIcon } from '@/shared/motion/MorphingIcons';
import { PressableScale } from '@/shared/motion/PressableScale';
import { TextBlock } from '@/shared/ui/TextBlock';
import { FieldLabel } from './FieldLabel';

type Item = { id: string; label: string; disabled?: boolean; exclusive?: boolean };
export type ChoiceGroupProps = {
  label: string;
  required?: boolean;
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
      <FieldLabel variant="action" text={props.label} required={props.required} />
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
            <PressableScale
              key={item.id}
              scaleTo={0.98}
              containerStyle={[
                layout === 'row' && styles.rowFlex,
                layout === 'grid' && styles.rowGrid,
              ]}
              accessibilityRole={isSingle ? 'radio' : 'checkbox'}
              accessibilityLabel={item.label}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => select(item)}
              style={({ pressed }) => [
                styles.row,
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
                {isSingle ? (
                  checked && <View style={styles.radioDot} />
                ) : (
                  <CheckMorphIcon checked={checked} color={colors.onStrong} size={14} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <TextBlock text={item.label} tone={checked ? 'primary' : 'ink'} />
              </View>
            </PressableScale>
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
    gap: space.gap,
    minHeight: sizes.target,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.disabled,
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
