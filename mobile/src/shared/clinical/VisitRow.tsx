import { StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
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

function recordTypeShortLabel(recordType: string): string {
  if (recordType === 'MAN') return 'Mạn';
  if (recordType === 'CAP') return 'Cấp';
  return recordType;
}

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
            <View style={{ flex: 1 }}>
              <TextBlock variant="action" tabular text={`Lần khám #${visitNumber} · ${formatDateVn(examDate)}`} />
            </View>
          </View>
          <View style={styles.badge}>
            <TextBlock variant="caption" tone="primary" text={recordTypeShortLabel(recordType)} style={styles.badgeText} />
          </View>
        </View>
        <TextBlock variant="caption" tone="inkMuted" tabular text={`Hồ sơ #${recordId}${doctorName ? ` · BS: ${doctorName}` : ''}`} />
        <View style={styles.metaRow}>
          <Icon name="calendar" color={colors.primary} size={15} />
          <TextBlock
            variant="caption"
            tone="inkMuted"
            tabular
            text={`Tái khám: ${followUpDate ? formatDateVn(followUpDate) : 'Chưa có lịch hẹn'}`}
          />
        </View>
      </View>
      <Icon name="chevron-right" color={colors.inkMuted} size={18} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 12,
    ...shadows.card,
  },
  main: {
    flex: 1,
    gap: 6,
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
    flex: 1,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    flexShrink: 0,
  },
  badgeText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
