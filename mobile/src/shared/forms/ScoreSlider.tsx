import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

export type ScoreOption = {
  id: string;
  label: string;
};

type Props = {
  label: string;
  options: readonly ScoreOption[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function ScoreSlider({ label, options, value, disabled = false, onChange }: Props) {
  const activeIdx = options.findIndex(o => o.id === value);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <TextBlock variant="action" text={label} />
        <View style={[styles.pill, activeIdx >= 0 && styles.pillActive]}>
          <TextBlock
            variant="caption"
            tone={activeIdx >= 0 ? 'onStrong' : 'primary'}
            text={activeIdx >= 0 ? `${value}/3` : 'Chưa chọn'}
          />
        </View>
      </View>

      {/* Interactive segmented slider track */}
      <View style={styles.trackRow}>
        {options.map((opt, idx) => {
          const filled = activeIdx >= 0 && idx <= activeIdx;
          const exact = opt.id === value;
          return (
            <Pressable
              key={`seg-${opt.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${label} mức ${opt.id}`}
              accessibilityState={{ selected: exact, disabled }}
              disabled={disabled}
              onPress={() => onChange(opt.id)}
              style={({ pressed }) => [
                styles.segment,
                filled && styles.segmentFilled,
                exact && styles.segmentExact,
                pressed && styles.segmentPressed,
                disabled && styles.segmentDisabled,
              ]}
            >
              <TextBlock
                variant="action"
                tone={exact ? 'onStrong' : filled ? 'primary' : 'ink'}
                text={opt.id}
              />
            </Pressable>
          );
        })}
      </View>

      {/* Clinical description options (exact labels preserved for clarity and accessibility) */}
      <View style={styles.list}>
        {options.map(opt => {
          const checked = opt.id === value;
          return (
            <Pressable
              key={opt.id}
              accessibilityRole="radio"
              accessibilityLabel={opt.label}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => onChange(opt.id)}
              style={({ pressed }) => [
                styles.row,
                (checked || pressed) && styles.rowSelected,
                disabled && styles.rowDisabled,
              ]}
            >
              <View style={[styles.radio, checked && styles.radioChecked]}>
                {checked && <Icon name="check" color={colors.onStrong} size={14} />}
              </View>
              <View style={{ flex: 1 }}>
                <TextBlock text={opt.label} tone={checked ? 'primary' : 'ink'} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  pillActive: {
    backgroundColor: colors.primary,
  },
  trackRow: {
    flexDirection: 'row',
    gap: space.gap,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentFilled: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  segmentExact: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  segmentPressed: { opacity: 0.85 },
  segmentDisabled: { backgroundColor: colors.disabledSurface, borderColor: colors.disabled },
  list: { gap: space.gap },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: sizes.target,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  rowSelected: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  rowDisabled: {
    backgroundColor: colors.disabledSurface,
    borderColor: colors.disabled,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  radioChecked: {
    backgroundColor: colors.primary,
  },
});
