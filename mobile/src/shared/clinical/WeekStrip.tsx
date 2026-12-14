import { StyleSheet, View } from 'react-native';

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

  return (
    <View style={styles.container}>
      {(startDate || endDate || cycleStatus) && (
        <View style={styles.meta}>
          <TextBlock
            variant="caption"
            tone="primary"
            text={`Chu kỳ: ${formatDateVn(startDate)} – ${formatDateVn(endDate)}`}
          />
          <TextBlock
            variant="caption"
            text={`Trạng thái: ${statusLabel(cycleStatus)} · Số ngày hợp lệ: ${eligibleDayCount ?? 0}/7`}
          />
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
              <TextBlock variant="caption" tone="primary" text={`Ngày ${day}`} />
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
    gap: space.gap,
  },
  meta: {
    gap: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  cell: {
    minWidth: 92,
    flexGrow: 1,
    padding: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 2,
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
