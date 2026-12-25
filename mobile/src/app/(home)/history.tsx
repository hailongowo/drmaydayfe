import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { permits } from '@/core/policy/access';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { IntakeFlowScreen } from '@/features/intake/IntakeFlowScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { RedAlertHistoryScreen } from '@/features/triage/RedAlertHistoryScreen';
import { MedicalRecordDetailScreen } from '@/features/visits/detail/MedicalRecordDetailScreen';
import { VisitDetailScreen } from '@/features/visits/detail/VisitDetailScreen';
import { VisitHistoryList } from '@/features/visits/history/VisitHistoryList';
import {
  decodePatientRecordPage,
  type PatientMedicalRecord,
  recordStatusLabel,
} from '@/features/visits/records';
import type { ExamHistoryItem } from '@/features/visits/visits';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';
import { useTabMounted } from '@/navigation/useTabMounted';
import { computeFollowUpSlots, syncFollowUpReminders } from '@/platform/notifications/reminders';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SlideStack, type SlideLayer } from '@/shared/motion/SlideStack';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

type PushedView =
  | { kind: 'record'; recordId: number }
  | { kind: 'visit'; item: ExamHistoryItem }
  | { kind: 'prescriptions'; recordId: number }
  | { kind: 'gallery'; recordId: number }
  | { kind: 'intake'; existingRecordId?: number; templateId?: string; readOnly?: boolean }
  | { kind: 'redAlertHistory' };

export default function History() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [stackState, setStackState] = useState<{ generation: number; items: PushedView[] }>(() => ({
    generation,
    items: [],
  }));
  const stack = stackState.generation === generation ? stackState.items : [];
  const [records, setRecords] = useState<PatientMedicalRecord[] | null>(null);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [followUpDates, setFollowUpDates] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [reminderMsg, setReminderMsg] = useState('');
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);

  const onDatesLoaded = useCallback((dates: string[]) => {
    setFollowUpDates(dates);
  }, []);

  const pushView = useCallback((view: PushedView) => {
    setStackState(cur => ({
      generation,
      items: [...(cur.generation === generation ? cur.items : []), view],
    }));
  }, [generation]);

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
    const q = client.get('A71', { query: { page: 1 } }, decodePatientRecordPage);
    void withMinDelay(q.promise)
      .then(list => {
        if (live) setRecords(list);
      })
      .catch(() => {
        // Fallback gracefully to VisitHistoryList when A71 is unavailable
        if (live) setRecords(null);
      })
      .finally(() => {
        if (live) setRecordsLoading(false);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, mounted, phase, tree, personId, historyRefreshTick]);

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
            patientId={personId}
            recordId={view.recordId}
            onBack={popView}
            onSelectVisit={item => pushView({ kind: 'visit', item })}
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
      overlay="calm"
      safeInsets={{ bottom: 0 }}
      refreshing={recordsLoading}
      onRefresh={() => {
        setRecordsLoading(true);
        client.invalidate('A71');
        client.invalidate('A70');
        setHistoryRefreshTick(n => n + 1);
      }}
    >
      <View style={styles.headerRow}>
        <Icon name="clock" color={colors.primary} size={22} />
        <TextBlock role="header" variant="action" tone="primary" text="Hồ sơ & Lịch sử khám" />
      </View>
      <ActionButton
        variant="secondary"
        icon="clipboard"
        trailingIcon="chevron-right"
        label="Khai báo triệu chứng / Tạo hồ sơ mới"
        onPress={() => pushView({ kind: 'intake' })}
      />
      <ActionButton
        variant="secondary"
        icon="alert-circle"
        trailingIcon="chevron-right"
        label="Lịch sử sàng lọc báo động đỏ"
        onPress={() => pushView({ kind: 'redAlertHistory' })}
      />
      {upcomingCount > 0 && (
        <ActionButton
          variant="secondary"
          icon="calendar"
          label="Bật nhắc lịch tái khám"
          busy={syncing}
          onPress={() => { void enableFollowUpReminders(); }}
        />
      )}
      {!!reminderMsg && <StatusPanel state="success" message={reminderMsg} />}

      {records && records.length > 0 && (
        <View style={styles.recordSection}>
          <TextBlock variant="caption" tone="primary" text={`Hồ sơ bệnh án của bạn (${records.length})`} />
          {records.map(rec => (
            <PressableScale
              key={rec.recordId}
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={`Mở hồ sơ #${rec.recordId}`}
              onPress={() => pushView({ kind: 'record', recordId: rec.recordId })}
              style={styles.recordCard}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <TextBlock
                  variant="action"
                  tone="primary"
                  text={`Hồ sơ #${rec.recordId} · ${rec.recordType === 'MAN' ? 'Mày đay mạn' : 'Mày đay cấp'}`}
                />
                <TextBlock
                  variant="caption"
                  text={`${recordStatusLabel(rec.status)}${rec.createdAt ? ` · ${formatDateVn(rec.createdAt)}` : ''}`}
                />
                {!!rec.primaryDiagnosis && <TextBlock variant="caption" text={rec.primaryDiagnosis} />}
              </View>
              <Icon name="chevron-right" color={colors.primary} size={18} />
            </PressableScale>
          ))}
        </View>
      )}

      <VisitHistoryList
        key={`h-${generation}`}
        client={client}
        patientId={personId}
        refreshSignal={historyRefreshTick}
        onFollowUpDatesLoaded={onDatesLoaded}
        onSelectVisit={item => pushView({ kind: 'visit', item })}
        onOpenPrescriptions={recordId => pushView({ kind: 'prescriptions', recordId })}
        onOpenGallery={recordId => pushView({ kind: 'gallery', recordId })}
        onEmptyGoBack={() => router.navigate(href('J'))}
        emptyGoBackLabel="Về Nhật ký"
      />
    </ScreenFrame>
  );

  return <SlideStack base={base} layers={layers} />;
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  recordSection: {
    gap: space.gap,
  },
  recordCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
});
