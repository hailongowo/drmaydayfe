import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/design/tokens';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import { type DoctorScope, useDoctor } from './useDoctor';

export function DoctorSection(props: DoctorScope) {
  const { profile, error, blocked, empty, refresh } = useDoctor(props);

  return (
    <View style={styles.section}>
      <TextBlock role="header" variant="action" tone="primary" text="Đơn vị công tác" />
      {error ? (
        <StatusPanel state="error" message={error} retry={blocked ? undefined : refresh} />
      ) : empty ? (
        <StatusPanel state="empty" message="Chưa có thông tin đơn vị công tác." />
      ) : profile ? (
        <View style={styles.row}>
          <TextBlock variant="caption" tone="primary" text="Mã chi nhánh" />
          <TextBlock variant="action" text={profile.branchId !== null ? `Chi nhánh #${profile.branchId}` : 'Chưa có thông tin'} />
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
    marginTop: space.group,
    paddingTop: space.padding,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  row: {
    gap: 4,
  },
});
