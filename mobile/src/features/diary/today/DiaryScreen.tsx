import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type HostInstance, StyleSheet, View } from 'react-native';

import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import {
  cancelDailyDiaryReminder,
  getDailyDiaryReminderSchedule,
  isActiveUas7Cycle,
  scheduleDailyDiaryReminder,
  syncDailyDiaryReminderWithCycle,
} from '@/platform/notifications/reminders';
import { SectionTabs, type SectionTabItem } from '@/shared/clinical/SectionTabs';
import { WeekStrip } from '@/shared/clinical/WeekStrip';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { ExpandableCard } from '@/shared/motion/ExpandableCard';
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

type DiaryTab = 'uas7' | 'aas7' | 'history';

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
  refreshSignal?: number;
  historySection?: ReactNode;
  aas7Section?: ReactNode;
  externalBanner?: string;
  onOpenGallery?: (recordId: string) => void;
  onCyclesMutated?: () => void;
  onRefreshAll?: () => void;
};

export function DiaryScreen({ client, owner, refreshSignal = 0, historySection, aas7Section, externalBanner, onOpenGallery, onCyclesMutated, onRefreshAll }: Props) {
  const { loading, eligibility, cycle, allScores, error, cycleError, blocked, noActiveRecord, todayLog, editIntegrityError, dayStamp, refresh } =
    useDiaryToday({ client, owner, refreshSignal });
  const [activeTab, setActiveTab] = useState<DiaryTab>('uas7');
  const [visitedTabs, setVisitedTabs] = useState<Record<DiaryTab, boolean>>({
    uas7: true,
    aas7: false,
    history: false,
  });
  const [entry, setEntry] = useState<EntryMode | null>(null);
  const [banner, setBanner] = useState('');
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderHour, setReminderHour] = useState(20);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderNote, setReminderNote] = useState('');
  const [reminderExpanded, setReminderExpanded] = useState(false);
  const [cycleToolsExpanded, setCycleToolsExpanded] = useState(false);

  // Cycle management (A84 create, A90 complete/cancel)
  const [newStartDate, setNewStartDate] = useState<string | null>(null);
  const [cycleBusy, setCycleBusy] = useState(false);
  const [cycleActionError, setCycleActionError] = useState('');
  const [confirmCycleStatus, setConfirmCycleStatus] = useState<'HOAN_THANH' | 'HUY' | null>(null);
  const cycleTriggerRef = useRef<HostInstance>(null);

  const { guardOffline } = useOfflineGuard();
  const effectiveStartDate = newStartDate ?? dayStamp;

  const tabs: SectionTabItem<DiaryTab>[] = [
    { id: 'uas7', label: 'Hôm nay', icon: 'journal' },
    ...(aas7Section ? [{ id: 'aas7' as const, label: 'Sưng phù', icon: 'activity' as const }] : []),
    ...(historySection ? [{ id: 'history' as const, label: 'Lịch sử', icon: 'clock' as const }] : []),
  ];

  const hasActiveRecord = Boolean(eligibility?.activeRecordId);
  const activeUas7Cycle =
    hasActiveRecord &&
      eligibility?.isEligible &&
      cycle &&
      isActiveUas7Cycle({
        cycleStatus: cycle.cycleStatus,
        startDate: cycle.startDate,
        endDate: cycle.endDate,
      })
      ? cycle
      : null;
  const activeCycleLoggedKey = activeUas7Cycle
    ? activeUas7Cycle.logs.map(l => l.scoreDate.slice(0, 10)).sort().join(',')
    : '';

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

  // Keep local diary reminder strictly synced with whether an active UAS7 cycle exists.
  useEffect(() => {
    if (loading || cycleError) return;
    if (error && !noActiveRecord) return;
    let live = true;
    const cycleInput = activeUas7Cycle
      ? {
        cycleStatus: activeUas7Cycle.cycleStatus,
        startDate: activeUas7Cycle.startDate,
        endDate: activeUas7Cycle.endDate,
        loggedDates: activeCycleLoggedKey ? activeCycleLoggedKey.split(',') : [],
      }
      : null;

    void syncDailyDiaryReminderWithCycle(cycleInput, {
      scoredToday: Boolean(eligibility?.scoredToday),
    })
      .then(info => {
        if (!live) return;
        setReminderOn(info.active);
        if (REMINDER_HOUR_OPTIONS.some(opt => Number(opt.id) === info.hour)) {
          setReminderHour(info.hour);
        }
      })
      .catch(() => { });
    return () => { live = false; };
  }, [
    activeCycleLoggedKey,
    activeUas7Cycle,
    cycleError,
    eligibility?.scoredToday,
    error,
    loading,
    noActiveRecord,
  ]);

  function buildActiveCycleInput() {
    if (!activeUas7Cycle) return null;
    return {
      cycleStatus: activeUas7Cycle.cycleStatus,
      startDate: activeUas7Cycle.startDate,
      endDate: activeUas7Cycle.endDate,
      loggedDates: activeUas7Cycle.logs.map(l => l.scoreDate.slice(0, 10)),
    };
  }

  async function selectReminderHour(nextHour: number) {
    setReminderHour(nextHour);
    if (!reminderOn || reminderBusy) return;
    const cycleInput = buildActiveCycleInput();
    setReminderBusy(true);
    setReminderNote('');
    try {
      const res = await scheduleDailyDiaryReminder(cycleInput, nextHour, 0, {
        scoredToday: Boolean(eligibility?.scoredToday),
      });
      if (res.ok) {
        setReminderOn(true);
        setReminderNote(
          `Đã đổi giờ nhắc ghi nhật ký sang ${String(nextHour).padStart(2, '0')}:00 cho ${res.scheduledCount} ngày còn lại của chu kỳ.`,
        );
      } else if (res.reason === 'no_active_cycle') {
        setReminderOn(false);
        setReminderNote('Không có chu kỳ nhật ký UAS7 đang theo dõi nên đã tắt nhắc nhở.');
      } else if (res.reason === 'no_remaining_slots') {
        setReminderOn(false);
        setReminderNote('Chu kỳ hiện tại không còn buổi nhắc nào sắp tới.');
      } else if (res.reason === 'denied') {
        setReminderNote('Chưa được cấp quyền thông báo. Vui lòng bật trong cài đặt thiết bị.');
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
        const cycleInput = buildActiveCycleInput();
        const res = await scheduleDailyDiaryReminder(cycleInput, reminderHour, 0, {
          scoredToday: Boolean(eligibility?.scoredToday),
        });
        if (res.ok) {
          setReminderOn(true);
          setReminderNote(
            `Đã bật nhắc ghi nhật ký lúc ${String(reminderHour).padStart(2, '0')}:00 cho ${res.scheduledCount} ngày còn lại của chu kỳ.`,
          );
        } else if (res.reason === 'no_active_cycle') {
          setReminderOn(false);
          setReminderNote('Cần có chu kỳ nhật ký UAS7 đang theo dõi để bật nhắc nhở.');
        } else if (res.reason === 'no_remaining_slots') {
          setReminderOn(false);
          setReminderNote('Chu kỳ hiện tại không còn buổi nhắc nào sắp tới.');
        } else {
          setReminderNote('Chưa được cấp quyền thông báo. Vui lòng bật trong cài đặt thiết bị.');
        }
      }
    } finally {
      setReminderBusy(false);
    }
  }

  async function createNewCycle() {
    if (cycleBusy) return;
    if (guardOffline('Cần có kết nối mạng để tạo chu kỳ mới.')) return;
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
    if (!cycle || cycleBusy) return;
    if (guardOffline('Cần có kết nối mạng để cập nhật trạng thái chu kỳ.', { afterModalClose: true })) {
      setConfirmCycleStatus(null);
      return;
    }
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
      await cancelDailyDiaryReminder().catch(() => { });
      setReminderOn(false);
      setReminderNote('');
      setConfirmCycleStatus(null);
      setCycleToolsExpanded(false);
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

  const formattedHour = `${String(reminderHour).padStart(2, '0')}:00`;

  const handleRefresh = () => {
    if (guardOffline('Cần có kết nối mạng để tải lại nhật ký.')) return;
    setBanner('');
    setCycleActionError('');
    refresh();
    onRefreshAll?.();
  };

  const handleRetry = () => {
    if (guardOffline('Cần có kết nối mạng để tải lại nhật ký.')) return;
    refresh();
  };

  const handleTabChange = (next: DiaryTab) => {
    setActiveTab(next);
    setVisitedTabs(cur => (cur[next] ? cur : { ...cur, [next]: true }));
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        title="Nhật ký"
        safeInsets={{ bottom: 0 }}
        onRefresh={handleRefresh}
        refreshing={loading}
      >
        {tabs.length > 1 && (
          <SectionTabs tabs={tabs} active={activeTab} onChange={handleTabChange} />
        )}

        {!!(banner || externalBanner) && <StatusPanel state="success" message={banner || externalBanner || ''} />}
        {!!cycleActionError && <StatusPanel state="error" message={cycleActionError} />}

        <View style={activeTab === 'uas7' ? styles.tabPane : styles.hiddenTabPane}>
          {loading ? (
            <StatusPanel state="loading" skeleton="detail" message="Đang kiểm tra điều kiện nhật ký hôm nay…" />
          ) : error ? (
            <StatusPanel state="error" message={error} retry={blocked ? undefined : handleRetry} />
          ) : eligibility ? (
            <View style={styles.content}>
              {!hasActiveRecord ? (
                <StatusPanel
                  state="empty"
                  message="Bạn chưa có hồ sơ mạn tính đang theo dõi hoặc chưa đủ điều kiện ghi nhật ký hôm nay."
                />
              ) : (
                <>
                  <View style={[styles.statusCard, eligibility.scoredToday && styles.statusCardDone]}>
                    <View style={styles.statusHeader}>
                      <View style={[styles.statusIconWrap, eligibility.scoredToday && styles.statusIconDone]}>
                        <Icon
                          name={eligibility.scoredToday ? 'check-circle' : 'edit'}
                          color={eligibility.scoredToday ? colors.online : colors.primary}
                          size={20}
                        />
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={styles.statusTitleRow}>
                          <TextBlock
                            variant="action"
                            text={eligibility.scoredToday ? 'Hôm nay đã ghi điểm' : 'Chưa ghi điểm hôm nay'}
                          />
                          {eligibility.currentDayInCycle ? (
                            <View style={[styles.dayBadge, eligibility.scoredToday && styles.dayBadgeDone]}>
                              <TextBlock
                                variant="caption"
                                tone={eligibility.scoredToday ? 'online' : 'primary'}
                                tabular
                                text={`Ngày ${eligibility.currentDayInCycle}/7`}
                                style={styles.dayBadgeText}
                              />
                            </View>
                          ) : null}
                        </View>
                        {todayLog ? (
                          <TextBlock
                            variant="caption"
                            tone="inkMuted"
                            tabular
                            text={`Sẩn phù: ${todayLog.hssScore} · Ngứa: ${todayLog.issScore} · Tổng: ${todayLog.totalScore}/6`}
                          />
                        ) : (
                          <TextBlock
                            variant="caption"
                            tone="inkMuted"
                            text="Chỉ mất vài giây để ghi nhận mức độ sẩn phù và ngứa."
                          />
                        )}
                      </View>
                    </View>
                    {editIntegrityError && (
                      <StatusPanel
                        state="error"
                        message="Dữ liệu điểm hôm nay chưa đồng bộ hoặc thiếu mã điểm. Vui lòng tải lại trước khi sửa."
                        retry={handleRetry}
                      />
                    )}
                    {canCreate && eligibility.activeRecordId && (
                      <ActionButton
                        icon="plus"
                        label="Ghi điểm hôm nay"
                        onPress={() => {
                          if (guardOffline('Cần có kết nối mạng để ghi điểm nhật ký.')) return;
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
                          if (guardOffline('Cần có kết nối mạng để sửa điểm nhật ký.')) return;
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
                    <StatusPanel state="error" message={cycleError} retry={handleRetry} />
                  ) : cycle ? (
                    <View style={{ gap: space.padding }}>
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
                            todayDayNumber={eligibility.currentDayInCycle ?? undefined}
                            missingCount={missingPastDays.length}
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
                              if (guardOffline('Cần có kết nối mạng để ghi hoặc sửa điểm nhật ký.')) return;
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

                      {onOpenGallery && eligibility.activeRecordId && (
                        <ActionButton
                          variant="secondary"
                          icon="image"
                          trailingIcon="chevron-right"
                          label="Xem album ảnh tổn thương"
                          onPress={() => {
                            const cached = client.hasCached('A115', {
                              query: { chronic_record_id: eligibility.activeRecordId! },
                            });
                            if (!cached && guardOffline('Cần có kết nối mạng để mở album ảnh tổn thương.')) return;
                            onOpenGallery(eligibility.activeRecordId!);
                          }}
                        />
                      )}

                      {cycle.cycleStatus === 'DANG_THEO_DOI' && (
                        <View ref={cycleTriggerRef}>
                          <ExpandableCard
                            expanded={cycleToolsExpanded}
                            onToggle={() => setCycleToolsExpanded(v => !v)}
                            accessibilityLabel="Quản lý chu kỳ hiện tại"
                            header={
                              <>
                                <Icon name="sliders" color={colors.primary} size={20} />
                                <View style={{ flex: 1, gap: 2 }}>
                                  <TextBlock variant="action" text="Quản lý chu kỳ hiện tại" />
                                  <TextBlock variant="caption" tone="inkMuted" text="Hoàn thành hoặc hủy chu kỳ đang theo dõi" />
                                </View>
                              </>
                            }
                          >
                            <View style={styles.cycleManageBody}>
                              <ActionButton
                                variant="secondary"
                                icon="check"
                                label="Hoàn thành chu kỳ"
                                disabled={cycleBusy}
                                onPress={() => {
                                  if (guardOffline('Cần có kết nối mạng để hoàn thành chu kỳ.')) return;
                                  setConfirmCycleStatus('HOAN_THANH');
                                }}
                              />
                              <ActionButton
                                variant="danger"
                                icon="close"
                                label="Hủy chu kỳ"
                                disabled={cycleBusy}
                                onPress={() => {
                                  if (guardOffline('Cần có kết nối mạng để hủy chu kỳ.')) return;
                                  setConfirmCycleStatus('HUY');
                                }}
                              />
                            </View>
                          </ExpandableCard>
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={styles.cycleManageCard}>
                      <TextBlock role="header" variant="action" tone="primary" text="Bắt đầu chu kỳ 7 ngày mới" />
                      <TextBlock
                        variant="caption"
                        tone="inkMuted"
                        text="Chưa có chu kỳ đang hoạt động. Bạn có thể chọn ngày bắt đầu (trong 7 ngày gần nhất) để tạo chu kỳ mới, hoặc ghi điểm hôm nay."
                      />
                      <DateField
                        label="Ngày bắt đầu chu kỳ"
                        required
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
                        onPress={() => { void createNewCycle(); }}
                      />
                    </View>
                  )}
                </>
              )}
            </View>
          ) : null}

          {activeUas7Cycle && (
            <ExpandableCard
              expanded={reminderExpanded}
              onToggle={() => setReminderExpanded(v => !v)}
              accessibilityLabel={`Nhắc ghi nhật ký mỗi tối (${formattedHour})`}
              header={
                <>
                  <Icon name="clock" color={colors.primary} size={20} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <TextBlock variant="action" text="Nhắc ghi nhật ký mỗi tối" />
                    <TextBlock
                      variant="caption"
                      tone={reminderOn ? 'primary' : 'inkMuted'}
                      text={
                        reminderOn
                          ? `Đang bật lúc ${formattedHour} · đến hết ${formatDateVn(activeUas7Cycle.endDate)}`
                          : 'Đang tắt · Nhắc cho các ngày còn lại của chu kỳ'
                      }
                    />
                  </View>
                </>
              }
            >
              <View style={styles.reminderBody}>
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
                  label={reminderOn ? 'Tắt nhắc mỗi tối' : `Bật nhắc lúc ${formattedHour}`}
                  busy={reminderBusy}
                  onPress={() => { void toggleReminder(); }}
                />
                {!!reminderNote && <TextBlock variant="caption" tone="primary" text={reminderNote} />}
              </View>
            </ExpandableCard>
          )}
        </View>

        {aas7Section && visitedTabs.aas7 && (
          <View style={activeTab === 'aas7' ? styles.tabPane : styles.hiddenTabPane}>
            {aas7Section}
          </View>
        )}

        {historySection && visitedTabs.history && (
          <View style={activeTab === 'history' ? styles.tabPane : styles.hiddenTabPane}>
            {historySection}
          </View>
        )}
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
  tabPane: {
    gap: space.padding,
  },
  hiddenTabPane: {
    display: 'none',
  },
  content: {
    gap: space.padding,
  },
  statusCard: {
    gap: 12,
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    ...shadows.card,
  },
  statusCardDone: {
    backgroundColor: '#F3FCF6',
    borderColor: 'rgba(21, 116, 61, 0.25)',
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconDone: {
    backgroundColor: colors.onlineSurface,
  },
  statusTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  dayBadgeDone: {
    backgroundColor: colors.onlineSurface,
  },
  dayBadgeText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  cycleManageCard: {
    gap: 12,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  cycleManageBody: {
    gap: space.gap,
  },
  reminderBody: {
    gap: 12,
  },
});
