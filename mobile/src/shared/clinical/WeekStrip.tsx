import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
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
  weeklyTotal?: number;
  severityLabel?: string;
  severityTone?: 'online' | 'primary' | 'danger';
  onPressDay?: (dayNumber: number, entry?: WeekStripDay) => void;
  isDaySelectable?: (dayNumber: number, entry?: WeekStripDay) => boolean;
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

export function WeekStrip({
  days,
  startDate,
  endDate,
  cycleStatus,
  eligibleDayCount,
  weeklyTotal,
  severityLabel,
  severityTone = 'primary',
  onPressDay,
  isDaySelectable,
}: Props) {
  const reduced = useReduceMotion();
  const byDay = new Map<number, WeekStripDay>();
  for (const item of days) {
    byDay.set(item.dayNumber, item);
  }
  const [trackWidth, setTrackWidth] = useState(0);
  const completed = Math.min(7, Math.max(0, eligibleDayCount ?? 0));
  const targetRatio = completed / 7;
  const [progress] = useState(() => new Animated.Value(reduced ? targetRatio : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(targetRatio);
      return;
    }
    Animated.spring(progress, {
      toValue: targetRatio,
      ...SPRINGS.ui,
      useNativeDriver: true,
    }).start();
  }, [progress, reduced, targetRatio]);

  const progressTranslateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-Math.max(trackWidth, 1), 0],
  });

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
              <TextBlock variant="caption" tone="primary" tabular text={`${completed}/7 ngày`} />
            </View>
          </View>
          <View
            style={styles.progressTrack}
            onLayout={event => {
              const next = event.nativeEvent.layout.width;
              if (next > 0 && Math.abs(next - trackWidth) > 1) setTrackWidth(next);
            }}
          >
            <Animated.View
              style={[
                styles.progressFill,
                trackWidth > 0
                  ? { width: trackWidth, transform: [{ translateX: progressTranslateX }] }
                  : { width: `${Math.round(targetRatio * 100)}%` },
              ]}
            />
          </View>
          <TextBlock variant="caption" text={`Trạng thái: ${statusLabel(cycleStatus)}`} />
          {weeklyTotal !== undefined && (
            <View style={styles.weeklyRow}>
              <View style={styles.weeklyScoreBox}>
                <TextBlock variant="caption" text="Tổng điểm tuần" />
                <TextBlock variant="question" tone="primary" tabular text={`${weeklyTotal}/42`} />
              </View>
              {!!severityLabel && (
                <View
                  style={[
                    styles.severityBadge,
                    severityTone === 'danger'
                      ? styles.severityDanger
                      : severityTone === 'online'
                        ? styles.severityOnline
                        : styles.severityPrimary,
                  ]}
                >
                  <TextBlock variant="caption" tone={severityTone} text={severityLabel} />
                  {completed < 7 && (
                    <TextBlock variant="caption" text={`Tạm tính (${completed}/7 ngày)`} />
                  )}
                </View>
              )}
            </View>
          )}
        </View>
      )}
      <View style={styles.grid}>
        {[1, 2, 3, 4, 5, 6, 7].map(day => {
          const entry = byDay.get(day);
          const hasData = entry !== undefined && entry.totalScore !== undefined;
          const clickable = Boolean(onPressDay) && (isDaySelectable ? isDaySelectable(day, entry) : true);
          const label = hasData
            ? `Ngày ${day}: HSS ${entry.hssScore}, ISS ${entry.issScore}, Tổng ${entry.totalScore}`
            : `Ngày ${day}: Chưa ghi điểm`;
          const inner = (
            <>
              <View style={styles.cellTop}>
                <TextBlock variant="caption" tone="primary" text={`N${day}`} />
                {hasData && <Icon name="check-circle" color={colors.primary} size={14} />}
              </View>
              <TextBlock
                variant="action"
                tone={hasData ? 'ink' : 'primary'}
                tabular
                text={hasData ? String(entry.totalScore) : '—'}
              />
              <TextBlock
                variant="caption"
                tabular
                text={hasData ? `H:${entry.hssScore} · I:${entry.issScore}` : 'Thiếu'}
              />
              {entry?.scoreDate && (
                <TextBlock variant="caption" text={formatDateVn(entry.scoreDate).slice(0, 5)} />
              )}
            </>
          );
          if (clickable && onPressDay) {
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityHint={hasData ? 'Chạm để sửa điểm ngày này' : 'Chạm để ghi điểm ngày này'}
                onPress={() => onPressDay(day, entry)}
                style={({ pressed }) => [
                  styles.cell,
                  hasData && styles.cellFilled,
                  entry?.isToday && styles.cellToday,
                  pressed && styles.cellPressed,
                ]}
              >
                {inner}
              </Pressable>
            );
          }
          return (
            <View
              key={day}
              style={[
                styles.cell,
                hasData && styles.cellFilled,
                entry?.isToday && styles.cellToday,
              ]}
              accessible
              accessibilityLabel={label}
            >
              {inner}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.padding,
  },
  metaCard: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  weeklyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
    paddingTop: space.gap,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  weeklyScoreBox: {
    gap: 2,
  },
  severityBadge: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.control,
    alignItems: 'flex-end',
    gap: 2,
  },
  severityPrimary: {
    backgroundColor: colors.selected,
  },
  severityOnline: {
    backgroundColor: colors.onlineSurface,
  },
  severityDanger: {
    backgroundColor: colors.offlineSurface,
  },
  cellPressed: {
    opacity: 0.75,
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
    gap: space.gap,
    flexShrink: 1,
  },
  countBadge: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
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
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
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
