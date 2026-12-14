import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, sizes, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

type Item = { id: string; label: string; disabled?: boolean; exclusive?: boolean };
export type ChoiceGroupProps = {
  label: string;
  items: readonly Item[];
  disabled?: boolean;
  error?: string;
} & (
    | { mode: 'single'; value: string | null; onChange: (value: string) => void }
    | { mode: 'multiple'; value: readonly string[]; onChange: (value: string[]) => void }
  );

export function ChoiceGroup(props: ChoiceGroupProps) {
  function select(item: Item) {
    if (props.mode === 'single') return props.onChange(item.id);
    const { value, onChange, items } = props;
    if (value.includes(item.id)) return onChange(value.filter(id => id !== item.id));
    const others = value.filter(id => !items.some(candidate => candidate.id === id && candidate.exclusive));
    onChange(item.exclusive ? [item.id] : [...others, item.id]);
  }
  return <View style={{ gap: space.gap }}>
    <TextBlock variant="action" text={props.label} />
    {props.items.map(item => {
      const checked = props.mode === 'single' ? props.value === item.id : props.value.includes(item.id);
      const disabled = props.disabled || item.disabled;
      return <Pressable key={item.id} accessibilityRole={props.mode === 'single' ? 'radio' : 'checkbox'}
        accessibilityLabel={item.label} accessibilityState={{ checked, disabled }}
        disabled={disabled} onPress={() => select(item)}
        style={({ pressed }) => [styles.row, (checked || pressed) && styles.selected, disabled && styles.disabled]}>
        <TextBlock text={(checked ? '✓ ' : '') + item.label} />
      </Pressable>;
    })}
    {props.error && <TextBlock role="alert" tone="danger" text={props.error} />}
  </View>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: sizes.target, justifyContent: 'center', paddingHorizontal: space.padding,
    paddingVertical: space.gap, borderRadius: radius.control, borderWidth: sizes.focus, borderColor: colors.primary
  },
  selected: { backgroundColor: colors.selected },
  disabled: { backgroundColor: colors.disabledSurface, borderColor: colors.disabled },
});
