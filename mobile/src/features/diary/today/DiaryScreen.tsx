import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/design/tokens';
import { WeekStrip } from '@/shared/clinical/WeekStrip';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import { DailyEntryScreen } from '../entry/DailyEntryScreen';
import { type DiaryScope, useDiaryToday } from './useDiaryToday';

type EntryMode =
  | { mode: 'create'; recordId: string }
  | { mode: 'edit'; recordId: string; scoreId: string; hss: number; iss: number };

type Props = DiaryScope & {
  historySection?: ReactNode;
  onOpenGallery?: (recordId: string) => void;
};

export function DiaryScreen({ client, owner, historySection, onOpenGallery }: Props) {
  const { loading, eligibility, cycle, error, cycleError, blocked, todayLog, editIntegrityError, dayStamp, refresh } =
    useDiaryToday({ client, owner });
  const [entry, setEntry] = useState<EntryMode | null>(null);
  const [banner, setBanner] = useState('');

  if (entry) {
    return (
      <DailyEntryScreen
        client={client}
        mode={entry.mode}
        recordId={entry.recordId}
        scoreId={entry.mode === 'edit' ? entry.scoreId : undefined}
        initialHss={entry.mode === 'edit' ? entry.hss : undefined}
        initialIss={entry.mode === 'edit' ? entry.iss : undefined}
        openedDay={dayStamp}
        onBack={() => setEntry(null)}
        onSaved={msg => {
          setEntry(null);
          setBanner(msg);
          refresh();
        }}
        onRequireRecheck={() => {
          setEntry(null);
          refresh();
        }}
      />
    );
  }

  const canCreate = Boolean(eligibility?.isEligible && !eligibility.scoredToday && eligibility.activeRecordId);
  const canEdit = Boolean(
    eligibility?.isEligible &&
    eligibility.scoredToday &&
    eligibility.activeRecordId &&
    todayLog &&
    !editIntegrityError,
  );

  return (
    <ScreenFrame safeInsets={{ top: 0, bottom: 0 }}>
      <View style={styles.headerRow}>
        <TextBlock role="header" variant="action" tone="primary" text="Nhật ký bảy ngày (UAS7)" />
        <ActionButton variant="text" label="Tải lại" onPress={() => { setBanner(''); refresh(); }} />
      </View>

      {!!banner && <StatusPanel state="success" message={banner} />}

      {loading ? (
        <StatusPanel state="loading" message="Đang kiểm tra điều kiện nhật ký hôm nay…" />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={blocked ? undefined : refresh} />
      ) : eligibility ? (
        <View style={styles.content}>
          {!eligibility.isEligible ? (
            <StatusPanel
              state="empty"
              message="Bạn chưa có hồ sơ mạn tính đang theo dõi hoặc chưa đủ điều kiện ghi nhật ký hôm nay."
            />
          ) : (
            <>
              <View style={styles.statusCard}>
                <TextBlock
                  variant="action"
                  text={
                    eligibility.scoredToday
                      ? `Hôm nay đã ghi điểm${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                      : `Chưa ghi điểm hôm nay${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                  }
                />
                {editIntegrityError && (
                  <StatusPanel
                    state="error"
                    message="Dữ liệu điểm hôm nay chưa đồng bộ hoặc thiếu mã điểm. Vui lòng tải lại trước khi sửa."
                    retry={refresh}
                  />
                )}
                {canCreate && eligibility.activeRecordId && (
                  <ActionButton
                    label="Ghi điểm hôm nay"
                    onPress={() => {
                      setBanner('');
                      setEntry({ mode: 'create', recordId: eligibility.activeRecordId! });
                    }}
                  />
                )}
                {canEdit && eligibility.activeRecordId && todayLog && (
                  <ActionButton
                    variant="secondary"
                    label="Sửa điểm hôm nay"
                    onPress={() => {
                      setBanner('');
                      setEntry({
                        mode: 'edit',
                        recordId: eligibility.activeRecordId!,
                        scoreId: todayLog.uas7Id,
                        hss: todayLog.hssScore,
                        iss: todayLog.issScore,
                      });
                    }}
                  />
                )}
              </View>

              {cycleError ? (
                <StatusPanel state="error" message={cycleError} retry={refresh} />
              ) : cycle ? (
                <WeekStrip
                  startDate={cycle.startDate}
                  endDate={cycle.endDate}
                  cycleStatus={cycle.cycleStatus}
                  eligibleDayCount={cycle.eligibleDayCount}
                  days={cycle.logs.map(log => ({
                    dayNumber: log.cycleDayNumber,
                    scoreDate: log.scoreDate,
                    hssScore: log.hssScore,
                    issScore: log.issScore,
                    totalScore: log.totalScore,
                    dailyStatus: log.dailyStatus,
                    isToday: eligibility.todayScoreId === log.uas7Id || eligibility.currentDayInCycle === log.cycleDayNumber,
                  }))}
                />
              ) : (
                <StatusPanel
                  state="empty"
                  message="Chưa có chu kỳ đang hoạt động. Chu kỳ 7 ngày sẽ bắt đầu khi bạn ghi điểm hôm nay."
                />
              )}

              {onOpenGallery && eligibility.activeRecordId && (
                <ActionButton
                  variant="secondary"
                  label="Xem album ảnh tổn thương"
                  onPress={() => onOpenGallery(eligibility.activeRecordId!)}
                />
              )}
            </>
          )}
        </View>
      ) : null}

      {historySection}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: {
    gap: space.padding,
  },
  statusCard: {
    gap: space.padding,
    paddingLeft: space.padding,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
});
