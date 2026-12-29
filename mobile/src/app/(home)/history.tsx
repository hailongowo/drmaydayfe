import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useOfflineGuard } from '@/core/network/offline';
import { permits } from '@/core/policy/access';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { IntakeFlowScreen } from '@/features/intake/IntakeFlowScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { RedAlertHistoryScreen } from '@/features/triage/RedAlertHistoryScreen';
import { MedicalRecordDetailScreen } from '@/features/visits/detail/MedicalRecordDetailScreen';
import { VisitDetailScreen } from '@/features/visits/detail/VisitDetailScreen';
import { VisitHistoryList } from '@/features/visits/history/VisitHistoryList';
import {
  decodePatientRecordPage,
  normalizeClinicalValueVn,
  type PatientMedicalRecord,
  recordStatusLabel,
} from '@/features/visits/records';
import type { ExamHistoryItem } from '@/features/visits/visits';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';
import { useTabMounted } from '@/navigation/useTabMounted';
import { computeFollowUpSlots, syncFollowUpReminders } from '@/platform/notifications/reminders';
import { SectionTabs, type SectionTabItem } from '@/shared/clinical/SectionTabs';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SlideStack, type SlideLayer } from '@/shared/motion/SlideStack';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

type HistoryTab = 'records' | 'visits';

const HISTORY_TABS: readonly SectionTabItem<HistoryTab>[] = [
  { id: 'records', label: 'Hồ sơ bệnh án', icon: 'clipboard' },
  { id: 'visits', label: 'Lần khám', icon: 'clock' },
];

type PushedView =
  | { kind: 'record'; recordId: number }
  | { kind: 'visit'; item: ExamHistoryItem }
  | { kind: 'prescriptions'; recordId: number }
  | { kind: 'gallery'; recordId: number }
  | { kind: 'intake'; existingRecordId?: number; templateId?: string; readOnly?: boolean }
  | { kind: 'redAlertHistory' };

function isViewCached(
  client: ReturnType<typeof useActions>['client'],
  view: PushedView,
): boolean {
  if (view.kind === 'record') {
    return client.hasCached('A69', { path: { id: String(view.recordId) } });
  }
  if (view.kind === 'visit') {
    return client.hasCached('A65', { path: { exam_id: String(view.item.examId) } });
  }
  if (view.kind === 'prescriptions') {
    return client.hasCached('A95', { query: { record_id: view.recordId, page: 1, page_size: 20 } });
  }
  if (view.kind === 'gallery') {
    return client.hasCached('A115', { query: { chronic_record_id: String(view.recordId) } });
  }
  if (view.kind === 'redAlertHistory') {
    return client.hasCached('A55', { query: {} });
  }
  if (view.kind === 'intake' && view.existingRecordId && view.readOnly) {
    return (
      client.hasCached('FB01', { path: { template_id: view.templateId ?? 'CAP_TU_KHAI' } }) &&
      client.hasCached('FB03', { path: { id: String(view.existingRecordId) } })
    );
  }
  return false;
}

export default function History() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const { guardOffline } = useOfflineGuard();
  const [stackState, setStackState] = useState<{ generation: number; items: PushedView[] }>(() => ({
    generation,
    items: [],
  }));
  const stack = stackState.generation === generation ? stackState.items : [];
  const [records, setRecords] = useState<PatientMedicalRecord[] | null>(null);
  const [recordsLoading, setRecordsLoading] = useState(
    () => !client.hasCached('A71', { query: { page: 1 } }),
  );
  const [recordsFailed, setRecordsFailed] = useState(false);
  const [activeTab, setActiveTab] = useState<HistoryTab>('records');
  const [visitedVisits, setVisitedVisits] = useState(false);
  const [followUpDates, setFollowUpDates] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [reminderMsg, setReminderMsg] = useState('');
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);
  const [manualRefreshTick, setManualRefreshTick] = useState(0);
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);
  const loadedRecordsOnceRef = useRef(false);
  const prevHistoryTickRef = useRef(0);
  const prevManualTickRef = useRef(0);

  const onDatesLoaded = useCallback((dates: string[]) => {
    setFollowUpDates(dates);
  }, []);

  const pushView = useCallback((view: PushedView) => {
    if (!isViewCached(client, view) && guardOffline('Cần có kết nối mạng để mở nội dung này.')) return;
    setStackState(cur => ({
      generation,
      items: [...(cur.generation === generation ? cur.items : []), view],
    }));
  }, [client, generation, guardOffline]);

  const popView = useCallback(() => {
    setStackState(cur => ({
      generation,
      items: (cur.generation === generation ? cur.items : []).slice(0, -1),
    }));
  }, [generation]);

  const replaceTop = useCallback((view: PushedView) => {
    setStackState(cur => {
      const items = cur.generation === generation ? cur.items : [];
      return {
        generation,
        items: items.length > 0 ? [...items.slice(0, -1), view] : [view],
      };
    });
  }, [generation]);

  useEffect(() => {
    if (!mounted || phase !== 'active' || !permits(tree, 'H') || !personId) return;
    let live = true;
    const focusChanged = historyRefreshTick !== prevHistoryTickRef.current;
    const manualChanged = manualRefreshTick !== prevManualTickRef.current;
    prevHistoryTickRef.current = historyRefreshTick;
    prevManualTickRef.current = manualRefreshTick;
    const isSilent = loadedRecordsOnceRef.current && focusChanged && !manualChanged;
    const q = client.get('A71', { query: { page: 1 } }, decodePatientRecordPage);
    const task = isSilent || q.cached ? q.promise : withMinDelay(q.promise);
    void task
      .then(list => {
        if (live) {
          loadedRecordsOnceRef.current = true;
          setRecords(list);
          setRecordsFailed(false);
        }
      })
      .catch(() => {
        // Fallback gracefully to VisitHistoryList when A71 is unavailable on first load;
        // preserve existing loaded records if a subsequent refresh fails.
        if (live) {
          if (!loadedRecordsOnceRef.current) {
            setRecords(null);
            setRecordsFailed(true);
          }
          loadedRecordsOnceRef.current = true;
        }
      })
      .finally(() => {
        if (live) setRecordsLoading(false);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, mounted, phase, tree, personId, historyRefreshTick, manualRefreshTick]);

  if (!mounted || phase !== 'active' || !permits(tree, 'H') || !personId) return null;

  const upcomingCount = computeFollowUpSlots(followUpDates).length;

  async function enableFollowUpReminders() {
    if (syncing) return;
    setSyncing(true);
    setReminderMsg('');
    try {
      const res = await syncFollowUpReminders(followUpDates);
      if (!res.ok) {
        setReminderMsg('Chưa được cấp quyền thông báo để đặt lịch nhắc tái khám.');
      } else if (res.scheduledCount === 0) {
        setReminderMsg('Chưa có lịch hẹn tái khám sắp tới để đặt nhắc.');
      } else {
        setReminderMsg(`Đã bật ${res.scheduledCount} nhắc lịch trước ngày tái khám.`);
      }
    } finally {
      setSyncing(false);
    }
  }

  const layers: SlideLayer[] = stack.map((view, idx) => {
    if (view.kind === 'record') {
      return {
        key: `rec-${generation}-${view.recordId}-${idx}`,
        content: (
          <MedicalRecordDetailScreen
            client={client}
            recordId={view.recordId}
            onBack={popView}
            onOpenPrescriptions={recordId => pushView({ kind: 'prescriptions', recordId })}
            onOpenGallery={recordId => pushView({ kind: 'gallery', recordId })}
            onOpenDeclaration={(recordId, templateId, readOnly) =>
              pushView({ kind: 'intake', existingRecordId: recordId, templateId, readOnly })
            }
          />
        ),
      };
    }

    if (view.kind === 'visit') {
      return {
        key: `v-${generation}-${view.item.examId}-${idx}`,
        content: (
          <VisitDetailScreen
            client={client}
            role="PATIENT"
            currentPersonId={personId}
            recordId={view.item.recordId}
            examId={view.item.examId}
            onBack={popView}
          />
        ),
      };
    }

    if (view.kind === 'prescriptions') {
      return {
        key: `q-${generation}-${view.recordId}-${idx}`,
        content: (
          <PrescriptionsScreen
            client={client}
            role="PATIENT"
            recordId={view.recordId}
            onBack={popView}
          />
        ),
      };
    }

    if (view.kind === 'gallery') {
      return {
        key: `g-${generation}-${view.recordId}-${idx}`,
        content: (
          <GalleryScreen
            client={client}
            role="PATIENT"
            recordId={view.recordId}
            onBack={popView}
          />
        ),
      };
    }

    if (view.kind === 'intake') {
      return {
        key: `intake-${generation}-${view.existingRecordId ?? 'new'}-${idx}`,
        content: (
          <IntakeFlowScreen
            client={client}
            existingRecordId={view.existingRecordId}
            templateId={view.templateId}
            readOnly={view.readOnly}
            onCompleted={() => {
              client.invalidate('A71');
              client.invalidate('A70');
              client.invalidate('A87');
              setHistoryRefreshTick(n => n + 1);
            }}
            onOpenRecord={recordId => replaceTop({ kind: 'record', recordId })}
            onOpenDiary={() => router.navigate(href('J'))}
            onOpenGallery={recordId => replaceTop({ kind: 'gallery', recordId })}
            onBack={popView}
          />
        ),
      };
    }

    return {
      key: `red-${generation}-${idx}`,
      content: (
        <RedAlertHistoryScreen
          client={client}
          onBack={popView}
        />
      ),
    };
  });

  const base = (
    <ScreenFrame
      title="Bệnh án"
      headerRight={
        <IconButton
          icon="plus"
          label="Khai báo triệu chứng / Tạo hồ sơ mới"
          variant="tinted"
          onPress={() => pushView({ kind: 'intake' })}
        />
      }
      safeInsets={{ bottom: 0 }}
      refreshing={recordsLoading}
      onRefresh={() => {
        if (guardOffline('Cần có kết nối mạng để tải lại bệnh án.')) return;
        setRecordsLoading(true);
        client.invalidate('A71');
        client.invalidate('A70');
        setManualRefreshTick(n => n + 1);
      }}
    >
      <SectionTabs
        tabs={HISTORY_TABS}
        active={activeTab}
        onChange={next => {
          setActiveTab(next);
          if (next === 'visits') setVisitedVisits(true);
        }}
      />

      {!!reminderMsg && <StatusPanel state="success" message={reminderMsg} />}

      <View style={[styles.tabBody, activeTab !== 'records' && styles.hiddenTab]}>
        {recordsLoading ? (
          <StatusPanel state="loading" skeleton="list" message="Đang tải hồ sơ bệnh án…" />
        ) : records && records.length > 0 ? (
          <View style={styles.recordSection}>
            <TextBlock variant="caption" tone="inkMuted" text={`Hồ sơ bệnh án của bạn (${records.length})`} />
            {records.map(rec => (
              <PressableScale
                key={rec.recordId}
                scaleTo={0.985}
                accessibilityRole="button"
                accessibilityLabel={`Mở hồ sơ #${rec.recordId}`}
                onPress={() => pushView({ kind: 'record', recordId: rec.recordId })}
                style={styles.recordCard}
              >
                <View style={styles.recordIconWrap}>
                  <Icon name="clipboard" color={colors.primary} size={20} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <TextBlock
                    variant="action"
                    tone="ink"
                    text={`Hồ sơ #${rec.recordId} · ${rec.recordType === 'MAN' ? 'Mày đay mạn' : 'Mày đay cấp'}`}
                  />
                  <TextBlock
                    variant="caption"
                    tone="inkMuted"
                    text={`${recordStatusLabel(rec.status)}${rec.createdAt ? ` · ${formatDateVn(rec.createdAt)}` : ''}`}
                  />
                  {!!rec.primaryDiagnosis && (
                    <TextBlock variant="caption" tone="primary" text={normalizeClinicalValueVn(rec.primaryDiagnosis)} />
                  )}
                </View>
                <Icon name="chevron-right" color={colors.inkMuted} size={18} />
              </PressableScale>
            ))}
          </View>
        ) : records !== null ? (
          <View style={styles.emptyCard}>
            <StatusPanel state="empty" message="Chưa có hồ sơ bệnh án nào. Hãy bắt đầu khai báo triệu chứng." />
            <ActionButton
              variant="primary"
              icon="plus"
              label="Khai báo triệu chứng / Tạo hồ sơ mới"
              onPress={() => pushView({ kind: 'intake' })}
            />
          </View>
        ) : recordsFailed ? (
          <VisitHistoryList
            key={`h-fallback-${generation}`}
            client={client}
            patientId={personId}
            refreshSignal={historyRefreshTick}
            reloadSignal={manualRefreshTick}
            onFollowUpDatesLoaded={onDatesLoaded}
            onSelectVisit={item => pushView({ kind: 'visit', item })}
            onOpenPrescriptions={recordId => pushView({ kind: 'prescriptions', recordId })}
            onOpenGallery={recordId => pushView({ kind: 'gallery', recordId })}
            onEmptyGoBack={() => router.navigate(href('J'))}
            emptyGoBackLabel="Về Nhật ký"
          />
        ) : null}

        <PressableScale
          scaleTo={0.985}
          accessibilityRole="button"
          accessibilityLabel="Lịch sử sàng lọc báo động đỏ"
          onPress={() => pushView({ kind: 'redAlertHistory' })}
          style={styles.utilityRow}
        >
          <View style={styles.utilityIconDanger}>
            <Icon name="alert-circle" color={colors.danger} size={18} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <TextBlock variant="action" text="Lịch sử sàng lọc báo động đỏ" />
            <TextBlock variant="caption" tone="inkMuted" text="Xem lại các lần đánh giá nguy cơ phản vệ" />
          </View>
          <Icon name="chevron-right" color={colors.inkMuted} size={18} />
        </PressableScale>
      </View>

      {visitedVisits && (
        <View style={[styles.tabBody, activeTab !== 'visits' && styles.hiddenTab]}>
          {upcomingCount > 0 && (
            <ActionButton
              variant="secondary"
              icon="calendar"
              label="Bật nhắc lịch tái khám"
              busy={syncing}
              onPress={() => { void enableFollowUpReminders(); }}
            />
          )}
          <VisitHistoryList
            key={`h-${generation}`}
            client={client}
            patientId={personId}
            refreshSignal={historyRefreshTick}
            reloadSignal={manualRefreshTick}
            onFollowUpDatesLoaded={onDatesLoaded}
            onSelectVisit={item => pushView({ kind: 'visit', item })}
            onOpenPrescriptions={recordId => pushView({ kind: 'prescriptions', recordId })}
            onOpenGallery={recordId => pushView({ kind: 'gallery', recordId })}
            onEmptyGoBack={() => router.navigate(href('J'))}
            emptyGoBackLabel="Về Nhật ký"
          />
        </View>
      )}
    </ScreenFrame>
  );

  return <SlideStack base={base} layers={layers} onPop={popView} />;
}

const styles = StyleSheet.create({
  tabBody: {
    gap: space.padding,
  },
  hiddenTab: {
    display: 'none',
  },
  recordSection: {
    gap: space.gap,
  },
  recordCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  recordIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    gap: space.padding,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  utilityIconDanger: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    backgroundColor: colors.offlineSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
