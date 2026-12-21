import { StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

type Props = {
  recordId: number;
  fullName: string;
  recordType: string;
  status: string;
};

export function recordTypeLabel(type: string): string {
  if (type === 'CAP') return 'Mày đay cấp (CAP)';
  if (type === 'MAN') return 'Mày đay mạn (MAN)';
  return type;
}

export function recordStatusLabel(status: string): string {
  switch (status) {
    case 'DANG_DIEU_TRI':
      return 'Đang điều trị';
    case 'HOAN_THANH':
      return 'Hoàn thành';
    case 'TAM_DUNG':
      return 'Tạm dừng';
    default:
      return status;
  }
}

export function RecordHeader({ recordId, fullName, recordType, status }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.nameRow}>
          <View style={styles.avatar}>
            <Icon name="person" color={colors.primary} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <TextBlock role="header" variant="action" text={fullName} />
          </View>
        </View>
        <View style={styles.badge}>
          <TextBlock variant="caption" tone="primary" text={recordType} />
        </View>
      </View>
      <TextBlock
        variant="caption"
        text={`Hồ sơ #${recordId} · ${recordTypeLabel(recordType)} · ${recordStatusLabel(status)}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.selected,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    gap: space.gap,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flex: 1,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
  },
});
