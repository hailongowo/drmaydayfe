import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/design/tokens';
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
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <TextBlock variant="action" text={`Lần khám #${visitNumber} · ${formatDateVn(examDate)}`} />
        <TextBlock variant="caption" tone="primary" text={recordType} />
      </View>
      <TextBlock variant="caption" text={`Hồ sơ #${recordId}${doctorName ? ` · BS: ${doctorName}` : ''}`} />
      <TextBlock
        variant="caption"
        text={`Hẹn tái khám: ${followUpDate ? formatDateVn(followUpDate) : 'Chưa có lịch hẹn'}`}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 4,
  },
  pressed: {
    backgroundColor: colors.selected,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.gap,
  },
});
