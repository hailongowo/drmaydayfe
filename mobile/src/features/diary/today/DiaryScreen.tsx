import { useNetworkState } from 'expo-network';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type HostInstance, StyleSheet, View } from 'react-native';

import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import {
  cancelDailyDiaryReminder,
  getDailyDiaryReminderSchedule,
  scheduleDailyDiaryReminder,
} from '@/platform/notifications/reminders';
import { WeekStrip } from '@/shared/clinical/WeekStrip';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

import {
  addDaysIso,
  decodeCycleSummary,
  getMissingPastDaysInCycle,
  uas7WeeklySummary,
} from '../diary';
import { DailyEntryScreen } from '../entry/DailyEntryScreen';
import { type DiaryScope, useDiaryToday } from './useDiaryToday';

const REMINDER_HOUR_OPTIONS = [
  { id: '19', label: '19:00' },
  { id: '20', label: '20:00' },
  { id: '21', label: '21:00' },
  { id: '22', label: '22:00' },
] as const;

type EntryMode =
  | { mode: 'create'; recordId: string; targetDate?: string }
  | {
    mode: 'edit';
    recordId: string;
    scoreId: string;
    hss: number;
    iss: number;
    medicationAdherence: string | null;
    dailyStatus: string | null;
    targetDate?: string;
  };

type Props = DiaryScope & {
  historySection?: ReactNode;
  aas7Section?: ReactNode;
  externalBanner?: string;
  onOpenGallery?: (recordId: string) => void;
  onCyclesMutated?: () => void;
  onRefreshAll?: () => void;
};

export function DiaryScreen({ client, owner, historySection, aas7Section, externalBanner, onOpenGallery, onCyclesMutated, onRefreshAll }: Props) {
  const { loading, eligibility, cycle, allScores, error, cycleError, blocked, todayLog, editIntegrityError, dayStamp, refresh } =
    useDiaryToday({ client, owner });
  const [entry, setEntry] = useState<EntryMode | null>(null);
  const [banner, setBanner] = useState('');
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderHour, setReminderHour] = useState(20);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderNote, setReminderNote] = useState('');

  // Cycle management (A84 create, A90 complete/cancel)
  const [newStartDate, setNewStartDate] = useState<string | null>(null);
  const [cycleBusy, setCycleBusy] = useState(false);
  const [cycleActionError, setCycleActionError] = useState('');
  const [confirmCycleStatus, setConfirmCycleStatus] = useState<'HOAN_THANH' | 'HUY' | null>(null);
  const cycleTriggerRef = useRef<HostInstance>(null);

  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;
  const effectiveStartDate = newStartDate ?? dayStamp;

  useEffect(() => {
    let live = true;
    void getDailyDiaryReminderSchedule()
      .then(info => {
        if (!live) return;
        setReminderOn(info.active);
        if (REMINDER_HOUR_OPTIONS.some(opt => Number(opt.id) === info.hour)) {
          setReminderHour(info.hour);
        }
      })
      .catch(() => { });
    return () => { live = false; };
  }, []);

  async function selectReminderHour(nextHour: number) {
    setReminderHour(nextHour);
    if (!reminderOn || reminderBusy) return;
    setReminderBusy(true);
    setReminderNote('');
    try {
      const res = await scheduleDailyDiaryReminder(nextHour, 0);
      if (res.ok) {
        setReminderNote(`Đã đổi giờ nhắc ghi nhật ký sang ${String(nextHour).padStart(2, '0')}:00 hằng ngày.`);
      }
    } finally {
      setReminderBusy(false);
    }
  }

  async function toggleReminder() {
    if (reminderBusy) return;
    setReminderBusy(true);
    setReminderNote('');
    try {
      if (reminderOn) {
        await cancelDailyDiaryReminder();
        setReminderOn(false);
        setReminderNote('Đã tắt nhắc ghi nhật ký mỗi tối.');
      } else {
        const res = await scheduleDailyDiaryReminder(reminderHour, 0);
        if (res.ok) {
          setReminderOn(true);
          setReminderNote(`Đã bật nhắc ghi nhật ký lúc ${String(reminderHour).padStart(2, '0')}:00 mỗi tối.`);
        } else {
          setReminderNote('Chưa được cấp quyền thông báo. Vui lòng bật trong cài đặt thiết bị.');
        }
      }
    } finally {
      setReminderBusy(false);
    }
  }

  async function createNewCycle() {
    if (cycleBusy || offline) return;
    const minStart = addDaysIso(dayStamp, -6);
    if (!effectiveStartDate || effectiveStartDate < minStart || effectiveStartDate > dayStamp) {
      setCycleActionError(`Ngày bắt đầu phải trong 7 ngày gần nhất (${formatDateVn(minStart)} – ${formatDateVn(dayStamp)}).`);
      return;
    }
    setCycleBusy(true);
    setCycleActionError('');
    setBanner('');
    try {
      const created = await client.write(
        'A84',
        { path: { patient_id: String(owner) }, body: { start_date: effectiveStartDate } },
        decodeCycleSummary(owner),
      );
      client.invalidate('A87');
      client.invalidate('A86');
      client.invalidate('A88');
      client.invalidate('A89');
      setBanner(`Đã mở chu kỳ 7 ngày mới (${formatDateVn(created.startDate)} – ${formatDateVn(created.endDate)}).`);
      refresh();
      onCyclesMutated?.();
    } catch (err) {
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        setCycleActionError('Khoảng thời gian này bị trùng với một chu kỳ đang theo dõi khác.');
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setCycleActionError('Không thể kết nối máy chủ để mở chu kỳ mới.');
      } else {
        setCycleActionError('Không tạo được chu kỳ mới. Vui lòng kiểm tra lại ngày bắt đầu.');
      }
    } finally {
      setCycleBusy(false);
    }
  }

  async function updateActiveCycleStatus(nextStatus: 'HOAN_THANH' | 'HUY') {
    if (!cycle || cycleBusy || offline) return;
    setCycleBusy(true);
    setCycleActionError('');
    setBanner('');
    try {
      await client.write(
        'A90',
        { path: { id: cycle.cycleId }, body: { cycle_status: nextStatus } },
        decodeCycleSummary(owner),
      );
      client.invalidate('A87');
      client.invalidate('A86');
      client.invalidate('A88');
      client.invalidate('A89');
      setConfirmCycleStatus(null);
      setBanner(nextStatus === 'HOAN_THANH' ? 'Đã hoàn thành chu kỳ theo dõi 7 ngày.' : 'Đã hủy chu kỳ theo dõi hiện tại.');
      refresh();
      onCyclesMutated?.();
    } catch (err) {
      setConfirmCycleStatus(null);
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        setCycleActionError('Chu kỳ này đã kết thúc trước đó nên không thể đổi trạng thái.');
      } else {
        setCycleActionError('Không cập nhật được trạng thái chu kỳ. Vui lòng thử lại.');
      }
    } finally {
      setCycleBusy(false);
    }
  }

  const hasActiveRecord = Boolean(eligibility?.activeRecordId);
  const canCreate = Boolean(hasActiveRecord && !eligibility?.scoredToday);
  const canEdit = Boolean(
    hasActiveRecord &&
    eligibility?.scoredToday &&
    todayLog &&
    !editIntegrityError,
  );
  const allScoresByDate = new Map(allScores.map(s => [s.scoreDate.slice(0, 10), s]));
  const missingPastDays = cycle && cycle.cycleStatus === 'DANG_THEO_DOI'
    ? getMissingPastDaysInCycle(cycle, dayStamp)
    : [];
  const minCycleDate = (() => {
    const [y, m, d] = dayStamp.split('-').map(Number);
    return new Date(y, m - 1, d - 6);
  })();
  const maxCycleDate = (() => {
    const [y, m, d] = dayStamp.split('-').map(Number);
    return new Date(y, m - 1, d);
  })();

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        overlay="calm"
        safeInsets={{ bottom: 0 }}
        onRefresh={() => {
          setBanner('');
          setCycleActionError('');
          refresh();
          onRefreshAll?.();
        }}
        refreshing={loading}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTitle}>
            <Icon name="journal" color={colors.primary} size={22} />
            <TextBlock role="header" variant="action" tone="primary" text="Nhật ký sẩn phù & ngứa (7 ngày)" />
          </View>
        </View>

        {!!(banner || externalBanner) && <StatusPanel state="success" message={banner || externalBanner || ''} />}
        {!!cycleActionError && <StatusPanel state="error" message={cycleActionError} />}

        {loading ? (
          <StatusPanel state="loading" skeleton="detail" message="Đang kiểm tra điều kiện nhật ký hôm nay…" />
        ) : error ? (
          <StatusPanel state="error" message={error} retry={blocked ? undefined : refresh} />
        ) : eligibility ? (
          <View style={styles.content}>
            {!hasActiveRecord ? (
              <StatusPanel
                state="empty"
                message="Bạn chưa có hồ sơ mạn tính đang theo dõi hoặc chưa đủ điều kiện ghi nhật ký hôm nay."
              />
            ) : (
              <>
                <View style={styles.statusCard}>
                  <View style={styles.statusHeader}>
                    <Icon
                      name={eligibility.scoredToday ? 'check-circle' : 'edit'}
                      color={eligibility.scoredToday ? colors.online : colors.primary}
                      size={22}
                    />
                    <View style={{ flex: 1 }}>
                      <TextBlock
                        variant="action"
                        text={
                          eligibility.scoredToday
                            ? `Hôm nay đã ghi điểm${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                            : `Chưa ghi điểm hôm nay${eligibility.currentDayInCycle ? ` (Ngày ${eligibility.currentDayInCycle}/7)` : ''}.`
                        }
                      />
                    </View>
                  </View>
                  {editIntegrityError && (
                    <StatusPanel
                      state="error"
                      message="Dữ liệu điểm hôm nay chưa đồng bộ hoặc thiếu mã điểm. Vui lòng tải lại trước khi sửa."
                      retry={refresh}
                    />
                  )}
                  {canCreate && eligibility.activeRecordId && (
                    <ActionButton
                      icon="plus"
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
                      icon="edit"
                      label="Sửa điểm hôm nay"
                      onPress={() => {
                        setBanner('');
                        setEntry({
                          mode: 'edit',
                          recordId: eligibility.activeRecordId!,
                          scoreId: todayLog.uas7Id,
                          hss: todayLog.hssScore,
                          iss: todayLog.issScore,
                          medicationAdherence: todayLog.medicationAdherenceStatus,
                          dailyStatus: todayLog.dailyStatus,
                        });
                      }}
                    />
                  )}
                </View>

                {cycleError ? (
                  <StatusPanel state="error" message={cycleError} retry={refresh} />
                ) : cycle ? (
                  <View style={{ gap: space.gap }}>
                    {(() => {
                      const summary = uas7WeeklySummary(cycle);
                      const logsByDay = new Map(cycle.logs.map(l => [l.cycleDayNumber, l]));
                      return (
                        <WeekStrip
                          startDate={cycle.startDate}
                          endDate={cycle.endDate}
                          cycleStatus={cycle.cycleStatus}
                          eligibleDayCount={cycle.eligibleDayCount}
                          weeklyTotal={summary.total}
                          severityLabel={summary.severity.label}
                          severityTone={summary.severity.tone}
                          days={cycle.logs.map(log => ({
                            dayNumber: log.cycleDayNumber,
                            scoreDate: log.scoreDate,
                            hssScore: log.hssScore,
                            issScore: log.issScore,
                            totalScore: log.totalScore,
                            dailyStatus: log.dailyStatus,
                            isToday: eligibility.todayScoreId === log.uas7Id || eligibility.currentDayInCycle === log.cycleDayNumber,
                          }))}
                          isDaySelectable={dayNum => {
                            if (!eligibility.activeRecordId || cycle.cycleStatus !== 'DANG_THEO_DOI') return false;
                            const dayIso = addDaysIso(cycle.startDate, dayNum - 1);
                            return dayIso <= dayStamp && dayIso <= cycle.endDate.slice(0, 10);
                          }}
                          onPressDay={dayNum => {
                            if (!eligibility.activeRecordId) return;
                            const dayIso = addDaysIso(cycle.startDate, dayNum - 1);
                            if (dayIso > dayStamp) return;
                            const existing = logsByDay.get(dayNum) ?? allScoresByDate.get(dayIso);
                            setBanner('');
                            if (existing) {
                              setEntry({
                                mode: 'edit',
                                recordId: eligibility.activeRecordId,
                                scoreId: existing.uas7Id,
                                hss: existing.hssScore,
                                iss: existing.issScore,
                                medicationAdherence: existing.medicationAdherenceStatus,
                                dailyStatus: existing.dailyStatus,
                                targetDate: dayIso === dayStamp ? undefined : dayIso,
                              });
                            } else {
                              setEntry({
                                mode: 'create',
                                recordId: eligibility.activeRecordId,
                                targetDate: dayIso === dayStamp ? undefined : dayIso,
                              });
                            }
                          }}
                        />
                      );
                    })()}

                    {missingPastDays.length > 0 && eligibility.activeRecordId && (
                      <View style={styles.editDaysCard}>
                        <TextBlock
                          variant="caption"
                          tone="primary"
                          text={`Bổ sung điểm các ngày trước chưa ghi (${missingPastDays.length} ngày)`}
                        />
                        {missingPastDays.map(day => {
                          const existing = allScoresByDate.get(day.date);
                          return (
                            <View key={day.date} style={styles.editDayRow}>
                              <View style={{ flex: 1 }}>
                                <TextBlock variant="action" text={`Ngày ${day.dayNumber} (${formatDateVn(day.date)})`} />
                                <TextBlock variant="caption" text={existing ? `Đã ghi (Tổng: ${existing.totalScore})` : 'Chưa ghi điểm'} />
                              </View>
                              <ActionButton
                                variant="secondary"
                                icon={existing ? 'edit' : 'plus'}
                                label={existing ? 'Sửa điểm' : 'Ghi bổ sung'}
                                onPress={() => {
                                  setBanner('');
                                  if (existing) {
                                    setEntry({
                                      mode: 'edit',
                                      recordId: eligibility.activeRecordId!,
                                      scoreId: existing.uas7Id,
                                      hss: existing.hssScore,
                                      iss: existing.issScore,
                                      medicationAdherence: existing.medicationAdherenceStatus,
                                      dailyStatus: existing.dailyStatus,
                                      targetDate: day.date,
                                    });
                                  } else {
                                    setEntry({
                                      mode: 'create',
                                      recordId: eligibility.activeRecordId!,
                                      targetDate: day.date,
                                    });
                                  }
                                }}
                              />
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {cycle.logs.length > 0 && eligibility.activeRecordId && (
                      <View style={styles.editDaysCard}>
                        <TextBlock variant="caption" tone="primary" text="Chỉnh sửa điểm các ngày trong chu kỳ" />
                        {cycle.logs.map(log => (
                          <View key={log.uas7Id} style={styles.editDayRow}>
                            <View style={{ flex: 1 }}>
                              <TextBlock variant="action" text={`Ngày ${log.cycleDayNumber} (${formatDateVn(log.scoreDate)})`} />
                              <TextBlock
                                variant="caption"
                                text={`Sẩn phù: ${log.hssScore} · Ngứa: ${log.issScore} · Tổng: ${log.totalScore}`}
                              />
                            </View>
                            <ActionButton
                              variant="secondary"
                              icon="edit"
                              label="Sửa"
                              onPress={() => {
                                setBanner('');
                                setEntry({
                                  mode: 'edit',
                                  recordId: eligibility.activeRecordId!,
                                  scoreId: log.uas7Id,
                                  hss: log.hssScore,
                                  iss: log.issScore,
                                  medicationAdherence: log.medicationAdherenceStatus,
                                  dailyStatus: log.dailyStatus,
                                  targetDate: log.scoreDate,
                                });
                              }}
                            />
                          </View>
                        ))}
                      </View>
                    )}

                    {cycle.cycleStatus === 'DANG_THEO_DOI' && (
                      <View ref={cycleTriggerRef} style={styles.cycleManageCard}>
                        <TextBlock variant="caption" tone="primary" text="Quản lý chu kỳ hiện tại" />
                        <View style={styles.cycleActionRow}>
                          <View style={{ flex: 1 }}>
                            <ActionButton
                              variant="secondary"
                              icon="check"
                              label="Hoàn thành chu kỳ"
                              disabled={cycleBusy || offline}
                              onPress={() => setConfirmCycleStatus('HOAN_THANH')}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <ActionButton
                              variant="danger"
                              icon="close"
                              label="Hủy chu kỳ"
                              disabled={cycleBusy || offline}
                              onPress={() => setConfirmCycleStatus('HUY')}
                            />
                          </View>
                        </View>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.cycleManageCard}>
                    <TextBlock role="header" variant="action" tone="primary" text="Bắt đầu chu kỳ 7 ngày mới" />
                    <TextBlock
                      variant="caption"
                      text="Chưa có chu kỳ đang hoạt động. Bạn có thể chọn ngày bắt đầu (trong 7 ngày gần nhất) để tạo chu kỳ mới, hoặc ghi điểm hôm nay."
                    />
                    <DateField
                      label="Ngày bắt đầu chu kỳ"
                      mode="date"
                      value={effectiveStartDate}
                      minimumDate={minCycleDate}
                      maximumDate={maxCycleDate}
                      disabled={cycleBusy}
                      onChange={v => {
                        setNewStartDate(v);
                        if (cycleActionError) setCycleActionError('');
                      }}
                    />
                    <ActionButton
                      icon="plus"
                      label="Tạo chu kỳ mới"
                      busy={cycleBusy}
                      disabled={offline}
                      onPress={() => { void createNewCycle(); }}
                    />
                  </View>
                )}

                {onOpenGallery && eligibility.activeRecordId && (
                  <ActionButton
                    variant="secondary"
                    icon="image"
                    trailingIcon="chevron-right"
                    label="Xem album ảnh tổn thương"
                    onPress={() => onOpenGallery(eligibility.activeRecordId!)}
                  />
                )}
              </>
            )}
          </View>
        ) : null}

        <View style={styles.reminderCard}>
          <View style={styles.statusHeader}>
            <Icon name="clock" color={colors.primary} size={20} />
            <View style={{ flex: 1 }}>
              <TextBlock variant="action" text={`Nhắc ghi nhật ký mỗi tối (${String(reminderHour).padStart(2, '0')}:00)`} />
              <TextBlock
                variant="caption"
                text={
                  reminderOn
                    ? `Đang bật nhắc cục bộ lúc ${String(reminderHour).padStart(2, '0')}:00 hằng ngày.`
                    : 'Chọn giờ nhắc phù hợp và bật để nhận nhắc ghi nhật ký triệu chứng mỗi tối.'
                }
              />
            </View>
          </View>
          <ChoiceGroup
            label="Giờ nhắc hằng ngày"
            mode="single"
            layout="row"
            items={[...REMINDER_HOUR_OPTIONS]}
            value={String(reminderHour)}
            disabled={reminderBusy}
            onChange={v => { void selectReminderHour(Number(v)); }}
          />
          <ActionButton
            variant={reminderOn ? 'secondary' : 'primary'}
            icon={reminderOn ? 'close' : 'check'}
            label={reminderOn ? 'Tắt nhắc mỗi tối' : `Bật nhắc lúc ${String(reminderHour).padStart(2, '0')}:00`}
            busy={reminderBusy}
            onPress={() => { void toggleReminder(); }}
          />
          {!!reminderNote && <TextBlock variant="caption" tone="primary" text={reminderNote} />}
        </View>

        {aas7Section}

        {historySection}
      </ScreenFrame>
      {entry && (
        <DailyEntryScreen
          client={client}
          mode={entry.mode}
          recordId={entry.recordId}
          scoreId={entry.mode === 'edit' ? entry.scoreId : undefined}
          initialHss={entry.mode === 'edit' ? entry.hss : undefined}
          initialIss={entry.mode === 'edit' ? entry.iss : undefined}
          initialMedicationAdherence={entry.mode === 'edit' ? entry.medicationAdherence : null}
          initialDailyStatus={entry.mode === 'edit' ? entry.dailyStatus : null}
          targetDate={entry.targetDate}
          openedDay={dayStamp}
          onBack={() => setEntry(null)}
          onSaved={msg => {
            setEntry(null);
            setBanner(msg);
            refresh();
            onCyclesMutated?.();
          }}
          onRequireRecheck={() => {
            setEntry(null);
            refresh();
          }}
        />
      )}
      <ConfirmDialog
        visible={confirmCycleStatus !== null}
        summary={confirmCycleStatus === 'HOAN_THANH' ? 'Hoàn thành chu kỳ 7 ngày?' : 'Hủy chu kỳ theo dõi này?'}
        detail={
          confirmCycleStatus === 'HOAN_THANH'
            ? 'Sau khi hoàn thành, chu kỳ này sẽ đóng lại và không thể mở lại.'
            : 'Chu kỳ sẽ chuyển sang trạng thái Đã hủy và không thể mở lại.'
        }
        confirmLabel={confirmCycleStatus === 'HOAN_THANH' ? 'Hoàn thành' : 'Hủy chu kỳ'}
        danger={confirmCycleStatus === 'HUY'}
        busy={cycleBusy}
        trigger={cycleTriggerRef}
        cancel={() => setConfirmCycleStatus(null)}
        confirm={() => {
          if (confirmCycleStatus) void updateActiveCycleStatus(confirmCycleStatus);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  reminderCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flex: 1,
  },
  content: {
    gap: space.padding,
  },
  statusCard: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.selected,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  editDaysCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  editDayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
    paddingTop: space.gap,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  cycleManageCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  cycleActionRow: {
    flexDirection: 'row',
    gap: space.gap,
  },
});
