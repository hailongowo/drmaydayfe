import { StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

type Props = {
  visitNumber: number;
  examDate: string;
  recordType: string;
  recordId: number;
  followUpDate: string | null;
  doctorName?: string | null;
  onPress: () => void;
};

export function VisitRow({
  visitNumber,
  examDate,
  recordType,
  recordId,
  followUpDate,
  doctorName,
  onPress,
}: Props) {
  return (
    <PressableScale
      scaleTo={0.985}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.main}>
        <View style={styles.top}>
          <View style={styles.titleRow}>
            <Icon name="stethoscope" color={colors.primary} size={18} />
            <TextBlock variant="action" tabular text={`Lần khám #${visitNumber} · ${formatDateVn(examDate)}`} />
          </View>
          <View style={styles.badge}>
            <TextBlock variant="caption" tone="primary" text={recordType} />
          </View>
        </View>
        <TextBlock variant="caption" tabular text={`Hồ sơ #${recordId}${doctorName ? ` · BS: ${doctorName}` : ''}`} />
        <View style={styles.metaRow}>
          <Icon name="calendar" color={colors.primary} size={15} />
          <TextBlock
            variant="caption"
            tabular
            text={`Tái khám: ${followUpDate ? formatDateVn(followUpDate) : 'Chưa có lịch hẹn'}`}
          />
        </View>
      </View>
      <Icon name="chevron-right" color={colors.primary} size={20} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  main: {
    flex: 1,
    gap: space.gap,
  },
  pressed: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.gap,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
});
