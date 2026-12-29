import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { calendarDay } from '@/shared/forms/values';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import { type Aas7Log, decodeAas7List, sumRecent7DaysAas } from './aas7';

type Props = {
  client: ReturnType<typeof createClient>;
  patientId: number;
  readOnly?: boolean;
  title?: string;
  onCreateNew?: (initialDate?: string) => void;
  onEditLog?: (log: Aas7Log) => void;
  refreshSignal?: number;
};

function readError(err: unknown) {
  if (err instanceof RequestError) {
    if (err.status === 403) return 'Bạn không có quyền xem nhật ký phù mạch này.';
    if (err.kind === 'network' || err.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return 'Không tải được nhật ký sưng phù.';
}

export function Aas7Section({
  client,
  patientId,
  readOnly = false,
  title = 'Nhật ký sưng phù (7 ngày)',
  onCreateNew,
  onEditLog,
  refreshSignal = 0,
}: Props) {
  const [logs, setLogs] = useState<Aas7Log[] | undefined>(undefined);
  const [error, setError] = useState('');
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const requestKey = `${patientId}:${tick}:${refreshSignal}`;
  const [settledKey, setSettledKey] = useState<string | null>(() =>
    client.hasCached('A136', { path: { patient_id: String(patientId) } }) ? requestKey : null,
  );
  const loading = settledKey !== requestKey;
  const prevRefreshSignalRef = useRef(refreshSignal);
  const { guardOffline } = useOfflineGuard();

  useEffect(() => {
    let live = true;
    const isSignalRefresh = refreshSignal !== prevRefreshSignalRef.current;
    if (isSignalRefresh) {
      prevRefreshSignalRef.current = refreshSignal;
      client.invalidate('A136');
    }
    const q = client.get(
      'A136',
      { path: { patient_id: String(patientId) } },
      decodeAas7List(patientId),
    );
    const task = q.cached ? q.promise : withMinDelay(q.promise);
    void task
      .then(list => {
        if (!live) return;
        setLogs(list);
        setError('');
        setSettledKey(requestKey);
      })
      .catch(err => {
        if (!live) return;
        setError(readError(err));
        setSettledKey(requestKey);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, patientId, tick, refreshSignal, requestKey]);

  const refresh = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại nhật ký sưng phù.')) return;
    client.invalidate('A136');
    setLogs(undefined);
    setError('');
    reload();
  }, [client, guardOffline]);

  const today = calendarDay(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = calendarDay(yesterdayDate);

  const todayLog = logs?.find(l => l.trackingDate === today);
  const yesterdayLog = logs?.find(l => l.trackingDate === yesterday);
  const summary = logs ? sumRecent7DaysAas(logs, today) : undefined;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Icon name="journal" color={colors.primary} size={20} />
          <TextBlock role="header" variant="action" tone="primary" text={title} />
        </View>
      </View>

      {loading ? (
        <StatusPanel state="loading" skeleton="list" message="Đang tải nhật ký phù mạch…" />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={refresh} />
      ) : logs === undefined ? (
        <StatusPanel state="loading" skeleton="list" message="Đang tải nhật ký phù mạch…" />
      ) : (
        <>
          {summary && (
            <View style={styles.summaryCard}>
              <TextBlock
                variant="action"
                text={`7 ngày gần nhất: ${summary.total} điểm (${summary.daysLogged}/7 ngày đã ghi)`}
              />
              {!readOnly && (
                <View style={styles.actions}>
                  {todayLog ? (
                    <ActionButton
                      variant="secondary"
                      icon="edit"
                      label="Sửa ghi nhận hôm nay"
                      onPress={() => {
                        if (guardOffline('Cần có kết nối mạng để sửa ghi nhận sưng phù.')) return;
                        onEditLog?.(todayLog);
                      }}
                    />
                  ) : (
                    <ActionButton
                      icon="plus"
                      label="Ghi nhận sưng phù hôm nay"
                      onPress={() => {
                        if (guardOffline('Cần có kết nối mạng để ghi nhận sưng phù.')) return;
                        onCreateNew?.(today);
                      }}
                    />
                  )}
                  {!yesterdayLog && (
                    <ActionButton
                      variant="secondary"
                      icon="calendar"
                      label="Điền bù ngày hôm qua"
                      onPress={() => {
                        if (guardOffline('Cần có kết nối mạng để điền bù ghi nhận sưng phù.')) return;
                        onCreateNew?.(yesterday);
                      }}
                    />
                  )}
                </View>
              )}
            </View>
          )}

          {logs.length === 0 ? (
            <StatusPanel
              state="empty"
              message="Chưa có bản ghi phù mạch nào."
            />
          ) : (
            <View style={styles.list}>
              {logs.slice(0, 7).map(item => (
                <View key={item.aasId} style={styles.row}>
                  <View style={styles.rowTop}>
                    <View style={{ flex: 1 }}>
                      <TextBlock variant="action" text={formatDateVn(item.trackingDate)} />
                      <TextBlock
                        variant="caption"
                        tone="inkMuted"
                        text={
                          item.hasSwellingEpisode
                            ? `Có sưng phù${item.onsetTime ? ` (${item.onsetTime})` : ''}`
                            : 'Không có đợt sưng phù'
                        }
                      />
                    </View>
                    <View style={styles.scorePill}>
                      <TextBlock variant="action" tone="primary" text={`${item.dailyAasScore}/12`} />
                    </View>
                    {!readOnly && onEditLog && (
                      <IconButton
                        icon="edit"
                        label={`Sửa ghi nhận ngày ${formatDateVn(item.trackingDate)}`}
                        variant="tinted"
                        onPress={() => {
                          if (guardOffline('Cần có kết nối mạng để sửa ghi nhận sưng phù.')) return;
                          onEditLog(item);
                        }}
                      />
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flex: 1,
  },
  summaryCard: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
  },
  actions: {
    gap: space.gap,
  },
  list: {
    gap: space.gap,
  },
  row: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  scorePill: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
});
