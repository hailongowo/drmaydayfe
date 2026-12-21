import { useRef, useState } from 'react';
import { type HostInstance, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { TextBlock } from '@/shared/ui/TextBlock';

export function ScreeningMode({ online }: { online: boolean }) {
  const [visible, setVisible] = useState(false);
  const trigger = useRef<HostInstance>(null);
  const label = online ? 'Online' : 'Offline';
  const close = () => setVisible(false);
  return <View style={styles.header}>
    <View style={styles.titleRow}>
      <Icon name="shield-check" color={colors.primary} size={26} />
      <TextBlock role="header" variant="question" tone="primary" text="Sàng lọc" />
    </View>
    <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint="Xem giải thích chế độ sàng lọc" onPress={() => setVisible(true)}
      style={styles.target}>
      {({ pressed }) => <View style={[styles.badge, {
        backgroundColor: online ? colors.onlineSurface : colors.offlineSurface,
        opacity: pressed ? 0.7 : 1,
      }]}>
        <View style={[styles.dot, { backgroundColor: online ? colors.online : colors.danger }]} />
        <TextBlock variant="action" tone={online ? 'online' : 'danger'} text={label} />
        <Icon name="info" color={online ? colors.online : colors.danger} size={16} />
      </View>}
    </Pressable>
    <ConfirmDialog visible={visible} trigger={trigger} summary={'Chế độ ' + label}
      detail={online
        ? 'Khi bạn hoàn tất sàng lọc, ứng dụng sẽ gửi bản ghi đến hệ thống của bệnh viện.'
        : 'Bạn chỉ có thể đánh giá sơ bộ tình trạng trên thiết bị này. Ứng dụng không gửi bản ghi đến bệnh viện ở chế độ Offline.'}
      confirmLabel="Đã hiểu" confirm={close} cancelLabel={null} cancel={close} />
  </View>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.gap },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  target: { minHeight: sizes.target, justifyContent: 'center' },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: space.gap, borderRadius: radius.pill,
    paddingHorizontal: space.padding, paddingVertical: space.gap,
  },
  dot: { width: 9, height: 9, borderRadius: radius.pill },
});
