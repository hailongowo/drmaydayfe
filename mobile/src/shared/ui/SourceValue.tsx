import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { formatNumberVn } from '@/shared/utils/dates';
import { TextBlock } from './TextBlock';

export type SourceValueProps = {
  label: string;
  value: string | number | boolean | null | undefined;
  source?: string;
  unit?: string;
  icon?: IconName;
  compact?: boolean;
};

export function SourceValue({ label, value, source, unit, icon, compact = false }: SourceValueProps) {
  const missing = value == null || (typeof value === 'string' && !value.trim());
  const display =
    typeof value === 'boolean'
      ? (value ? 'Có' : 'Không')
      : typeof value === 'number'
        ? formatNumberVn(value)
        : String(value);

  if (compact) {
    return (
      <View style={styles.tile}>
        <View style={styles.tileHeader}>
          {icon && <Icon name={icon} color={colors.primary} size={16} />}
          <View style={{ flex: 1 }}>
            <TextBlock variant="caption" tone="primary" text={label} />
          </View>
        </View>
        <TextBlock
          variant="action"
          tone={missing ? 'primary' : 'ink'}
          text={missing ? '—' : unit ? `${display} ${unit}` : display}
        />
        {source && <TextBlock variant="caption" text={'Nguồn: ' + source} />}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <View style={styles.labelRow}>
        {icon && <Icon name={icon} color={colors.primary} size={18} />}
        <TextBlock variant="caption" tone="primary" text={label} />
      </View>
      <TextBlock text={missing ? 'Chưa có kết quả' : unit ? display + ' ' + unit : display} />
      {source && <TextBlock variant="caption" text={'Nguồn: ' + source} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.gap },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  tile: {
    flex: 1,
    minWidth: '46%',
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
});
