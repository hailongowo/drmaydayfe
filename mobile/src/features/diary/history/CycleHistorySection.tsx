import { useCallback, useEffect, useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, space } from '@/design/tokens';
import {
  decodeCycleDetail,
  decodeCycleList,
  type Uas7CycleDetail,
  type Uas7CycleSummary,
} from '@/features/diary/diary';
import { WeekStrip } from '@/shared/clinical/WeekStrip';
import { ExpandableCard } from '@/shared/motion/ExpandableCard';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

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
  return 'Không tải được lịch sử theo dõi.';
}

export function CycleHistorySection({ client, patientId, title = 'Lịch sử theo dõi 7 ngày' }: Props) {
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
        const list = await (tick > 0 ? withMinDelay(q.promise) : q.promise);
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
        <StatusPanel state="loading" skeleton="list" message="Đang tải lịch sử chu kỳ…" />
      ) : cycles.length === 0 ? (
        <StatusPanel state="empty" message="Chưa có chu kỳ theo dõi nào được ghi nhận." />
      ) : (
        <View style={styles.list}>
          {cycles.map(item => {
            const open = expandedId === item.cycleId;
            const detail = details[item.cycleId];
            return (
              <ExpandableCard
                key={item.cycleId}
                expanded={open}
                onToggle={() => toggleCycle(item.cycleId)}
                accessibilityLabel={`${formatDateVn(item.startDate)} đến ${formatDateVn(item.endDate)}`}
                header={
                  <>
                    <Icon name="calendar" color={colors.primary} size={20} />
                    <View style={{ flex: 1, gap: space.gap }}>
                      <TextBlock
                        variant="action"
                        text={`${formatDateVn(item.startDate)} – ${formatDateVn(item.endDate)}`}
                      />
                      <TextBlock
                        variant="caption"
                        text={`Mã chu kỳ #${item.cycleId} · Hợp lệ: ${item.eligibleDayCount}/7 ngày`}
                      />
                    </View>
                  </>
                }
              >
                {detail?.loading ? (
                  <StatusPanel state="loading" skeleton="inline" message="Đang tải chi tiết chu kỳ…" />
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
              </ExpandableCard>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.padding,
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
});
