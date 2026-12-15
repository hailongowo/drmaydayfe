import { StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

export type WeekStripDay = {
  dayNumber: number;
  scoreDate?: string;
  hssScore?: number;
  issScore?: number;
  totalScore?: number;
  dailyStatus?: string;
  isToday?: boolean;
};

type Props = {
  days: readonly WeekStripDay[];
  startDate?: string;
  endDate?: string;
  cycleStatus?: string;
  eligibleDayCount?: number;
};

function statusLabel(status?: string): string {
  switch (status) {
    case 'DANG_THEO_DOI':
      return 'Đang theo dõi';
    case 'HOAN_THANH':
      return 'Hoàn thành';
    case 'HUY':
      return 'Đã hủy';
    default:
      return status ?? '—';
  }
}

export function WeekStrip({ days, startDate, endDate, cycleStatus, eligibleDayCount }: Props) {
  const byDay = new Map<number, WeekStripDay>();
  for (const item of days) {
    byDay.set(item.dayNumber, item);
  }
  const completed = Math.min(7, Math.max(0, eligibleDayCount ?? 0));
  const progressPct = `${Math.round((completed / 7) * 100)}%` as `${number}%`;

  return (
    <View style={styles.container}>
      {(startDate || endDate || cycleStatus) && (
        <View style={styles.metaCard}>
          <View style={styles.metaHeader}>
            <View style={styles.metaTitle}>
              <Icon name="calendar" color={colors.primary} size={18} />
              <TextBlock
                variant="caption"
                tone="primary"
                text={`${formatDateVn(startDate)} – ${formatDateVn(endDate)}`}
              />
            </View>
            <View style={styles.countBadge}>
              <TextBlock variant="caption" tone="primary" text={`${completed}/7 ngày`} />
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: progressPct }]} />
          </View>
          <TextBlock variant="caption" text={`Trạng thái: ${statusLabel(cycleStatus)}`} />
        </View>
      )}
      <View style={styles.grid}>
        {[1, 2, 3, 4, 5, 6, 7].map(day => {
          const entry = byDay.get(day);
          const hasData = entry !== undefined && entry.totalScore !== undefined;
          return (
            <View
              key={day}
              style={[
                styles.cell,
                hasData && styles.cellFilled,
                entry?.isToday && styles.cellToday,
              ]}
              accessible
              accessibilityLabel={
                hasData
                  ? `Ngày ${day}: HSS ${entry.hssScore}, ISS ${entry.issScore}, Tổng ${entry.totalScore}`
                  : `Ngày ${day}: Chưa ghi điểm`
              }
            >
              <View style={styles.cellTop}>
                <TextBlock variant="caption" tone="primary" text={`N${day}`} />
                {hasData && <Icon name="check-circle" color={colors.primary} size={14} />}
              </View>
              <TextBlock
                variant="action"
                tone={hasData ? 'ink' : 'primary'}
                text={hasData ? String(entry.totalScore) : '—'}
              />
              <TextBlock
                variant="caption"
                text={hasData ? `H:${entry.hssScore} · I:${entry.issScore}` : 'Thiếu'}
              />
              {entry?.scoreDate && (
                <TextBlock variant="caption" text={formatDateVn(entry.scoreDate).slice(0, 5)} />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  metaCard: {
    padding: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  metaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  metaTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  countBadge: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.divider,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  cell: {
    minWidth: 82,
    flexGrow: 1,
    padding: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 2,
  },
  cellTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cellFilled: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  cellToday: {
    borderWidth: 2,
    borderColor: colors.ink,
  },
});
