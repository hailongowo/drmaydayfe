import { StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import { type DoctorScope, useDoctor } from './useDoctor';

export function DoctorSection(props: DoctorScope) {
  const { profile, error, blocked, empty, refresh } = useDoctor(props);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Icon name="building" color={colors.primary} size={20} />
        <TextBlock role="header" variant="action" tone="primary" text="Đơn vị công tác" />
      </View>
      {error ? (
        <StatusPanel state="error" message={error} retry={blocked ? undefined : refresh} />
      ) : empty ? (
        <StatusPanel state="empty" message="Chưa có thông tin đơn vị công tác." />
      ) : profile ? (
        <View style={styles.tile}>
          <TextBlock variant="caption" tone="primary" text="Mã chi nhánh" />
          <TextBlock
            variant="action"
            text={profile.branchId !== null ? `Chi nhánh #${profile.branchId}` : 'Chưa có thông tin'}
          />
        </View>
      ) : (
        <StatusPanel state="loading" message="Đang tải thông tin đơn vị…" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  tile: {
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    gap: space.gap,
  },
});
