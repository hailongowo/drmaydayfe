import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import {
  cycleStatusLabel,
  decodeCycleDetail,
  decodeCycleList,
  decodeScoreLogList,
  filterLast28DaysScores,
  type Uas7CycleDetail,
  type Uas7CycleSummary,
  type Uas7ScoreLog,
  uas7WeeklySummary,
} from '@/features/diary/diary';
import { WeekStrip } from '@/shared/clinical/WeekStrip';
import { calendarDay } from '@/shared/forms/values';
import { ExpandableCard } from '@/shared/motion/ExpandableCard';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn, formatNumberVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

type Props = {
  client: ReturnType<typeof createClient>;
  patientId: number;
  title?: string;
  refreshSignal?: number;
};

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem lịch sử chu kỳ này.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return 'Không tải được lịch sử theo dõi.';
}

export function CycleHistorySection({ client, patientId, title = 'Lịch sử theo dõi 7 ngày', refreshSignal = 0 }: Props) {
  const [cycles, setCycles] = useState<Uas7CycleSummary[] | undefined>(undefined);
  const [dailyScores, setDailyScores] = useState<Uas7ScoreLog[]>([]);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, { loading?: boolean; data?: Uas7CycleDetail; error?: string }>>({});
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const requestKey = `${patientId}:${tick}:${refreshSignal}`;
  const [settledKey, setSettledKey] = useState<string | null>(() =>
    client.hasCached('A88', { path: { patient_id: String(patientId) } }) ? requestKey : null,
  );
  const loading = settledKey !== requestKey;
  const prevRefreshSignalRef = useRef(refreshSignal);
  const liveRef = useRef(true);
  const { guardOffline } = useOfflineGuard();

  useEffect(() => {
    liveRef.current = true;
    return () => { liveRef.current = false; };
  }, []);

  useEffect(() => {
    let live = true;
    let releaseA88: (() => void) | undefined;
    let releaseA89: (() => void) | undefined;
    const isSignalRefresh = refreshSignal !== prevRefreshSignalRef.current;
    if (isSignalRefresh) {
      prevRefreshSignalRef.current = refreshSignal;
      client.invalidate('A88');
      client.invalidate('A89');
    }

    async function load() {
      try {
        const q88 = client.get('A88', { path: { patient_id: String(patientId) } }, decodeCycleList(patientId));
        // BE-11 workaround: call A89 with NO query params and filter last 28 days on client.
        const q89 = client.get('A89', { path: { patient_id: String(patientId) } }, decodeScoreLogList);
        releaseA88 = q88.release;
        releaseA89 = q89.release;

        const batch = Promise.allSettled([q88.promise, q89.promise]);
        const [cyclesRes, scoresRes] = await (q88.cached && q89.cached ? batch : withMinDelay(batch));
        if (!live) return;
        if (isSignalRefresh) {
          setDetails({});
        }
        if (cyclesRes.status === 'fulfilled') {
          setCycles(cyclesRes.value);
          setError('');
        } else {
          setError(readError(cyclesRes.reason));
        }
        if (scoresRes.status === 'fulfilled') {
          setDailyScores(filterLast28DaysScores(scoresRes.value, calendarDay(new Date())));
        }
        setSettledKey(requestKey);
      } catch (err) {
        if (live) {
          setError(readError(err));
          setSettledKey(requestKey);
        }
      }
    }

    void load();
    return () => {
      live = false;
      releaseA88?.();
      releaseA89?.();
    };
  }, [client, patientId, tick, refreshSignal, requestKey]);

  const loadCycleDetail = useCallback(
    (cycleId: string) => {
      const cached = client.hasCached('A86', { path: { id: cycleId } });
      if (!cached && guardOffline('Cần có kết nối mạng để tải chi tiết chu kỳ.')) return;
      if (!cached) {
        setDetails(cur => ({ ...cur, [cycleId]: { loading: true } }));
      }
      const q = client.get('A86', { path: { id: cycleId } }, decodeCycleDetail(patientId));
      const task = q.cached ? q.promise : withMinDelay(q.promise);
      void task
        .then(data => {
          if (!liveRef.current) return;
          setDetails(cur => ({ ...cur, [cycleId]: { data } }));
        })
        .catch(err => {
          if (!liveRef.current) return;
          setDetails(cur => ({ ...cur, [cycleId]: { error: readError(err) } }));
        })
        .finally(() => {
          q.release();
        });
    },
    [client, guardOffline, patientId],
  );

  const toggleCycle = useCallback(
    (cycleId: string) => {
      if (expandedId === cycleId) {
        setExpandedId(null);
        return;
      }
      const cached = client.hasCached('A86', { path: { id: cycleId } });
      if (!details[cycleId]?.data && !details[cycleId]?.loading && !cached) {
        if (guardOffline('Cần có kết nối mạng để tải chi tiết chu kỳ.')) return;
      }
      setExpandedId(cycleId);
      if (details[cycleId]?.data || details[cycleId]?.loading) return;
      loadCycleDetail(cycleId);
    },
    [client, details, expandedId, guardOffline, loadCycleDetail],
  );

  const retryList = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại lịch sử chu kỳ.')) return;
    client.invalidate('A88');
    client.invalidate('A89');
    setCycles(undefined);
    setDetails({});
    setError('');
    reload();
  }, [client, guardOffline]);

  const avg28 = dailyScores.length > 0
    ? formatNumberVn(dailyScores.reduce((sum, s) => sum + s.totalScore, 0) / dailyScores.length, 1)
    : null;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Icon name="clock" color={colors.primary} size={20} />
        <TextBlock role="header" variant="action" tone="primary" text={title} />
      </View>
      {loading ? (
        <StatusPanel state="loading" skeleton="list" message="Đang tải lịch sử chu kỳ…" />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={retryList} />
      ) : cycles === undefined ? (
        <StatusPanel state="loading" skeleton="list" message="Đang tải lịch sử chu kỳ…" />
      ) : cycles.length === 0 && dailyScores.length === 0 ? (
        <StatusPanel state="empty" message="Chưa có chu kỳ theo dõi nào được ghi nhận." />
      ) : (
        <View style={styles.list}>
          {dailyScores.length > 0 && (
            <View style={styles.chartCard}>
              <View style={styles.summaryTopRow}>
                <View style={{ flex: 1 }}>
                  <TextBlock variant="caption" tone="primary" text={`Điểm hằng ngày 28 ngày gần nhất (${dailyScores.length} ngày)`} />
                </View>
                {avg28 !== null && (
                  <View style={styles.avgPill}>
                    <TextBlock variant="caption" tone="primary" tabular text={`TB: ${avg28}/6`} style={styles.avgPillText} />
                  </View>
                )}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.barRow}>
                {dailyScores.map(score => {
                  const barHeight = Math.max(8, Math.round((score.totalScore / 6) * 72));
                  const barColor =
                    score.totalScore >= 5
                      ? colors.danger
                      : score.totalScore >= 3
                        ? colors.primary
                        : colors.online;
                  return (
                    <View key={score.uas7Id} style={styles.barItem}>
                      <TextBlock variant="caption" text={String(score.totalScore)} />
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { height: barHeight, backgroundColor: barColor }]} />
                      </View>
                      <TextBlock variant="caption" text={formatDateVn(score.scoreDate).slice(0, 5)} />
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}
          {cycles.some(c => typeof c.uas7Total === 'number') && (() => {
            const pts = cycles
              .filter(c => typeof c.uas7Total === 'number')
              .slice(0, 6)
              .reverse();
            if (pts.length === 0) return null;
            const w = 280;
            const h = 110;
            const padX = 28;
            const padY = 16;
            const maxVal = 42;
            const coords = pts.map((c, idx) => {
              const x = pts.length === 1 ? w / 2 : padX + (idx / (pts.length - 1)) * (w - padX * 2);
              const val = Math.min(maxVal, Math.max(0, c.uas7Total ?? 0));
              const y = h - padY - (val / maxVal) * (h - padY * 2);
              return { x, y, val, label: formatDateVn(c.startDate).slice(0, 5) };
            });
            return (
              <View style={styles.chartCard}>
                <TextBlock variant="caption" tone="primary" text="Xu hướng điểm UAS7 qua các tuần (0–42)" />
                <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
                  {[0, 16, 28, 42].map(v => {
                    const y = h - padY - (v / maxVal) * (h - padY * 2);
                    return (
                      <Line
                        key={v}
                        x1={padX}
                        y1={y}
                        x2={w - padX}
                        y2={y}
                        stroke={colors.divider}
                        strokeWidth={1}
                        strokeDasharray="3,3"
                      />
                    );
                  })}
                  {coords.length >= 2 && (
                    <Polyline
                      points={coords.map(p => `${p.x},${p.y}`).join(' ')}
                      fill="none"
                      stroke={colors.primary}
                      strokeWidth={2.5}
                    />
                  )}
                  {coords.map((p, i) => (
                    <Circle key={`c-${i}`} cx={p.x} cy={p.y} r={4} fill={colors.primary} />
                  ))}
                  {coords.map((p, i) => (
                    <SvgText key={`v-${i}`} x={p.x} y={Math.max(12, p.y - 8)} fontSize={10} fill={colors.ink} textAnchor="middle">
                      {String(p.val)}
                    </SvgText>
                  ))}
                  {coords.map((p, i) => (
                    <SvgText key={`l-${i}`} x={p.x} y={h - 2} fontSize={9} fill={colors.ink} textAnchor="middle">
                      {p.label}
                    </SvgText>
                  ))}
                </Svg>
              </View>
            );
          })()}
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
                        text={`${cycleStatusLabel(item.cycleStatus)} · Hợp lệ: ${item.eligibleDayCount}/7 ngày`}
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
                    retry={() => loadCycleDetail(item.cycleId)}
                  />
                ) : detail?.data ? (
                  (() => {
                    const summary = uas7WeeklySummary(detail.data);
                    return (
                      <WeekStrip
                        startDate={detail.data.startDate}
                        endDate={detail.data.endDate}
                        cycleStatus={detail.data.cycleStatus}
                        eligibleDayCount={detail.data.eligibleDayCount}
                        weeklyTotal={summary.total}
                        severityLabel={summary.severity.label}
                        severityTone={summary.severity.tone}
                        days={detail.data.logs.map(log => ({
                          dayNumber: log.cycleDayNumber,
                          scoreDate: log.scoreDate,
                          hssScore: log.hssScore,
                          issScore: log.issScore,
                          totalScore: log.totalScore,
                          dailyStatus: log.dailyStatus,
                        }))}
                      />
                    );
                  })()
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
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  list: {
    gap: space.gap,
  },
  chartCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  avgPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    flexShrink: 0,
  },
  avgPillText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.gap,
    paddingTop: space.gap,
  },
  barItem: {
    alignItems: 'center',
    gap: 4,
    minWidth: 36,
  },
  barTrack: {
    height: 76,
    width: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: radius.pill,
  },
});
