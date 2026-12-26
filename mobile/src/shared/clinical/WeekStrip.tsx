import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { PressableScale } from '@/shared/motion/PressableScale';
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
  todayDayNumber?: number;
  missingCount?: number;
  onPressDay?: (dayNumber: number, entry?: WeekStripDay) => void;
  isDaySelectable?: (dayNumber: number, entry?: WeekStripDay) => boolean;
};

function addDaysToIso(iso: string | undefined, offsetDays: number): string | undefined {
  if (!iso || iso.length < 10) return undefined;
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return undefined;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + offsetDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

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
  todayDayNumber,
  missingCount = 0,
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

  const interactive = Boolean(onPressDay);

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
              <TextBlock variant="caption" tone="primary" tabular text={`${completed}/7 ngày`} style={styles.countText} />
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
          <TextBlock variant="caption" tone="inkMuted" text={`Trạng thái: ${statusLabel(cycleStatus)}`} />
          {weeklyTotal !== undefined && (
            <View style={styles.weeklyRow}>
              <View style={styles.weeklyScoreBox}>
                <TextBlock variant="caption" tone="inkMuted" text="Tổng điểm tuần" />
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
                  <TextBlock variant="caption" tone={severityTone} text={severityLabel} style={styles.severityTitle} />
                  {completed < 7 && (
                    <TextBlock variant="caption" tone="inkMuted" text={`Tạm tính (${completed}/7 ngày)`} style={styles.severitySub} />
                  )}
                </View>
              )}
            </View>
          )}

          <View style={styles.stripSection}>
            <View style={styles.stripRow}>
              {[1, 2, 3, 4, 5, 6, 7].map(day => {
                const entry = byDay.get(day);
                const hasData = entry !== undefined && entry.totalScore !== undefined;
                const isToday = Boolean(entry?.isToday) || (todayDayNumber !== undefined && day === todayDayNumber);
                const clickable = interactive && (isDaySelectable ? isDaySelectable(day, entry) : true);
                const isMissed = !hasData && clickable && !isToday;
                const dateIso = entry?.scoreDate ?? addDaysToIso(startDate, day - 1);
                const shortDate = dateIso ? formatDateVn(dateIso).slice(0, 5) : '';
                const score = entry?.totalScore ?? 0;
                const scoreTone = !hasData
                  ? isToday
                    ? 'primary'
                    : 'inkMuted'
                  : score >= 5
                    ? 'danger'
                    : score <= 1
                      ? 'online'
                      : 'primary';
                const pillBg = !hasData
                  ? isToday
                    ? colors.selected
                    : clickable
                      ? colors.surfaceMuted
                      : colors.canvas
                  : score >= 5
                    ? colors.offlineSurface
                    : score <= 1
                      ? colors.onlineSurface
                      : colors.selected;

                const label = hasData
                  ? `Ngày ${day}: HSS ${entry.hssScore}, ISS ${entry.issScore}, Tổng ${entry.totalScore}`
                  : isToday
                    ? `Ngày ${day} (Hôm nay): Chưa ghi điểm`
                    : `Ngày ${day}: Chưa ghi điểm`;

                const columnContent = (
                  <View style={styles.dayColInner}>
                    <TextBlock
                      variant="caption"
                      tone={isToday ? 'primary' : 'inkMuted'}
                      text={`N${day}`}
                      style={[styles.dayLabel, isToday && styles.dayLabelToday]}
                    />
                    <View
                      style={[
                        styles.scoreCircle,
                        { backgroundColor: pillBg },
                        hasData && styles.scoreCircleFilled,
                        isToday && styles.scoreCircleToday,
                      ]}
                    >
                      <TextBlock
                        variant="action"
                        tone={scoreTone}
                        tabular
                        text={hasData ? String(entry.totalScore) : '—'}
                        style={styles.scoreNum}
                      />
                    </View>
                    {isMissed ? (
                      <View style={styles.missedRow}>
                        <View style={styles.missedDot} />
                        {!!shortDate && (
                          <TextBlock variant="caption" tone="danger" tabular text={shortDate} style={styles.daySub} />
                        )}
                      </View>
                    ) : (
                      <TextBlock
                        variant="caption"
                        tone={isToday ? 'primary' : 'inkMuted'}
                        tabular
                        text={shortDate || ' '}
                        style={[styles.daySub, isToday && styles.dayLabelToday]}
                      />
                    )}
                  </View>
                );

                if (clickable && onPressDay) {
                  return (
                    <PressableScale
                      key={day}
                      scaleTo={0.92}
                      containerStyle={styles.daySlot}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityHint={hasData ? 'Chạm để sửa điểm ngày này' : 'Chạm để ghi điểm ngày này'}
                      onPress={() => {
                        haptics.selection();
                        onPressDay(day, entry);
                      }}
                      style={styles.dayPressable}
                    >
                      {columnContent}
                    </PressableScale>
                  );
                }

                return (
                  <View
                    key={day}
                    style={[styles.daySlot, styles.dayPressable, !hasData && styles.dayFuture]}
                    accessible
                    accessibilityLabel={label}
                  >
                    {columnContent}
                  </View>
                );
              })}
            </View>

            {interactive && (
              <TextBlock
                variant="caption"
                tone="inkMuted"
                text={
                  missingCount > 0
                    ? `Còn ${missingCount} ngày trước chưa ghi (chấm màu). Chạm trực tiếp vào từng ngày để ghi hoặc sửa.`
                    : 'Chạm vào từng ngày trên dải 7 ngày để xem hoặc chỉnh sửa điểm.'
                }
                style={styles.stripHint}
              />
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.gap,
  },
  metaCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 10,
    ...shadows.card,
  },
  weeklyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  weeklyScoreBox: {
    gap: 2,
  },
  severityBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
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
  severityTitle: {
    fontWeight: '600',
  },
  severitySub: {
    fontSize: 13,
    lineHeight: 18,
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
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  countText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  stripSection: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    gap: 10,
  },
  stripRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
  },
  daySlot: {
    flex: 1,
    minWidth: 0,
  },
  dayPressable: {
    minHeight: 74,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 4,
  },
  dayFuture: {
    opacity: 0.55,
  },
  dayColInner: {
    alignItems: 'center',
    gap: 4,
    width: '100%',
  },
  dayLabel: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  dayLabelToday: {
    fontWeight: '700',
  },
  scoreCircle: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreCircleFilled: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 110, 105, 0.25)',
  },
  scoreCircleToday: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  scoreNum: {
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  daySub: {
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  missedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  missedDot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },
  stripHint: {
    fontSize: 13,
    lineHeight: 18,
  },
});
