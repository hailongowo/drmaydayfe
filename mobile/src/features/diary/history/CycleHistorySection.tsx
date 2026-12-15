import { useCallback, useEffect, useReducer, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import {
  decodeCycleDetail,
  decodeCycleList,
  type Uas7CycleDetail,
  type Uas7CycleSummary,
} from '@/features/diary/diary';
import { WeekStrip } from '@/shared/clinical/WeekStrip';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

type Props = {
  client: ReturnType<typeof createClient>;
  patientId: number;
  title?: string;
};

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem lịch sử chu kỳ này.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return 'Không tải được lịch sử chu kỳ UAS7.';
}

export function CycleHistorySection({ client, patientId, title = 'Lịch sử chu kỳ UAS7' }: Props) {
  const [cycles, setCycles] = useState<Uas7CycleSummary[] | undefined>(undefined);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, { loading?: boolean; data?: Uas7CycleDetail; error?: string }>>({});
  const [tick, reload] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    let live = true;
    let release: (() => void) | undefined;

    async function load() {
      try {
        const q = client.get('A88', { path: { patient_id: String(patientId) } }, decodeCycleList(patientId));
        release = q.release;
        const list = await q.promise;
        if (live) {
          setCycles(list);
          setError('');
        }
      } catch (err) {
        if (live) {
          client.invalidate('A88');
          setError(readError(err));
        }
      }
    }

    void load();
    return () => {
      live = false;
      release?.();
    };
  }, [client, patientId, tick]);

  const toggleCycle = useCallback(
    (cycleId: string) => {
      if (expandedId === cycleId) {
        setExpandedId(null);
        return;
      }
      setExpandedId(cycleId);
      if (details[cycleId]?.data || details[cycleId]?.loading) return;

      setDetails(cur => ({ ...cur, [cycleId]: { loading: true } }));
      const q = client.get('A86', { path: { id: cycleId } }, decodeCycleDetail(patientId));
      void q.promise
        .then(data => {
          setDetails(cur => ({ ...cur, [cycleId]: { data } }));
        })
        .catch(err => {
          setDetails(cur => ({ ...cur, [cycleId]: { error: readError(err) } }));
        })
        .finally(() => {
          q.release();
        });
    },
    [client, details, expandedId, patientId],
  );

  const retryList = useCallback(() => {
    client.invalidate('A88');
    setCycles(undefined);
    setError('');
    reload();
  }, [client]);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Icon name="clock" color={colors.primary} size={20} />
        <TextBlock role="header" variant="action" tone="primary" text={title} />
      </View>
      {error ? (
        <StatusPanel state="error" message={error} retry={retryList} />
      ) : cycles === undefined ? (
        <StatusPanel state="loading" message="Đang tải lịch sử chu kỳ…" />
      ) : cycles.length === 0 ? (
        <StatusPanel state="empty" message="Chưa có chu kỳ UAS7 nào được ghi nhận." />
      ) : (
        <View style={styles.list}>
          {cycles.map(item => {
            const open = expandedId === item.cycleId;
            const detail = details[item.cycleId];
            return (
              <View key={item.cycleId} style={styles.card}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDateVn(item.startDate)} đến ${formatDateVn(item.endDate)}`}
                  accessibilityState={{ expanded: open }}
                  onPress={() => toggleCycle(item.cycleId)}
                  style={({ pressed }) => [styles.cardHeader, pressed && styles.cardPressed]}
                >
                  <Icon name="calendar" color={colors.primary} size={20} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <TextBlock
                      variant="action"
                      text={`${formatDateVn(item.startDate)} – ${formatDateVn(item.endDate)}`}
                    />
                    <TextBlock
                      variant="caption"
                      text={`Mã chu kỳ #${item.cycleId} · Hợp lệ: ${item.eligibleDayCount}/7 ngày`}
                    />
                  </View>
                  <Icon name={open ? 'chevron-up' : 'chevron-down'} color={colors.primary} size={20} />
                </Pressable>
                {open && (
                  <View style={styles.cardBody}>
                    {detail?.loading ? (
                      <StatusPanel state="loading" message="Đang tải chi tiết chu kỳ…" />
                    ) : detail?.error ? (
                      <StatusPanel
                        state="error"
                        message={detail.error}
                        retry={() => {
                          setDetails(cur => ({ ...cur, [item.cycleId]: {} }));
                          toggleCycle(item.cycleId);
                        }}
                      />
                    ) : detail?.data ? (
                      <WeekStrip
                        startDate={detail.data.startDate}
                        endDate={detail.data.endDate}
                        cycleStatus={detail.data.cycleStatus}
                        eligibleDayCount={detail.data.eligibleDayCount}
                        days={detail.data.logs.map(log => ({
                          dayNumber: log.cycleDayNumber,
                          scoreDate: log.scoreDate,
                          hssScore: log.hssScore,
                          issScore: log.issScore,
                          totalScore: log.totalScore,
                          dailyStatus: log.dailyStatus,
                        }))}
                      />
                    ) : null}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
    marginTop: space.gap,
    paddingTop: space.padding,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  list: {
    gap: space.gap,
  },
  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  cardHeader: {
    padding: space.padding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardPressed: {
    backgroundColor: colors.selected,
  },
  cardBody: {
    padding: space.padding,
    paddingTop: 0,
  },
});
