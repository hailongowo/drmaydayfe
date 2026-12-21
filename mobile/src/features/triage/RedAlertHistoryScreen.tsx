import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { IconButton } from '@/shared/ui/IconButton';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import { decodeRedAlertHistory, type RedAlertHistoryItem } from './redAlertHistory';

type Props = {
  client: ReturnType<typeof createClient>;
  patientId?: number;
  onBack: () => void;
};

export function RedAlertHistoryScreen({ client, patientId, onBack }: Props) {
  const [rows, setRows] = useState<RedAlertHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  useEffect(() => {
    let live = true;
    const query = patientId ? { patient_id: String(patientId) } : {};
    const q = client.get('A55', { query }, decodeRedAlertHistory);
    void (tick > 0 ? withMinDelay(q.promise) : q.promise)
      .then(list => {
        if (!live) return;
        setRows(list);
        setError('');
        setLoading(false);
      })
      .catch(err => {
        if (!live) return;
        client.invalidate('A55');
        setError(
          err instanceof RequestError && err.status === 403
            ? 'Bạn không có quyền xem lịch sử sàng lọc báo động đỏ này.'
            : err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
              ? 'Không thể kết nối. Hãy kiểm tra mạng.'
              : 'Không tải được lịch sử sàng lọc báo động đỏ.',
        );
        setLoading(false);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, patientId, tick]);

  return (
    <ScreenFrame
      title="Lịch sử báo động đỏ"
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={onBack}
      scroll={false}
      headerRight={
        <IconButton
          icon="refresh"
          label="Tải lại"
          variant="tinted"
          onPress={() => {
            client.invalidate('A55');
            setLoading(true);
            setError('');
            setTick(n => n + 1);
          }}
        />
      }
    >
      <View style={{ flex: 1 }}>
        <ResourceList
          rows={loading ? [] : rows}
          keyOf={item => String(item.screeningId)}
          emptyMessage="Chưa có phiên sàng lọc báo động đỏ nào được ghi nhận."
          loading={loading}
          error={error || undefined}
          retry={() => {
            client.invalidate('A55');
            setLoading(true);
            setError('');
            setTick(n => n + 1);
          }}
          renderRow={item => (
            <View style={[styles.card, item.hasAnaphylaxisRisk && styles.dangerCard]}>
              <View style={styles.header}>
                <Icon
                  name={item.hasAnaphylaxisRisk ? 'alert-circle' : 'check-circle'}
                  color={item.hasAnaphylaxisRisk ? colors.danger : colors.online}
                  size={20}
                />
                <TextBlock
                  variant="action"
                  tone={item.hasAnaphylaxisRisk ? 'danger' : 'primary'}
                  text={item.hasAnaphylaxisRisk ? 'Có dấu hiệu nguy cơ phản vệ' : 'Không có dấu hiệu nguy cơ'}
                />
              </View>
              <View style={styles.grid}>
                <SourceValue compact label="Mã phiên" value={item.screeningId} />
                <SourceValue compact label="Hướng xử trí" value={item.routingResult || undefined} />
                <SourceValue compact label="Đã bấm gọi cấp cứu" value={item.emergencyCallButtonPressed} />
                <SourceValue compact label="Xác nhận gọi" value={item.confirmedEmergencyCall} />
              </View>
              <TextBlock
                variant="caption"
                text={`Thời điểm: ${formatDateTimeVn(item.completedAt ?? item.startedAt)}`}
              />
            </View>
          )}
        />
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  dangerCard: {
    borderColor: colors.danger,
    backgroundColor: colors.offlineSurface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
});
